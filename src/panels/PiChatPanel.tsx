import { memo, useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  Plus,
  Pencil,
  ChevronRight,
  Loader2,
  Check,
  CheckCircle2,
  X,
  Brain,
  SendHorizontal,
  Square,
  AlertCircle,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { PiRpcClient, type SessionMeta } from "../lib/pi-rpc-client";
import {
  conversationReducerWithPersistence as conversationReducer,
  initialConversation,
  type AgentMessageShape,
  type ConversationAction,
} from "../lib/conversation-reducer";
import { Markdown } from "../components/Markdown";
import { RiskReportViewer } from "../components/RiskReportViewer";
import { PromptModal, ConfirmModal } from "../components/Modal";
import { A2uiRenderer } from "../lib/a2ui";
import { ErrorBoundary } from "../lib/a2ui/ErrorBoundary";
import { isChartComponent } from "../lib/a2ui/ChartInline";
import type { A2uiAction, A2uiSurface } from "../lib/a2ui";
import { getBundleUrl, streamRiskReport, type RiskReportResponse } from "../lib/risk-api";

type Status = "stopped" | "starting" | "ready" | "crashed";

const STATUS_LABEL: Record<Status, string> = {
  stopped: "已停止",
  starting: "启动中…",
  ready: "就绪",
  crashed: "已崩溃",
};

// 置顶会话：纯前端，pi 无此概念，按路径存 localStorage。
const PINNED_KEY = "pi.pinnedSessions";
const TRIGGER_MARKER = "[TRIGGER_GEO_UPLOAD]";

function isChartType(type: string): boolean {
  return type === "chart" || type.startsWith("chart_") || type === "map";
}

function isNotChartType(type: string): boolean {
  return !isChartType(type);
}

function hasNonChartComponents(surface: A2uiSurface): boolean {
  return surface.components.some((component) => isNotChartType(component.type));
}

function hasGeoUploadSurface(items: typeof initialConversation.items): boolean {
  return items.some((item) => item.kind === "a2ui" && item.surface.surfaceId === "geo-upload");
}

function findPreviousChartSurface(items: typeof initialConversation.items, index: number): A2uiSurface | null {
  for (let i = index - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "a2ui" && item.surface.components.some(isChartComponent)) {
      return item.surface;
    }
  }
  return null;
}

function latestRiskContext(items: typeof initialConversation.items): string {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "risk-context" && item.text.trim()) return item.text;
  }
  return "";
}

function buildRiskContext(report: RiskReportResponse): string {
  const judgement = report.judgement;
  const keyPoints = judgement?.key_points ?? [];
  const recommendations = judgement?.recommendations;
  const lines = [
    "以下是 GeoSafeAIStudio 前端刚刚通过上传灾圈文件并调用后端服务生成的风险研判报告上下文。",
    "后续回答中，如果用户提到“刚才的报告/上传的文件/这些点位/该灾圈/继续分析”等，请基于这份上下文回答；如果问题无关，则不要强行引用。",
    `报告 ID：${report.report_id}`,
    `监测点数量：${report.point_count}`,
  ];

  if (judgement?.overall_risk?.level) {
    lines.push(`总体风险等级：${judgement.overall_risk.level}`);
  }
  if (judgement?.overall_risk?.basis) {
    lines.push(`总体风险依据：${judgement.overall_risk.basis}`);
  }
  if (judgement?.dominant_hazard?.type) {
    lines.push(`主导灾种：${judgement.dominant_hazard.type}`);
  }
  if (judgement?.dominant_hazard?.cause_analysis) {
    lines.push(`成因分析：${judgement.dominant_hazard.cause_analysis}`);
  }
  if (judgement?.trend?.judgment) {
    lines.push(`趋势判断：${judgement.trend.judgment}`);
  }
  if (judgement?.common_induce_factors?.length) {
    lines.push(`常见诱发因素：${judgement.common_induce_factors.join("；")}`);
  }
  if (keyPoints.length) {
    lines.push("重点关注点位：");
    for (const point of keyPoints.slice(0, 12)) {
      lines.push(`- ${point.monitor_point_code}：${point.reason}；建议：${point.suggestion}`);
    }
    if (keyPoints.length > 12) lines.push(`- 另有 ${keyPoints.length - 12} 个重点点位未展开。`);
  }
  if (recommendations) {
    if (recommendations.urgent?.length) lines.push(`紧急建议：${recommendations.urgent.join("；")}`);
    if (recommendations.near_term?.length) lines.push(`近期建议：${recommendations.near_term.join("；")}`);
    if (recommendations.routine?.length) lines.push(`常规建议：${recommendations.routine.join("；")}`);
  }
  if (judgement?.data_limitations?.length) {
    lines.push(`数据局限：${judgement.data_limitations.join("；")}`);
  }

  return lines.join("\n");
}

function withRiskContext(text: string, context: string): string {
  if (!context) return text;
  return `<geo-risk-report-context>\n${context}\n</geo-risk-report-context>\n\n用户当前问题：${text}`;
}

const RiskReportMessage = memo(function RiskReportMessage({
  text,
  chartSurface,
  reportId,
  onDownload,
  onToast,
}: {
  text: string;
  chartSurface: A2uiSurface | null;
  reportId?: string;
  onDownload: (url: string, suggestedName?: string) => void;
  onToast: (message: string) => void;
}) {
  return (
    <div className="msg msg-assistant">
      <RiskReportViewer
        reportId={reportId}
        markdown={text}
        chartSurface={chartSurface}
        onDownload={onDownload}
        onToast={onToast}
      />
    </div>
  );
});

function loadPinned(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PINNED_KEY) ?? "[]");
    return Array.isArray(v) ? (v as string[]) : [];
  } catch {
    return [];
  }
}
function savePinned(paths: string[]): void {
  localStorage.setItem(PINNED_KEY, JSON.stringify(paths));
}

/**
 * 接入提供商预设。pi 通过环境变量解析各 provider 的凭据
 * （见 pi 仓库 packages/ai/src/env-api-keys.ts），这里在 spawn
 * 时注入对应变量即可，无需改动 pi 本身。
 */
type ProviderPreset = "inherit" | "deepseek" | "ds4-flash";

const PRESET_ENV_VAR: Record<Exclude<ProviderPreset, "inherit">, string> = {
  deepseek: "DEEPSEEK_API_KEY",
  "ds4-flash": "DS4_FLASH_API_KEY",
};

/** 取路径的父目录（兼容 / 与 \）。 */
function dirname(p: string): string {
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return i === -1 ? "" : p.slice(0, i);
}

/** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前。 */
function relTime(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(h / 24)} 天前`;
}

// 本地开发默认值。pi agent 核心使用 pi-gui 自带的发布版（位于本项目
// node_modules，由 package.json 的 @earendil-works/pi-coding-agent 依赖提供），
// 不再依赖外部 pi 仓库路径。
// 注意：apiKey 是明文密钥，仅供本机调试——不要把带真实 key 的本文件提交
// 到 git；分享前清空，泄露后请到 DeepSeek 控制台吊销重置。
const DEV_DEFAULTS = {
  exePath: "node",
  args: [
    "D:/vscodepojs/agents_work_space/pi-gui/node_modules/" +
      "@earendil-works/pi-coding-agent/dist/cli.js",
    "--mode", "rpc",
    "--extension",
    "D:/vscodepojs/agents_work_space/pi-gui-electron/extensions/ds4-flash-provider.ts",
    "--provider", "ds4-flash",
    "--model", "deepseek-v4-flash",
    "--append-system-prompt",
    "只有当用户明确要求执行地理空间风险分析/灾圈研判任务时，才触发上传流程。" +
    "触发示例：帮我分析这个灾圈、我要上传数据生成报告、对这个区域做地灾研判、" +
    "根据 GeoJSON/KML/Shapefile 生成风险报告。触发时回复格式必须是：先一句简短引导语，" +
    "然后单独一行 [TRIGGER_GEO_UPLOAD] 。只输出这两个内容，不要做任何分析。" +
    "如果用户是在咨询方法、流程、原理、需要哪些数据，或问“怎么/如何进行地质灾害分析”，" +
    "不要输出 [TRIGGER_GEO_UPLOAD]，而是正常回答问题。",
  ] as string[],
  cwd: "D:/vscodepojs/agents_work_space/pi",
  preset: "ds4-flash" as ProviderPreset,
  apiKey: "sk-KKaxUVR5NaV6DcOgmtLzn8evdPXIIDTjeKrvuPGjLQDLu0MV",
};

function ToolStatusIcon({ status }: { status: "running" | "ok" | "error" }) {
  if (status === "running")
    return <Loader2 size={13} className="spin tool-icon" />;
  if (status === "ok") return <Check size={13} className="tool-icon ok" />;
  return <X size={13} className="tool-icon err" />;
}

export function PiChatPanel() {
  // 连接/模型配置暂用默认值（参数框已隐去，后续移入设置面板）。
  const [status, setStatus] = useState<Status>("stopped");
  const [prompt, setPrompt] = useState("");
  const [stderrLines, setStderrLines] = useState<string[]>([]);
  const [currentModel, setCurrentModel] = useState("");
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [sessions, setSessions] = useState<SessionMeta[]>([]);
  const [sessionDir, setSessionDir] = useState("");
  const [currentSessionFile, setCurrentSessionFile] = useState("");
  const [renameTarget, setRenameTarget] = useState<SessionMeta | null>(null);
  const [pinned, setPinned] = useState<string[]>(loadPinned);
  const [deleteTarget, setDeleteTarget] = useState<SessionMeta | null>(null);
  const [conversation, rawDispatch] = useReducer(
    conversationReducer,
    initialConversation,
  );

  // 自动注入 sessionFile 到 action，触发 localStorage 持久化
  const dispatchFile = useCallback(
    (action: ConversationAction, sessionFile?: string) => {
      const file = sessionFile ?? currentSessionFile;
      rawDispatch({
        ...action,
        sessionFile: file,
      } as ConversationAction & { sessionFile?: string });
    },
    [currentSessionFile],
  );

  const dispatch = useCallback(
    (action: ConversationAction) => dispatchFile(action),
    [dispatchFile],
  );

  const [activeQ, setActiveQ] = useState<number | null>(null);

  const clientRef = useRef<PiRpcClient | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<HTMLElement | null>(null);
  const qElsRef = useRef<Map<number, HTMLElement>>(new Map());
  const toastIdRef = useRef(0);
  const autoStartedRef = useRef(false);
  const riskAbortRef = useRef<AbortController | null>(null);
  const pendingRiskSurfaceRef = useRef<A2uiSurface | null>(null);

  // pi 流式输出完成后，扫描回复中是否包含 TRIGGER_MARKER
  useEffect(() => {
    if (conversation.isStreaming || hasGeoUploadSurface(conversation.items)) return;
    for (const item of conversation.items) {
      if (item.kind === "assistant" && item.text.includes(TRIGGER_MARKER)) {
        dispatch({
          type: "inject-a2ui",
          surface: {
            surfaceId: "geo-upload",
            components: [
              {
                id: "upload_zone",
                type: "file_upload",
                props: { label: "请上传灾圈选区文件（GeoJSON / KML / Shapefile）" },
              },
            ],
          },
        });
        break;
      }
    }
  }, [conversation.isStreaming, conversation.items, dispatch]);

  // 是否贴底跟随：用户上滑离开底部后关闭，滚回底部再恢复（避免流式
  // 自动翻页与鼠标滚轮冲突）。
  const stickToBottomRef = useRef(true);

  const handleMessagesScroll = useCallback(() => {
    const el = messagesRef.current;
    if (!el) return;
    stickToBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // 瞬时告警：5 秒后自动消失，不污染对话记录。
  const pushToast = useCallback(
    (text: string) => {
      const id = ++toastIdRef.current;
      setToasts((prev) => [...prev, { id, text }]);
      setTimeout(() => dismissToast(id), 5000);
    },
    [dismissToast],
  );

  const handleExportReport = useCallback(
    async (reportId: string) => {
      try {
        const result = await window.piGui.downloadFile(getBundleUrl(reportId), `${reportId}.zip`);
        if (result.canceled) {
          pushToast("已取消导出");
          return;
        }
        pushToast(`导出完成：${result.path}`);
      } catch (err) {
        pushToast(`导出失败：${String(err)}`);
      }
    },
    [pushToast],
  );

  const handleDownloadUrl = useCallback(
    async (url: string, suggestedName?: string) => {
      try {
        const result = await window.piGui.downloadFile(url, suggestedName);
        if (result.canceled) {
          pushToast("已取消导出");
          return;
        }
        pushToast(`导出完成：${result.path}`);
      } catch (err) {
        pushToast(`导出失败：${String(err)}`);
      }
    },
    [pushToast],
  );

  // 当前会话的历史提问（用户消息），下标 i 作为滚动锚点。
  const questions = conversation.items
    .map((it, i) => ({ i, it }))
    .filter((x) => x.it.kind === "user")
    .map((x) => ({ i: x.i, text: (x.it as { text: string }).text }));

  useEffect(() => {
    // 只在贴底时才跟随；流式期间用 "auto" 即时跟随，避免 smooth 抖动。
    if (stickToBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [conversation.items]);

  // 历史提问导航：以消息滚动容器为 root，观察各提问元素，高亮当前可见的。
  useEffect(() => {
    const root = messagesRef.current;
    if (!root || qElsRef.current.size === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const idAttr = (visible[0].target as HTMLElement).dataset.q;
          if (idAttr !== undefined) setActiveQ(Number(idAttr));
        }
      },
      { root, threshold: 0.1 },
    );
    qElsRef.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // 提问数量变化时重建观察（新提问元素挂载后纳入观察）。
  }, [questions.length]);

  // 流式结束后刷新会话列表（更新消息数/新会话的首条预览）。
  useEffect(() => {
    if (!conversation.isStreaming && sessionDir) {
      void refreshSessions();
    }
    // 仅在流式状态切换时触发。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.isStreaming]);

  const handleStart = useCallback(async () => {
    setStatus("starting");
    setStderrLines([]);
    const client = new PiRpcClient({
      onEvent: (event) => dispatch({ type: "pi-event", event }),
      onStderr: (line) => setStderrLines((prev) => [...prev, line]),
      onExit: (code) => {
        setStatus(code === 0 || code === null ? "stopped" : "crashed");
        if (code !== 0 && code !== null) {
          pushToast(`pi 已退出（exit code ${code}）—— 查看下方 stderr 面板`);
        }
      },
      onProtocolError: (line) =>
        setStderrLines((prev) => [...prev, `[非 JSON 输出] ${line}`]),
      onExtensionUI: (req) => dispatch({ type: "pi-event", event: req }),
    });
    clientRef.current = client;
    try {
      const args = DEV_DEFAULTS.args;
      const env: Record<string, string> = {};
      if (DEV_DEFAULTS.preset !== "inherit" && DEV_DEFAULTS.apiKey.trim()) {
        env[PRESET_ENV_VAR[DEV_DEFAULTS.preset]] = DEV_DEFAULTS.apiKey.trim();
      }
      await client.start(DEV_DEFAULTS.exePath, args, DEV_DEFAULTS.cwd, env);
      // pi 启动时不发送任何就绪信号，用 get_state 作为就绪探针。
      await client.getState();

      const available = await client.getAvailableModels();
      // 选了提供商预设时，自动切到该提供商的第一个模型。
      const presetModel =
        DEV_DEFAULTS.preset !== "inherit"
          ? available.find((m) => m.provider === DEV_DEFAULTS.preset)
          : undefined;
      if (presetModel) {
        await client.setModel(presetModel.provider, presetModel.id);
        setCurrentModel(`${presetModel.provider}/${presetModel.id}`);
      } else if (available.length > 0) {
        setCurrentModel(`${available[0].provider}/${available[0].id}`);
      }

      // 会话持久化：从 sessionFile 反推会话目录，扫描已有会话。
      const sess = await client.getSessionState();
      if (sess.sessionFile) {
        const dir = dirname(sess.sessionFile);
        setSessionDir(dir);
        setCurrentSessionFile(sess.sessionFile);
        setSessions(await client.listSessions(dir));
      } else {
        setSessionDir("");
        setCurrentSessionFile("");
        setSessions([]);
      }
      setStatus("ready");
    } catch (err) {
      pushToast(`启动失败：${String(err)}`);
      await client.stop();
      setStatus("crashed");
    }
  }, [pushToast]);

  // 按默认配置自动启动一次（ref 防 StrictMode 双触发）。进程在应用退出
  // 时由 Rust 端 RunEvent::Exit 统一杀掉，故不在卸载时 stop（避免 dev
  // StrictMode 卸载/重挂的竞态）。
  useEffect(() => {
    if (autoStartedRef.current) return;
    autoStartedRef.current = true;
    void handleStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshSessions = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !sessionDir) return;
    try {
      setSessions(await client.listSessions(sessionDir));
    } catch (err) {
      pushToast(`刷新会话列表失败：${String(err)}`);
    }
  }, [sessionDir, pushToast]);

  const handleNewSession = useCallback(async () => {
    const client = clientRef.current;
    if (!client?.isRunning) return;
    try {
      await client.newSession();
      const sess = await client.getSessionState();
      const newPath = sess.sessionFile ?? "";
      if (newPath) setCurrentSessionFile(newPath);
      dispatchFile({ type: "clear" }, newPath);
      await refreshSessions();
    } catch (err) {
      pushToast(`新建会话失败：${String(err)}`);
    }
  }, [refreshSessions, pushToast]);

  const handleSwitchSession = useCallback(
    async (path: string) => {
      const client = clientRef.current;
      if (!client?.isRunning || path === currentSessionFile) return;
      try {
        await client.switchSession(path);
        const messages = await client.getMessages();
        dispatchFile({
          type: "load-session",
          messages: messages as AgentMessageShape[],
          sessionFile: path,
        } as ConversationAction, path);
        setCurrentSessionFile(path);
        await refreshSessions();
      } catch (err) {
        pushToast(`切换会话失败：${String(err)}`);
      }
    },
    [currentSessionFile, refreshSessions, pushToast],
  );

  const handleRenameConfirm = useCallback(
    async (name: string) => {
      const target = renameTarget;
      setRenameTarget(null);
      const client = clientRef.current;
      if (!target || !client?.isRunning) return;
      try {
        // set_session_name 只改当前会话；重命名非当前会话需先切过去。
        if (target.path !== currentSessionFile) {
          await client.switchSession(target.path);
          const messages = await client.getMessages();
          dispatchFile({
            type: "load-session",
            messages: messages as AgentMessageShape[],
            sessionFile: target.path,
          } as ConversationAction, target.path);
          setCurrentSessionFile(target.path);
        }
        await client.setSessionName(name);
        await refreshSessions();
      } catch (err) {
        pushToast(`重命名失败：${String(err)}`);
      }
    },
    [renameTarget, currentSessionFile, refreshSessions, pushToast],
  );

  const togglePin = useCallback((path: string) => {
    setPinned((prev) => {
      const next = prev.includes(path)
        ? prev.filter((p) => p !== path)
        : [path, ...prev];
      savePinned(next);
      return next;
    });
  }, []);

  const confirmDelete = useCallback(async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    const client = clientRef.current;
    if (!target || !client) return;
    try {
      // 删当前会话：先 newSession 让 pi 切走并释放该文件，再删磁盘。
      if (target.path === currentSessionFile) {
        await client.newSession();
        dispatch({ type: "clear" });
        const sess = await client.getSessionState();
        setCurrentSessionFile(sess.sessionFile ?? "");
      }
      await client.deleteSession(target.path);
      setPinned((prev) => {
        const next = prev.filter((p) => p !== target.path);
        savePinned(next);
        return next;
      });
      await refreshSessions();
    } catch (err) {
      pushToast(`删除失败：${String(err)}`);
    }
  }, [deleteTarget, currentSessionFile, refreshSessions, pushToast]);

  const handleSend = useCallback(async () => {
    const text = prompt.trim();
    const client = clientRef.current;
    if (!text || !client?.isRunning) return;
    setPrompt("");
    stickToBottomRef.current = true; // 发新消息时恢复贴底跟随
    dispatch({ type: "user-prompt", text });

    try {
      await client.sendPrompt(withRiskContext(text, latestRiskContext(conversation.items)));
    } catch (err) {
      // 被拒（如未配 API key）：撤回乐观插入的消息并恢复输入，避免
      // 界面显示一条其实没发送/没保存的消息。
      dispatch({ type: "undo-user-prompt" });
      setPrompt(text);
      pushToast(`未发送：${String(err)}`);
    }
  }, [conversation.items, prompt, pushToast]);

  const handleAbort = useCallback(async () => {
    try {
      await clientRef.current?.abort();
    } catch (err) {
      pushToast(`abort 失败：${String(err)}`);
    }
  }, [pushToast]);

  const handleRiskGenerate = useCallback(
    async (coordinates: [number, number][], _name?: string) => {
      if (riskAbortRef.current) return;
      const ac = new AbortController();
      riskAbortRef.current = ac;
      pendingRiskSurfaceRef.current = null;
      try {
        await streamRiskReport(
          { geometry: { kind: "polygon", coordinates } },
          {
            onEvent: (event, payload) => {
              switch (event) {
                case "stage":
                  dispatch({
                    type: "risk-event",
                    event: { type: "stage", text: String(payload.msg ?? "") },
                  });
                  break;
                case "a2ui":
                  pendingRiskSurfaceRef.current = payload as unknown as A2uiSurface;
                  break;
                case "done": {
                  const r = payload as Record<string, unknown>;
                  if (r.report_markdown) {
                    const report = r as unknown as RiskReportResponse;
                    if (pendingRiskSurfaceRef.current) {
                      dispatch({
                        type: "risk-event",
                        event: { type: "a2ui", payload: pendingRiskSurfaceRef.current },
                      });
                    }
                    dispatch({
                      type: "risk-event",
                      event: { type: "report-pending", text: "正在处理报告正文…" },
                    });
                    window.setTimeout(() => {
                      dispatch({
                        type: "set-risk-context",
                        text: buildRiskContext(report),
                        reportId: report.report_id,
                      });
                      dispatch({
                        type: "risk-event",
                        event: { type: "report", text: String(r.report_markdown), payload: r },
                      });
                    }, 600);
                  }
                  break;
                }
                case "error":
                  pendingRiskSurfaceRef.current = null;
                  dispatch({
                    type: "risk-event",
                    event: { type: "error", text: String((payload as Record<string, unknown>).msg ?? "") },
                  });
                  break;
              }
            },
            signal: ac.signal,
          },
        );
      } catch (err) {
        if (!ac.signal.aborted) {
          pendingRiskSurfaceRef.current = null;
          dispatch({
            type: "risk-event",
            event: { type: "error", text: String(err) },
          });
        }
      } finally {
        pendingRiskSurfaceRef.current = null;
        riskAbortRef.current = null;
      }
    },
    [dispatch],
  );

  const running = status === "ready";
  // 置顶会话排到前面（其余保持 list_sessions 的修改时间倒序）。
  const orderedSessions = [...sessions].sort(
    (a, b) =>
      (pinned.includes(a.path) ? 0 : 1) - (pinned.includes(b.path) ? 0 : 1),
  );

  return (
    <>
      <div className="toasts">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="toast"
            onClick={() => dismissToast(t.id)}
            title="点击关闭"
          >
            <AlertCircle size={15} className="toast-icon" />
            <span>{t.text}</span>
          </div>
        ))}
      </div>

      <div className="body">
        <aside className="sidebar">
          <div className="sidebar-head">
            <span className="sidebar-label">会话</span>
            <button
              className="icon-btn"
              onClick={handleNewSession}
              disabled={!running || !sessionDir}
              title="新建会话"
            >
              <Plus size={16} />
            </button>
          </div>
          {!sessionDir ? (
            <p className="sidebar-empty">
              {running
                ? "未启用持久化（移除 --no-session 后重启）"
                : "启动后显示会话列表"}
            </p>
          ) : (
            <div className="session-list">
              {sessions.length === 0 && (
                <p className="sidebar-empty">暂无会话</p>
              )}
              {orderedSessions.map((s) => {
                const isPinned = pinned.includes(s.path);
                return (
                  <div
                    key={s.path}
                    className={`session-item${
                      s.path === currentSessionFile ? " active" : ""
                    }${isPinned ? " pinned" : ""}`}
                    onClick={() => handleSwitchSession(s.path)}
                    title={s.path}
                  >
                    <div className="session-main">
                      <div className="session-title">
                        {isPinned && <Pin size={11} className="pin-mark" />}
                        {s.name || s.preview || "（空会话）"}
                      </div>
                      <div className="session-meta">
                        {s.message_count} 条 · {relTime(s.modified_ms)}
                        {s.path === currentSessionFile && " · 当前"}
                      </div>
                    </div>
                    <div className="session-actions">
                      <button
                        className="icon-btn sm"
                        title="重命名"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenameTarget(s);
                        }}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        className="icon-btn sm"
                        title={isPinned ? "取消置顶" : "置顶"}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePin(s.path);
                        }}
                      >
                        {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                      </button>
                      <button
                        className="icon-btn sm danger"
                        title="删除会话"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(s);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        <div className="main-col">
          <header className="toolbar status-bar">
            <span className={`status-dot status-${status}`} />
            <span className="status-label">{STATUS_LABEL[status]}</span>
            {currentModel && (
              <span className="status-model">{currentModel}</span>
            )}
            <span className="status-spacer" />
            {(status === "stopped" || status === "crashed") && (
              <button className="btn-ghost" onClick={handleStart}>
                重新连接
              </button>
            )}
          </header>

          <div className="messages-area">
          <section
            className="messages"
            ref={messagesRef}
            onScroll={handleMessagesScroll}
          >
            {conversation.items.length === 0 && (
              <p className="placeholder">
                启动 pi 后在下方输入 prompt。流式回复、工具调用会显示在这里。
              </p>
            )}
            {conversation.items.map((item, i) => {
              switch (item.kind) {
                case "user":
                  return (
                    <div
                      key={i}
                      className="msg msg-user"
                      data-q={i}
                      ref={(el) => {
                        if (el) qElsRef.current.set(i, el);
                        else qElsRef.current.delete(i);
                      }}
                    >
                      {item.text}
                    </div>
                  );
                case "assistant":
                  return (
                    <div key={i} className="msg msg-assistant">
                      {item.thinking && (
                        <details className="thinking">
                          <summary>
                            <ChevronRight size={13} className="chev" />
                            <Brain size={13} /> 思考过程
                          </summary>
                          <div className="thinking-body">{item.thinking}</div>
                        </details>
                      )}
                      {item.text && (
                        <Markdown>
                          {item.text.replace(TRIGGER_MARKER, "")}
                        </Markdown>
                      )}
                      {!item.done && <span className="cursor" />}
                    </div>
                  );
                case "tool":
                  return (
                    <details
                      key={i}
                      className={`msg msg-tool tool-${item.status}`}
                    >
                      <summary>
                        <ChevronRight size={13} className="chev" />
                        <span className="tool-name">{item.toolName}</span>
                        <span className="tool-args">{item.argsSummary}</span>
                        <ToolStatusIcon status={item.status} />
                      </summary>
                      <div className="tool-detail">
                        <div className="tool-section-label">参数</div>
                        <pre>{item.args}</pre>
                        {item.resultText && (
                          <>
                            <div className="tool-section-label">结果</div>
                            <pre>{item.resultText}</pre>
                          </>
                        )}
                      </div>
                    </details>
                  );
                case "a2ui":
                  if (!hasNonChartComponents(item.surface)) return null;
                  if (
                    item.surface.surfaceId !== "geo-upload" &&
                    conversation.items
                      .slice(i + 1)
                      .some((later) => later.kind === "risk-report" || later.kind === "risk-rendering")
                  ) {
                    return null;
                  }
                  return (
                    <div key={i} className="msg msg-a2ui">
                      <ErrorBoundary>
                        <A2uiRenderer
                          surface={item.surface}
                          filter={isNotChartType}
                          onAction={(act: A2uiAction) => {
                            if (act.action === "export_report") {
                              const payload = act.payload as { reportId?: string } | undefined;
                              if (payload?.reportId) {
                                void handleExportReport(payload.reportId);
                              }
                              return;
                            }
                            if (
                              act.action === "generate_report" &&
                              act.payload
                            ) {
                              const p = act.payload as {
                                coordinates?: [number, number][];
                                name?: string;
                              };
                            if (p.coordinates) {
                              dispatch({ type: "mark-geo-upload-submitted" });
                              handleRiskGenerate(p.coordinates, p.name);
                            }
                            }
                          }}
                        />
                      </ErrorBoundary>
                    </div>
                  );
                case "risk-stages":
                  {
                    const lines = item.text.split("\n");
                    const hasLaterRiskResult = conversation.items
                      .slice(i + 1)
                      .some((later) => later.kind === "risk-rendering" || later.kind === "risk-report");
                    return (
                      <div key={i} className="msg msg-risk-stages">
                        {lines.map((line, j) => {
                          const active = !hasLaterRiskResult && j === lines.length - 1;
                          return (
                            <div key={j} className="risk-stage-line">
                              {active ? (
                                <span className="risk-stage-dot" />
                              ) : (
                                <CheckCircle2 size={13} className="tool-icon ok" />
                              )}
                              {line.replace(/^✓ /, "")}
                            </div>
                          );
                        })}
                      </div>
                    );
                  }
                case "risk-rendering":
                  return (
                    <div key={i} className="msg msg-assistant">
                      <div className="markdown">
                        <div className="markdown-loading">{item.text}</div>
                      </div>
                    </div>
                  );
                case "risk-report":
                  {
                    const chartSurface = findPreviousChartSurface(conversation.items, i);
                    return (
                      <RiskReportMessage
                        key={i}
                        text={item.text}
                        chartSurface={chartSurface}
                        reportId={item.reportId}
                        onDownload={(url, suggestedName) => void handleDownloadUrl(url, suggestedName)}
                        onToast={pushToast}
                      />
                    );
                  }
                case "risk-context":
                  return null;
              }
            })}
            <div ref={messagesEndRef} />
          </section>

          {questions.length >= 5 && (
            <div className="qnav">
              {/* 提问 ≥5 条才显示；平时只显示细刻度，hover 展开全部 */}
              <div className="qnav-ticks">
                {questions.map((q) => (
                  <span
                    key={q.i}
                    className={`qnav-tick${q.i === activeQ ? " active" : ""}`}
                  />
                ))}
              </div>
              <div className="qnav-panel">
                <div className="qnav-head">历史提问（{questions.length}）</div>
                <div className="qnav-list">
                  {questions.map((q) => (
                    <button
                      key={q.i}
                      className={`qnav-item${q.i === activeQ ? " active" : ""}`}
                      title={q.text}
                      onClick={() =>
                        qElsRef.current.get(q.i)?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        })
                      }
                    >
                      {q.text}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          </div>

          <footer className="composer">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                running ? "输入消息，Enter 发送 · Shift+Enter 换行" : "先启动 pi"
              }
              disabled={!running}
              rows={2}
            />
            {conversation.isStreaming ? (
              <button
                className="send-btn abort"
                onClick={handleAbort}
                title="中止"
              >
                <Square size={16} />
              </button>
            ) : (
              <button
                className="send-btn"
                onClick={handleSend}
                disabled={!running || !prompt.trim()}
                title="发送"
              >
                <SendHorizontal size={16} />
              </button>
            )}
          </footer>

          <details className="stderr-panel">
            <summary>
              <ChevronRight size={13} className="chev" />
              stderr（{stderrLines.length}）
            </summary>
            <pre>{stderrLines.join("\n")}</pre>
          </details>
        </div>
      </div>

      <PromptModal
        open={renameTarget !== null}
        title="重命名会话"
        placeholder="输入会话名称"
        initialValue={renameTarget?.name ?? ""}
        confirmLabel="重命名"
        onConfirm={handleRenameConfirm}
        onCancel={() => setRenameTarget(null)}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="删除会话"
        message={`确定删除「${deleteTarget?.name || deleteTarget?.preview || "（空会话）"}」？此操作不可恢复。`}
        confirmLabel="删除"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}


