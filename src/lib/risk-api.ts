// 灾圈监测点风险研判 · API client（对接 GeoSafeAIStudio FastAPI）。
// 收敛 base-url 拼接 / SSE 解析 / 相对静态 URL 重写三件事。契约见
// GeoSafeAIStudio/docs/灾圈监测点风险研判_前端集成对接说明.md。

const API_BASE_KEY = "risk.apiBaseUrl";
const DEFAULT_API_BASE = "http://127.0.0.1:8000";

export function getApiBaseUrl(): string {
  return localStorage.getItem(API_BASE_KEY) || DEFAULT_API_BASE;
}

export function setApiBaseUrl(url: string): void {
  localStorage.setItem(API_BASE_KEY, url.trim().replace(/\/+$/, ""));
}

/** 相对静态 URL（/static/...）→ 绝对地址。 */
export function absStatic(rel: string): string {
  try {
    return new URL(rel, getApiBaseUrl()).href;
  } catch {
    return rel;
  }
}

export function getBundleUrl(reportId: string, versionId?: string): string {
  const url = new URL(
    `/api/v1/risk-report/${reportId}/bundle`,
    getApiBaseUrl(),
  );
  if (versionId) url.searchParams.set("version_id", versionId);
  return url.href;
}

// ── 类型（照对接说明 §3） ──────────────────────────────────

export interface PolygonGeometry {
  kind: "polygon";
  coordinates: [number, number][]; // WGS84 [lon, lat]，≥3
}

export interface RiskReportRequest {
  geometry: PolygonGeometry;
  report_id?: string;
}

export interface Judgement {
  overall_risk?: { level: string; basis: string };
  dominant_hazard?: { type: string; cause_analysis: string; source_note: string };
  common_induce_factors?: string[];
  trend?: { judgment: string; evidence_points: string[] };
  key_points?: { monitor_point_code: string; reason: string; suggestion: string }[];
  recommendations?: { urgent: string[]; near_term: string[]; routine: string[] };
  data_limitations?: string[];
}


export interface ConversationSummaryCard {
  label: string;
  value: string;
}

export interface ConversationEvidenceGroup {
  title: string;
  items: string[];
}

export interface ConversationKeyPoint {
  monitor_point_code: string;
  risk_label?: string;
  reason: string;
  suggestion: string;
  actions?: { id: string; label: string }[];
}

export interface ConversationTask {
  priority: string;
  task: string;
}

export interface ConversationQuickReply {
  id: string;
  label: string;
  prompt: string;
}

export interface ConversationalResult {
  mode: "chat_result";
  report_id: string;
  opening: string;
  summary_cards: ConversationSummaryCard[];
  evidence_groups: ConversationEvidenceGroup[];
  key_points: ConversationKeyPoint[];
  recommendation_tasks: ConversationTask[];
  quick_replies: ConversationQuickReply[];
  actions: { id: string; label: string }[];
}
export interface RiskReportResponse {
  report_id: string;
  point_count: number;
  report_markdown: string;
  judgement?: Judgement;
  figures?: Record<string, string>;
  attachments?: Record<string, string>;
  conversation?: ConversationalResult | null;
}

export interface RiskReportVersionMeta {
  version_id: string;
  version: number;
  created_at: string;
  source: "initial" | "revision" | string;
  figures: Record<string, string>;
  attachments: Record<string, string>;
  change_summary: string[];
}

export interface RiskReportCurrentVersion {
  version_id: string;
  version: number;
  report_markdown: string;
  figures: Record<string, string>;
  attachments: Record<string, string>;
}

export interface RiskReportDetailResponse {
  report_id: string;
  current_version: number;
  versions: RiskReportVersionMeta[];
  current: RiskReportCurrentVersion;
}

export interface RiskReportAnnotation {
  block_id: string;
  block_text: string;
  comment: string;
}

export interface RiskReportReviseRequest {
  base_version_id: string;
  annotations: RiskReportAnnotation[];
  mode: "full_markdown";
}

export interface RiskReportReviseResponse {
  report_id: string;
  version_id: string;
  version: number;
  report_markdown: string;
  figures: Record<string, string>;
  attachments: Record<string, string>;
  change_summary: string[];
}

export type RiskEventType =
  | "stage"
  | "reasoning"
  | "content"
  | "validation"
  | "a2ui"
  | "warn"
  | "done"
  | "error";

export type RiskEventHandler = (
  event: RiskEventType | string,
  payload: Record<string, unknown>,
) => void;

// ── SSE 帧解析（移植参考实现 parseSSE） ─────────────────────

function parseSSEFrame(raw: string): {
  event: string;
  payload: Record<string, unknown>;
} {
  let event = "message";
  let data = "";
  for (const line of raw.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data += line.slice(5).replace(/^ /, "");
  }
  let payload: Record<string, unknown> = {};
  try {
    payload = data ? JSON.parse(data) : {};
  } catch {
    /* 容错：非 JSON data 当空对象 */
  }
  return { event, payload };
}

/**
 * SSE 流式生成报告。fetch + ReadableStream 手动解析 text/event-stream
 * （POST 带 body，原生 EventSource 不支持）。以 done/error 收尾。
 */
export async function streamRiskReport(
  req: RiskReportRequest,
  opts: { onEvent: RiskEventHandler; signal?: AbortSignal },
): Promise<RiskReportResponse> {
  const url = new URL("/api/v1/risk-report/stream", getApiBaseUrl()).href;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(req),
    signal: opts.signal,
  });
  if (!resp.ok || !resp.body) {
    const detail = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}${detail ? `：${detail}` : ""}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let result: RiskReportResponse | null = null;

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buf.indexOf("\n\n")) !== -1) {
      const frame = buf.slice(0, sep);
      buf = buf.slice(sep + 2);
      if (!frame.trim()) continue;

      const { event, payload } = parseSSEFrame(frame);
      opts.onEvent(event, payload);

      if (event === "done") {
        result = payload as unknown as RiskReportResponse;
      } else if (event === "error") {
        throw new Error(String(payload.msg ?? "生成失败"));
      }
    }
  }

  if (!result) throw new Error("SSE 流意外结束，未收到 done 事件");
  return result;
}

/** 同步降级端点：一次性返回完整报告。 */
/** 发送 A2UI 交互操作到后端。 */
export async function sendA2uiAction(
  reportId: string,
  surfaceId: string,
  action: string,
  componentId: string,
  payload?: unknown,
): Promise<void> {
  const url = new URL("/api/v1/a2ui/action", getApiBaseUrl()).href;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ report_id: reportId, surfaceId, action, componentId, payload }),
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => "");
    throw new Error(`A2UI action 失败：HTTP ${resp.status}${detail ? `：${detail}` : ""}`);
  }
}

/** 获取报告版本列表和当前版本内容。 */
export async function getRiskReport(
  reportId: string,
  signal?: AbortSignal,
): Promise<RiskReportDetailResponse> {
  const url = new URL(`/api/v1/risk-report/${reportId}`, getApiBaseUrl()).href;
  const resp = await fetch(url, { signal });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}${detail ? `：${detail}` : ""}`);
  }
  return (await resp.json()) as RiskReportDetailResponse;
}

/** 根据段落批注生成新版完整 Markdown。 */
export async function reviseRiskReport(
  reportId: string,
  req: RiskReportReviseRequest,
  signal?: AbortSignal,
): Promise<RiskReportReviseResponse> {
  const url = new URL(`/api/v1/risk-report/${reportId}/revise`, getApiBaseUrl()).href;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}${detail ? `：${detail}` : ""}`);
  }
  return (await resp.json()) as RiskReportReviseResponse;
}

export async function createRiskReport(
  req: RiskReportRequest,
  signal?: AbortSignal,
): Promise<RiskReportResponse> {
  const url = new URL("/api/v1/risk-report", getApiBaseUrl()).href;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}${detail ? `：${detail}` : ""}`);
  }
  return (await resp.json()) as RiskReportResponse;
}
