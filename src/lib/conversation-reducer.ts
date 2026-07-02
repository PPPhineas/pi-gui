import type { PiEvent } from "./pi-rpc-client";
import type { A2uiSurface } from "./a2ui";
import type { ConversationalResult } from "./risk-api";

// ── session 持久化（localStorage）──

const STORAGE_PREFIX = "pi.sessionItems.";
const FRONTEND_ONLY_KINDS = new Set<string>(["a2ui", "risk-stages", "risk-conversation", "risk-report", "risk-context"]);
const PI_BACKED_KINDS = new Set<string>(["user", "assistant", "tool"]);
const GEO_UPLOAD_SURFACE_ID = "geo-upload";

export function getSessionStorageKey(sessionFile: string): string {
  return STORAGE_PREFIX + sessionFile.replace(/[/\\:]/g, "_");
}

function saveSessionItems(key: string, items: ConversationItem[]): void {
  const toSave = normalizeSessionItems(items.filter(isPersistableItem));
  try {
    if (toSave.length > 0) {
      localStorage.setItem(key, JSON.stringify(toSave));
    } else {
      localStorage.removeItem(key);
    }
  } catch { /* quota exceeded — silently skip */ }
}

export function loadSessionItems(key: string): ConversationItem[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ConversationItem[];
    return normalizeSessionItems(parsed.filter(isPersistableItem));
  } catch {
    return [];
  }
}

export function clearSessionItems(key: string): void {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export type ConversationItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string; thinking: string; done: boolean }
  | {
      kind: "tool";
      toolCallId: string;
      toolName: string;
      args: string;
      argsSummary: string;
      resultText: string;
      status: "running" | "ok" | "error";
    }
  | { kind: "a2ui"; surface: A2uiSurface }
  | { kind: "risk-stages"; text: string }
  | { kind: "risk-conversation"; result: ConversationalResult; reportId?: string }
  | { kind: "risk-rendering"; text: string }
  | { kind: "risk-report"; text: string; reportId?: string }
  | { kind: "risk-context"; text: string; reportId?: string };

function isGeoUploadItem(item: ConversationItem): boolean {
  return item.kind === "a2ui" && item.surface.surfaceId === GEO_UPLOAD_SURFACE_ID;
}

function hasGeoUpload(items: ConversationItem[]): boolean {
  return items.some(isGeoUploadItem);
}

function normalizeSessionItems(items: ConversationItem[]): ConversationItem[] {
  let seenGeoUpload = false;
  return items.filter((item) => {
    if (item.kind === "assistant" && !item.done) return false;
    if (item.kind === "tool" && item.status === "running") return false;
    if (item.kind === "risk-rendering") return false;
    if (!isGeoUploadItem(item)) return true;
    if (seenGeoUpload) return false;
    seenGeoUpload = true;
    return true;
  });
}

function isPersistableItem(item: ConversationItem): boolean {
  return item.kind !== "risk-rendering";
}

function isFrontendOnlyItem(item: ConversationItem): boolean {
  return FRONTEND_ONLY_KINDS.has(item.kind);
}

function isPiBackedItem(item: ConversationItem): boolean {
  return PI_BACKED_KINDS.has(item.kind);
}

function mergeSessionItems(base: ConversationItem[], persisted: ConversationItem[]): ConversationItem[] {
  const normalized = normalizeSessionItems(persisted);
  if (!normalized.length) return base;

  const persistedPiCount = normalized.filter(isPiBackedItem).length;
  const basePiCount = base.filter(isPiBackedItem).length;

  // The frontend may have already displayed chat messages that pi has not
  // flushed to the session file before a session switch. In that case the
  // local snapshot is the least lossy representation.
  if (persistedPiCount >= basePiCount) {
    return normalized;
  }

  const frontendOnly = normalized.filter((item) => isFrontendOnlyItem(item));
  const filteredFrontendOnly = hasGeoUpload(base)
    ? frontendOnly.filter((item) => !isGeoUploadItem(item))
    : frontendOnly;
  return normalizeSessionItems([...base, ...filteredFrontendOnly]);
}

export interface ConversationState {
  items: ConversationItem[];
  isStreaming: boolean;
}

export const initialConversation: ConversationState = {
  items: [],
  isStreaming: false,
};

export type ConversationAction =
  | { type: "user-prompt"; text: string }
  | { type: "undo-user-prompt" }
  | { type: "clear" }
  | { type: "load-messages"; messages: AgentMessageShape[] }
  | { type: "load-session"; messages: AgentMessageShape[]; sessionFile: string }
  | { type: "pi-event"; event: PiEvent }
  | { type: "inject-a2ui"; surface: A2uiSurface }
  | { type: "mark-geo-upload-submitted" }
  | { type: "set-risk-context"; text: string; reportId?: string }
  | { type: "risk-event"; event: { type: string; text?: string; payload?: unknown } }
  | { type: "restore-session"; sessionFile: string };

/** AgentMessage 的结构子集，足以重建对话（来自 get_messages）。 */
export interface AgentMessageShape {
  role: "user" | "assistant" | "toolResult";
  content?: string | ContentPart[];
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
}

interface ToolCallBlock {
  type: "toolCall";
  id: string;
  name: string;
  arguments?: Record<string, unknown>;
}

/** content 可能是字符串或块数组，统一抽取指定类型的文本。 */
function extractText(
  content: string | ContentPart[] | undefined,
  type = "text",
): string {
  if (typeof content === "string") return type === "text" ? content : "";
  return joinParts(content, type);
}

/** 把 get_messages 返回的消息数组重建为对话项。 */
function messagesToItems(messages: AgentMessageShape[]): ConversationItem[] {
  // 先收集工具结果，按 toolCallId 索引。
  const results = new Map<string, { text: string; isError: boolean }>();
  for (const m of messages) {
    if (m.role === "toolResult" && m.toolCallId) {
      results.set(m.toolCallId, {
        text: extractText(m.content),
        isError: !!m.isError,
      });
    }
  }

  const items: ConversationItem[] = [];
  for (const m of messages) {
    if (m.role === "user") {
      const text = extractText(m.content);
      if (text) items.push({ kind: "user", text });
    } else if (m.role === "assistant") {
      const text = extractText(m.content, "text");
      const thinking = extractText(m.content, "thinking");
      if (text || thinking) {
        items.push({ kind: "assistant", text, thinking, done: true });
      }
      // assistant content 里的 toolCall 块展开成工具项，结果从 map 取。
      const blocks = Array.isArray(m.content) ? m.content : [];
      for (const b of blocks) {
        if (b.type !== "toolCall") continue;
        const tc = b as unknown as ToolCallBlock;
        const argsObj = tc.arguments ?? {};
        const pretty = JSON.stringify(argsObj, null, 2);
        const oneLine = JSON.stringify(argsObj);
        const result = results.get(tc.id);
        items.push({
          kind: "tool",
          toolCallId: tc.id,
          toolName: tc.name,
          args: pretty,
          argsSummary:
            oneLine.length > 120 ? `${oneLine.slice(0, 120)}…` : oneLine,
          resultText: result?.text ?? "",
          status: result ? (result.isError ? "error" : "ok") : "ok",
        });
      }
    }
  }
  return items;
}

interface ContentPart {
  type: string;
  text?: string;
  thinking?: string;
}

interface MessageShape {
  role?: string;
  content?: ContentPart[];
}

type AssistantItem = Extract<ConversationItem, { kind: "assistant" }>;

function lastOpenAssistant(items: ConversationItem[]): number {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "assistant") return item.done ? -1 : i;
  }
  return -1;
}

function findLastIdx(items: ConversationItem[], kind: ConversationItem["kind"]): number {
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].kind === kind) return i;
  }
  return -1;
}

/** 在最后一个未结束的 assistant 项上应用 patch。 */
function patchOpenAssistant(
  state: ConversationState,
  patch: (item: AssistantItem) => AssistantItem,
): ConversationState {
  const index = lastOpenAssistant(state.items);
  if (index === -1) return state;
  const items = [...state.items];
  items[index] = patch(items[index] as AssistantItem);
  return { ...state, items };
}

/** 从 content 块中按类型抽取并拼接文本。 */
function joinParts(parts: ContentPart[] | undefined, type: string): string {
  return (parts ?? [])
    .filter((p) => p.type === type)
    .map((p) => (type === "thinking" ? (p.thinking ?? "") : (p.text ?? "")))
    .join("");
}

function applyPiEvent(
  state: ConversationState,
  event: PiEvent,
): ConversationState {
  switch (event.type) {
    case "agent_start":
      return { ...state, isStreaming: true };

    case "agent_end":
      return { ...state, isStreaming: false };

    case "message_start": {
      const message = event.message as MessageShape | undefined;
      if (message?.role !== "assistant") return state;
      return {
        ...state,
        items: [
          ...state.items,
          { kind: "assistant", text: "", thinking: "", done: false },
        ],
      };
    }

    case "message_update": {
      const ev = event.assistantMessageEvent as
        | { type: string; delta?: string }
        | undefined;
      if (!ev?.delta) return state;
      if (ev.type === "text_delta") {
        return patchOpenAssistant(state, (item) => ({
          ...item,
          text: item.text + ev.delta,
        }));
      }
      if (ev.type === "thinking_delta") {
        return patchOpenAssistant(state, (item) => ({
          ...item,
          thinking: item.thinking + ev.delta,
        }));
      }
      return state;
    }

    case "message_end": {
      // 用权威的最终内容替换流式拼接结果。
      const message = event.message as MessageShape | undefined;
      const finalText = joinParts(message?.content, "text");
      const finalThinking = joinParts(message?.content, "thinking");
      return patchOpenAssistant(state, (item) => ({
        ...item,
        text: finalText || item.text,
        thinking: finalThinking || item.thinking,
        done: true,
      }));
    }

    case "tool_execution_start": {
      const argsObj = event.args ?? {};
      const pretty = JSON.stringify(argsObj, null, 2);
      const oneLine = JSON.stringify(argsObj);
      return {
        ...state,
        items: [
          ...state.items,
          {
            kind: "tool",
            toolCallId: String(event.toolCallId),
            toolName: String(event.toolName),
            args: pretty,
            argsSummary:
              oneLine.length > 120 ? `${oneLine.slice(0, 120)}…` : oneLine,
            resultText: "",
            status: "running",
          },
        ],
      };
    }

    case "tool_execution_end": {
      const result = event.result as { content?: ContentPart[] } | undefined;
      const resultText = joinParts(result?.content, "text");
      const items = state.items.map((item) =>
        item.kind === "tool" && item.toolCallId === String(event.toolCallId)
          ? {
              ...item,
              status: event.isError ? ("error" as const) : ("ok" as const),
              resultText,
            }
          : item,
      );
      return { ...state, items };
    }

    case "setWidget": {
      const widget = event.widget as Record<string, unknown> | undefined;
      if (!widget || !Array.isArray(widget.components) || !widget.components.length) return state;
      const surface: A2uiSurface = {
        surfaceId: (widget.surfaceId as string) || "widget",
        components: widget.components as A2uiSurface["components"],
        dataModel: widget.dataModel as A2uiSurface["dataModel"],
      };
      return {
        ...state,
        items: [...state.items, { kind: "a2ui" as const, surface }],
      };
    }

    default:
      return state;
  }
}

export function conversationReducer(
  state: ConversationState,
  action: ConversationAction,
): ConversationState {
  switch (action.type) {
    case "user-prompt":
      return {
        ...state,
        items: [...state.items, { kind: "user", text: action.text }],
      };
    case "undo-user-prompt": {
      const last = state.items[state.items.length - 1];
      if (last?.kind !== "user") return state;
      return { ...state, items: state.items.slice(0, -1) };
    }
    case "clear":
      return initialConversation;
    case "load-messages":
      return { items: messagesToItems(action.messages), isStreaming: false };
    case "load-session": {
      const base = messagesToItems(action.messages);
      const persisted = loadSessionItems(getSessionStorageKey(action.sessionFile));
      return { items: mergeSessionItems(base, persisted), isStreaming: false };
    }
    case "pi-event":
      return applyPiEvent(state, action.event);
    case "inject-a2ui":
      if (action.surface.surfaceId === GEO_UPLOAD_SURFACE_ID && hasGeoUpload(state.items)) {
        return state;
      }
      return {
        ...state,
        items: [...state.items, { kind: "a2ui" as const, surface: action.surface }],
      };
    case "mark-geo-upload-submitted": {
      return {
        ...state,
        items: state.items.map((item) => {
          if (item.kind !== "a2ui" || item.surface.surfaceId !== GEO_UPLOAD_SURFACE_ID) return item;
          return {
            ...item,
            surface: {
              ...item.surface,
              components: item.surface.components.map((component) =>
                component.type === "file_upload"
                  ? {
                      ...component,
                      props: {
                        ...(component.props ?? {}),
                        submitted: true,
                      },
                    }
                  : component,
              ),
            },
          };
        }),
      };
    }
    case "set-risk-context": {
      return {
        ...state,
        items: [
          ...state.items.filter((item) => item.kind !== "risk-context"),
          { kind: "risk-context" as const, text: action.text, reportId: action.reportId },
        ],
      };
    }
    case "restore-session": {
      const key = getSessionStorageKey(action.sessionFile);
      const persisted = loadSessionItems(key);
      if (!persisted.length) return state;
      return { ...state, items: mergeSessionItems(state.items, persisted) };
    }
    case "risk-event": {
      const { event } = action;
      switch (event.type) {
        case "stage": {
          const line = `✓ ${event.text ?? ""}`;
          const idx = findLastIdx(state.items, "risk-stages");
          if (idx >= 0) {
            const items = [...state.items];
            items[idx] = { kind: "risk-stages" as const, text: (items[idx] as { text: string }).text + "\n" + line };
            return { ...state, items };
          }
          return { ...state, items: [...state.items, { kind: "risk-stages" as const, text: line }] };
        }
        case "reasoning": {
          const idx = findLastIdx(state.items, "risk-stages");
          if (idx >= 0) return state;
          return state;
        }
        case "report-pending": {
          return {
            ...state,
            items: [
              ...state.items.filter((item) => item.kind !== "risk-rendering"),
              {
                kind: "risk-rendering" as const,
                text: event.text || "正在处理报告正文…",
              },
            ],
          };
        }
        case "conversation": {
          const result = event.payload as ConversationalResult | undefined;
          if (!result?.opening) return state;
          return {
            ...state,
            items: [
              ...state.items.filter(
                (item) =>
                  item.kind !== "risk-rendering" &&
                  !(item.kind === "risk-conversation" && item.reportId === result.report_id),
              ),
              { kind: "risk-conversation" as const, result, reportId: result.report_id },
            ],
          };
        }
        case "a2ui": {
          const surface = event.payload as A2uiSurface | undefined;
          if (!surface?.components?.length) return state;
          return { ...state, items: [...state.items, { kind: "a2ui" as const, surface }] };
        }
        case "report": {
          const payload = event.payload as Record<string, unknown> | undefined;
          const reportId = typeof payload?.report_id === "string" ? payload.report_id : "";
          return {
            ...state,
            items: [
              ...state.items.filter((item) => item.kind !== "risk-rendering"),
              {
                kind: "risk-report" as const,
                text: event.text ?? "",
                reportId: reportId || undefined,
              },
            ],
          };
        }
        case "error": {
          return { ...state, items: [...state.items, { kind: "assistant" as const, text: `❌ 研判失败：${event.text ?? ""}`, thinking: "", done: true }] };
        }
      }
      return state;
    }
  }
}

/** 带 localStorage 自动保存的 reducer 包装。 */
export function conversationReducerWithPersistence(
  state: ConversationState,
  action: ConversationAction & { sessionFile?: string },
): ConversationState {
  const next = conversationReducer(state, action);
  if (action.sessionFile) {
    saveSessionItems(getSessionStorageKey(action.sessionFile), next.items);
  }
  return next;
}
