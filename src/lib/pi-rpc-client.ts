import type { RpcCommand, RpcResponse } from "@earendil-works/pi-coding-agent";

/**
 * Events arriving on stdout without an `id`. AgentEvent covers the agent
 * lifecycle; session-level events (queue_update, compaction_*,
 * extension_ui_request, ...) are passed through structurally.
 */
export type PiEvent = { type: string } & Record<string, unknown>;

type UnlistenFn = () => void;

/** Structural subset of pi-ai's Model<Api> — enough for a picker UI. */
export interface PiModel {
  id: string;
  name?: string;
  provider: string;
}

/** 会话元数据，由 Electron main process 扫描会话目录返回。 */
export interface SessionMeta {
  path: string;
  id: string;
  name: string | null;
  preview: string;
  message_count: number;
  modified_ms: number;
}

/** get_state 返回的当前会话信息子集。 */
export interface PiSessionState {
  sessionFile?: string;
  sessionId?: string;
  sessionName?: string;
}

export interface PiRpcClientCallbacks {
  onEvent: (event: PiEvent) => void;
  onStderr: (line: string) => void;
  onExit: (code: number | null) => void;
  onProtocolError: (line: string, error: unknown) => void;
  onExtensionUI?: (request: PiEvent) => void;
}

const REQUEST_TIMEOUT_MS = 30_000;

interface PendingRequest {
  resolve: (response: RpcResponse) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function bridge(): PiGuiBridge {
  if (!window.piGui) {
    throw new Error("Electron bridge is unavailable");
  }
  return window.piGui;
}

/**
 * Thin client for pi's RPC mode (JSONL over stdio), bridged through Electron:
 * `startPi` / `sendRpcLine` / `stopPi` commands plus `pi-rpc-line` /
 * `pi-stderr` / `pi-exit` events from the preload API.
 *
 * Responses echo the request `id` and have `type: "response"`; everything
 * else on stdout is an event (mirrors pi's reference RpcClient).
 */
export class PiRpcClient {
  private callbacks: PiRpcClientCallbacks;
  private pending = new Map<string, PendingRequest>();
  private unlistenFns: UnlistenFn[] = [];
  private nextId = 0;
  private running = false;

  constructor(callbacks: PiRpcClientCallbacks) {
    this.callbacks = callbacks;
  }

  get isRunning(): boolean {
    return this.running;
  }

  async start(
    exePath: string,
    args: string[],
    cwd: string,
    env: Record<string, string> = {},
  ): Promise<void> {
    if (this.running) throw new Error("pi is already running");

    const api = bridge();
    // Register listeners before spawning so the first lines of a fast
    // crash are not lost.
    this.unlistenFns = [
      api.onPiRpcLine((line) => this.handleLine(line)),
      api.onPiStderr((line) => this.callbacks.onStderr(line)),
      api.onPiExit((code) => this.handleExit(code)),
    ];

    try {
      await api.startPi({ exePath, args, cwd, env });
    } catch (err) {
      await this.cleanup();
      throw err;
    }
    this.running = true;
  }

  async stop(): Promise<void> {
    if (this.running) {
      try {
        await bridge().stopPi();
      } catch {
        // already gone
      }
    }
    this.handleExit(null);
    await this.cleanup();
  }

  /** Send a command and await its matching response. */
  request(command: RpcCommand): Promise<RpcResponse> {
    const id = `req_${++this.nextId}`;
    const line = JSON.stringify({ ...command, id });
    return new Promise<RpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC request ${command.type} timed out`));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      bridge()
        .sendRpcLine(line)
        .catch((err) => {
          clearTimeout(timer);
          this.pending.delete(id);
          reject(err instanceof Error ? err : new Error(String(err)));
        });
    });
  }

  async sendPrompt(message: string): Promise<void> {
    const response = await this.request({ type: "prompt", message });
    if (!response.success) {
      throw new Error(response.error ?? "prompt was rejected");
    }
  }

  async abort(): Promise<void> {
    await this.request({ type: "abort" });
  }

  /** Readiness probe: pi emits nothing at startup, but answers get_state. */
  async getState(): Promise<RpcResponse> {
    return this.request({ type: "get_state" });
  }

  /** Models usable right now (providers with resolvable credentials). */
  async getAvailableModels(): Promise<PiModel[]> {
    const response = await this.request({ type: "get_available_models" });
    if (!response.success) {
      throw new Error(response.error ?? "get_available_models failed");
    }
    const data = (response as { data?: { models?: PiModel[] } }).data;
    return data?.models ?? [];
  }

  async setModel(provider: string, modelId: string): Promise<void> {
    const response = await this.request({ type: "set_model", provider, modelId });
    if (!response.success) {
      throw new Error(response.error ?? `set_model ${provider}/${modelId} failed`);
    }
  }

  // ── 会话管理 ──────────────────────────────────────────────

  /** 当前会话文件/名（从 get_state 的 data 取）。 */
  async getSessionState(): Promise<PiSessionState> {
    const response = await this.getState();
    return ((response as { data?: PiSessionState }).data ?? {}) as PiSessionState;
  }

  async newSession(): Promise<void> {
    const response = await this.request({ type: "new_session" });
    if (!response.success) throw new Error(response.error ?? "new_session failed");
  }

  async switchSession(sessionPath: string): Promise<void> {
    const response = await this.request({ type: "switch_session", sessionPath });
    if (!response.success) throw new Error(response.error ?? "switch_session failed");
  }

  async setSessionName(name: string): Promise<void> {
    const response = await this.request({ type: "set_session_name", name });
    if (!response.success) throw new Error(response.error ?? "set_session_name failed");
  }

  /** 拉取当前会话全部消息（切换会话后用于重建对话）。 */
  async getMessages(): Promise<unknown[]> {
    const response = await this.request({ type: "get_messages" });
    if (!response.success) throw new Error(response.error ?? "get_messages failed");
    const data = (response as { data?: { messages?: unknown[] } }).data;
    return data?.messages ?? [];
  }

  /** 扫描会话目录列出已有会话（走 Electron main process）。 */
  listSessions(dir: string): Promise<SessionMeta[]> {
    return bridge().listSessions(dir);
  }

  /** 删除会话文件（走 Electron main process 删磁盘 .jsonl；RPC 无此能力）。 */
  deleteSession(path: string): Promise<void> {
    return bridge().deleteSession(path);
  }

  private handleLine(line: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch (err) {
      this.callbacks.onProtocolError(line, err);
      return;
    }
    const obj = parsed as PiEvent & { id?: string };
    if (obj.type === "response" && obj.id && this.pending.has(obj.id)) {
      const pending = this.pending.get(obj.id)!;
      this.pending.delete(obj.id);
      clearTimeout(pending.timer);
      pending.resolve(obj as unknown as RpcResponse);
      return;
    }
    // NOTE: extension_ui_request events (select/confirm/input/editor +
    // setWidget) are forwarded to callbacks.onExtensionUI. The skeleton
    // handles setWidget (A2UI file upload) and setWidget (chart surface);
    // other dialog types are deferred.
    if (obj.type === "extension_ui_request" && this.callbacks.onExtensionUI) {
      this.callbacks.onExtensionUI(obj);
      return;
    }
    this.callbacks.onEvent(obj);
  }

  private handleExit(code: number | null): void {
    if (!this.running) return;
    this.running = false;
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error("pi exited"));
    }
    this.pending.clear();
    this.callbacks.onExit(code);
  }

  private async cleanup(): Promise<void> {
    for (const unlisten of this.unlistenFns) unlisten();
    this.unlistenFns = [];
  }
}
