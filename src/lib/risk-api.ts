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

// ── 独立能力 API 类型（§3.5） ──────────────────────────────

export interface GisAnalysisRequest {
  geometry: PolygonGeometry;
  include_dem?: boolean;
}

export interface SpatialAnalysisResult {
  zone_geometry_desc: string;
  zone_boundary_wgs84: [number, number][];
  map_center: [number, number];
  zone_area: string;
  cluster_labels: number[];
  cluster_hulls_wgs84: [number, number][][];
  clusters_detail: { cluster_id: number; member_count: number; codes: string[] }[];
  cluster_count: number;
  clustered_point_count: number;
  cluster_summary_truncated: boolean;
  cluster_summary: string;
  hotspot_grid: { lon: number[]; lat: number[]; z: number[] } | null;
  hotspot_summary: string;
  extent_polygon_wgs84: [number, number][] | null;
  affected_extent_summary: string;
}

export interface DemAnalysisResult {
  enabled: boolean;
  available: boolean;
  source: string;
  summary: string;
  terrain_data_source: string;
  elevation_min_m: number;
  elevation_max_m: number;
  elevation_mean_m: number;
  valid_point_count: number;
  sampled_point_count: number;
  raster_count: number;
  elevation_by_code: Record<string, number>;
  slope_min_deg: number;
  slope_max_deg: number;
  slope_mean_deg: number;
  valid_slope_count: number;
  slope_by_code: Record<string, number>;
}

export interface GisAnalysisResult {
  point_count: number;
  spatial: SpatialAnalysisResult;
  dem: DemAnalysisResult | null;
  missing: Record<string, number>;
  records: Record<string, unknown>[];
}

export interface StatisticsRequest {
  records: Record<string, unknown>[];
}

export interface StatisticsResult {
  point_count: number;
  type_distribution: Record<string, number>;
  type_distribution_str: string;
  scale_distribution: Record<string, number>;
  scale_distribution_str: string;
  warning_level_distribution: Record<string, number>;
  warning_level_distribution_str: string;
  hidden_danger_count: number;
  hidden_danger_ratio_str: string;
  threaten_population_total: number;
  threaten_residents_total: number;
  threaten_assets_total: number;
}

export interface TrendAnalysisRequest {
  geometry: PolygonGeometry;
}

export interface TrendAnalysisResult {
  data: Record<string, unknown>;
}

export interface WarningAnalysisRequest {
  codes: string[];
}

export interface WarningAnalysisResult {
  warning_history_summary: string;
  warning_history_detail: string;
  warning_history_limitations: string[];
}

export interface HazardAnalysisRequest {
  geometry: PolygonGeometry;
}

export interface HazardAnalysisResult {
  data: Record<string, unknown>;
}

export interface ReviseChatRiskReportRequest {
  base_version_id: string;
  instruction: string;
  mode: "full_markdown";
}

export type RiskEventType =
  | "stage"
  | "reasoning"
  | "content"
  | "validation"
  | "conversation"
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
  const dataLines: string[] = [];
  for (const line of raw.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
  }
  const data = dataLines.join("\n");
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

  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      buf += decoder.decode();
      break;
    }
    buf += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buf.replace(/\r\n/g, "\n").indexOf("\n\n")) !== -1) {
      const normalized = buf.replace(/\r\n/g, "\n");
      const frame = normalized.slice(0, sep);
      buf = normalized.slice(sep + 2);
      if (!frame.trim()) continue;

      const { event, payload } = parseSSEFrame(frame);
      opts.onEvent(event, payload);

      if (event === "done") {
        await reader.cancel().catch(() => undefined);
        return payload as unknown as RiskReportResponse;
      }
      if (event === "error") {
        await reader.cancel().catch(() => undefined);
        throw new Error(String(payload.msg ?? "生成失败"));
      }
    }
  }

  if (buf.trim()) {
    for (const frame of buf.replace(/\r\n/g, "\n").split(/\n\n+/)) {
      if (!frame.trim()) continue;
      const { event, payload } = parseSSEFrame(frame);
      opts.onEvent(event, payload);
      if (event === "done") return payload as unknown as RiskReportResponse;
      if (event === "error") throw new Error(String(payload.msg ?? "生成失败"));
    }
  }

  throw new Error("SSE 流意外结束，未收到 done 事件");
}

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

// ── 独立能力 API（§3.5）──

/** GIS 空间/DEM 分析：按灾圈筛选点位并完成空间分析，不生成报告。 */
export async function analyzeGisZone(
  req: GisAnalysisRequest,
  signal?: AbortSignal,
): Promise<GisAnalysisResult> {
  const url = new URL("/api/v1/capabilities/gis/analyze-zone", getApiBaseUrl()).href;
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
  return (await resp.json()) as GisAnalysisResult;
}

/** 分类统计与威胁汇总：按监测点记录计算，不生成报告。 */
export async function computeStatistics(
  req: StatisticsRequest,
  signal?: AbortSignal,
): Promise<StatisticsResult> {
  const url = new URL("/api/v1/capabilities/statistics/compute", getApiBaseUrl()).href;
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
  return (await resp.json()) as StatisticsResult;
}

/** 变形趋势分析：按灾圈几何筛选点位的变形趋势，不生成报告。 */
export async function analyzeTrends(
  req: TrendAnalysisRequest,
  signal?: AbortSignal,
): Promise<TrendAnalysisResult> {
  const url = new URL("/api/v1/capabilities/trends/analyze", getApiBaseUrl()).href;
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
  return (await resp.json()) as TrendAnalysisResult;
}

/** 预警历史汇总：按监测点编号查询并汇总，不生成报告。 */
export async function analyzeWarningHistory(
  req: WarningAnalysisRequest,
  signal?: AbortSignal,
): Promise<WarningAnalysisResult> {
  const url = new URL("/api/v1/capabilities/warning/analyze", getApiBaseUrl()).href;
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
  return (await resp.json()) as WarningAnalysisResult;
}

/** 分灾种专项分析：按灾圈完成滑坡/崩塌/泥石流分析，不生成报告。 */
export async function analyzeHazardModels(
  req: HazardAnalysisRequest,
  signal?: AbortSignal,
): Promise<HazardAnalysisResult> {
  const url = new URL("/api/v1/capabilities/hazard/analyze", getApiBaseUrl()).href;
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
  return (await resp.json()) as HazardAnalysisResult;
}

// ── 对话式修订（§3.2.4） ──

/** 根据自然语言修改指令生成新版本完整 Markdown。 */
export async function reviseChatRiskReport(
  reportId: string,
  req: ReviseChatRiskReportRequest,
  signal?: AbortSignal,
): Promise<RiskReportReviseResponse> {
  const url = new URL(`/api/v1/risk-report/${reportId}/revise-chat`, getApiBaseUrl()).href;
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
