import { useCallback, useMemo, useRef, useState } from "react";
import {
  Upload,
  Play,
  Square,
  AlertCircle,
  ChevronRight,
  Brain,
  Loader2,
  CheckCircle2,
  Bug,
} from "lucide-react";
import { RiskReportViewer } from "../components/RiskReportViewer";
import { RiskConversationView } from "../components/RiskConversationView";
import {
  streamRiskReport,
  sendA2uiAction,
  getApiBaseUrl,
  setApiBaseUrl,
  type RiskReportRequest,
  type RiskReportResponse,
  type ConversationalResult,
} from "../lib/risk-api";
import {
  A2uiRenderer,
  type A2uiSurface,
  type A2uiAction,
} from "../lib/a2ui";
import { ErrorBoundary } from "../lib/a2ui/ErrorBoundary";
import { isChartComponent } from "../lib/a2ui/ChartInline";
import {
  parseGeoFile,
  ACCEPTED_GEO_EXTENSIONS,
  type ParsedPolygon,
} from "../lib/geo-import";

type Phase = "idle" | "running" | "done" | "error";
const BIG_REPORT_BYTES = 400_000;

export function RiskPanel() {
  const [apiBase, setApiBase] = useState(getApiBaseUrl());
  const [polygon, setPolygon] = useState<ParsedPolygon | null>(null);
  const [fileName, setFileName] = useState("");

  const [phase, setPhase] = useState<Phase>("idle");
  const [stages, setStages] = useState<string[]>([]);
  const [reasoning, setReasoning] = useState("");
  const [report, setReport] = useState<RiskReportResponse | null>(null);
  const [conversation, setConversation] = useState<ConversationalResult | null>(null);
  const [forceBig, setForceBig] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [a2uiSurface, setA2uiSurface] = useState<A2uiSurface | null>(null);
  const [showDebug, setShowDebug] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const toastIdRef = useRef(0);

  const pushToast = useCallback((text: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);

  const onApiBaseChange = (v: string) => {
    setApiBase(v);
    setApiBaseUrl(v);
  };

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setFileName(file.name);
      try {
        const parsed = await parseGeoFile(file);
        setPolygon(parsed);
        parsed.warnings.forEach((w) => pushToast(w));
      } catch (err) {
        setPolygon(null);
        pushToast(`解析失败：${String(err)}`);
      }
    },
    [pushToast],
  );

  const handleEvent = useCallback(
    (event: string, payload: Record<string, unknown>) => {
      switch (event) {
        case "stage":
          setStages((prev) => [
            ...prev,
            String(payload.msg ?? payload.stage ?? ""),
          ]);
          break;
        case "reasoning":
          setReasoning((prev) => prev + String(payload.text ?? ""));
          break;
        case "validation":
          pushToast(
            payload.ok
              ? "研判校验通过"
              : `校验未过：${(payload.errors as string[] | undefined)?.join("；") ?? ""}（将重生成）`,
          );
          break;
        case "warn":
          pushToast(`提醒：${String(payload.msg ?? "")}`);
          break;
        case "conversation":
          setConversation(payload as unknown as ConversationalResult);
          break;
        case "a2ui":
          setA2uiSurface(payload as unknown as A2uiSurface);
          break;
        // content / done / error 由 promise 流程处理
      }
    },
    [pushToast],
  );

  const handleGenerate = useCallback(async () => {
    if (!polygon) {
      pushToast("请先上传并解析灾圈文件");
      return;
    }
    const req: RiskReportRequest = {
      geometry: { kind: "polygon", coordinates: polygon.coordinates },
    };
    setPhase("running");
    setStages([]);
    setReasoning("");
    setReport(null);
    setConversation(null);
    setA2uiSurface(null);
    setForceBig(false);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const result = await streamRiskReport(req, { onEvent: handleEvent, signal: ac.signal });
      setReport(result);
      if (result.conversation) setConversation(result.conversation);
      setPhase("done");
    } catch (err) {
      if (ac.signal.aborted) {
        pushToast("已取消生成");
        setPhase("idle");
      } else {
        pushToast(`生成失败：${String(err)}`);
        setPhase("error");
      }
    } finally {
      abortRef.current = null;
    }
  }, [polygon, handleEvent, pushToast]);

  const handleAbort = useCallback(() => abortRef.current?.abort(), []);

  const downloadFile = useCallback(
    async (url: string, suggestedName?: string) => {
      try {
        const result = await window.piGui.downloadFile(url, suggestedName);
        pushToast(result.canceled ? "已取消导出" : `导出完成：${result.path}`);
      } catch (err) {
        pushToast(`导出失败：${String(err)}`);
      }
    },
    [pushToast],
  );

  const handleA2uiAction = useCallback(
    async (action: A2uiAction) => {
      if (!report?.report_id) return;
      try {
        await sendA2uiAction(
          report.report_id,
          action.surfaceId,
          action.action,
          action.componentId,
          action.payload,
        );
      } catch (err) {
        pushToast(`A2UI 操作失败：${String(err)}`);
      }
    },
    [report?.report_id, pushToast],
  );

  const running = phase === "running";
  const level = report?.judgement?.overall_risk?.level ?? "—";
  const figs = report ? Object.entries(report.figures ?? {}) : [];
  const mdBig = report ? report.report_markdown.length > BIG_REPORT_BYTES : false;
  const hasA2uiContent = (a2uiSurface?.components.length ?? 0) > 0;

  // ── 调试信息 ──
  const debugInfo = useMemo(() => {
    if (!report) return null;
    const comps = a2uiSurface?.components ?? [];

    // A2UI 组件清单
    const compList = comps.map((c) => ({ id: c.id, type: c.type }));

    // Markdown 中的 A2UI 标记
    const m = report.report_markdown.match(/<!--a2ui:(\w+)-->/g) ?? [];
    const markers = m.map((t) => {
      const mid = t.match(/<!--a2ui:(\w+)-->/)?.[1] ?? "?";
      return { id: mid, found: comps.some((c) => c.id === mid) };
    });

    // 图表匹配：figures vs A2UI chart 组件
    const chartComps = comps.filter(isChartComponent);
    const chartMatches = Object.keys(report.figures ?? {}).map((figKey) => {
      const hasA2ui = chartComps.some((c) => figKey.includes(c.id) || c.id.includes(figKey));
      return { key: figKey, hasA2ui };
    });

    const chartImgCount = report.report_markdown.match(/!\[.*?\]\(.*?\)/g)?.length ?? 0;

    return { compList, markers, chartMatches, chartComps: chartComps.length, chartImgCount };
  }, [report, a2uiSurface]);

  return (
    <div className="risk-panel">
      <div className="toasts">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="toast"
            onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
          >
            <AlertCircle size={15} className="toast-icon" />
            <span>{t.text}</span>
          </div>
        ))}
      </div>

      {/* 左栏：配置 + 选区 + 生成 */}
      <aside className="risk-config">
        <div className="risk-section-title">服务地址</div>
        <input
          value={apiBase}
          onChange={(e) => onApiBaseChange(e.target.value)}
          placeholder="API_BASE_URL"
          disabled={running}
        />

        <div className="risk-section-title">灾圈选区</div>
        <label className={`upload-zone${running ? " disabled" : ""}`}>
          <input
            type="file"
            accept={ACCEPTED_GEO_EXTENSIONS}
            disabled={running}
            onChange={(e) => onFile(e.target.files?.[0])}
            hidden
          />
          <Upload size={18} />
          <span>{fileName || "上传 GeoJSON / Shapefile(.zip/.shp) / KML"}</span>
        </label>
        {polygon && (
          <div className="risk-hint ok">
            已解析 {polygon.vertexCount} 个顶点
            {polygon.name ? ` · ${polygon.name}` : ""}
          </div>
        )}
        {polygon?.warnings.map((w, i) => (
          <div key={i} className="risk-hint warn">
            {w}
          </div>
        ))}

        {running ? (
          <button className="btn-ghost risk-go" onClick={handleAbort}>
            <Square size={15} /> 取消
          </button>
        ) : (
          <button
            className="btn-accent risk-go"
            onClick={() => handleGenerate()}
            disabled={!polygon}
          >
            <Play size={15} /> 生成报告
          </button>
        )}
      </aside>

      {/* 右栏：进度 / 思考流 / 报告 */}
      <div className="risk-result">
        {phase === "idle" && !report && (
          <p className="placeholder">上传灾圈文件后点「生成报告」。</p>
        )}

        {(running || stages.length > 0) && !report && (
          <div className="risk-progress">
            <div className="risk-stages">
              {stages.map((s, i) => (
                <div key={i} className="risk-stage-line">
                  {running && i === stages.length - 1 ? (
                    <span className="risk-stage-dot" />
                  ) : (
                    <CheckCircle2 size={13} className="tool-icon ok" />
                  )}
                  {s}
                </div>
              ))}
              {running && (
                <div className="risk-stage-line">
                  <Loader2 size={13} className="spin tool-icon" /> 处理中…
                </div>
              )}
            </div>
            {reasoning && (
              <details className="thinking" open>
                <summary>
                  <ChevronRight size={13} className="chev" />
                  <Brain size={13} /> AI 研判思考流
                </summary>
                <div className="thinking-body">{reasoning}</div>
              </details>
            )}
          </div>
        )}

        {conversation && (
          <RiskConversationView
            result={conversation}
            onQuickReply={(nextPrompt) => pushToast(`快捷追问：${nextPrompt}`)}
          />
        )}

        {hasA2uiContent && a2uiSurface && (
          <div className="risk-report-a2ui">
            <ErrorBoundary>
              <A2uiRenderer surface={a2uiSurface} onAction={handleA2uiAction} />
            </ErrorBoundary>
          </div>
        )}

        {report && (
          <div className="risk-report">
            <div className="risk-summary">
              <div className="stat">
                <div className="stat-n">{report.point_count}</div>
                <div className="stat-l">圈内有效监测点</div>
              </div>
              <div className="stat">
                <div className="stat-n">{level}</div>
                <div className="stat-l">整体风险等级</div>
              </div>
              <div className="stat">
                <div className="stat-n">{figs.length}</div>
                <div className="stat-l">图件数</div>
              </div>
              <div className="stat">
                <div className="stat-n">
                  {(report.report_markdown.length / 1024).toFixed(0)}K
                </div>
                <div className="stat-l">报告字符</div>
              </div>
            </div>

            {mdBig && !forceBig ? (
              <div className="risk-hint warn">
                报告较大（
                {(report.report_markdown.length / 1024 / 1024).toFixed(2)} MB），
                已跳过自动渲染以免卡顿。
                <button
                  className="btn-ghost"
                  onClick={() => setForceBig(true)}
                  style={{ marginLeft: 8 }}
                >
                  强制渲染
                </button>
              </div>
            ) : (
              <RiskReportViewer
                reportId={report.report_id}
                markdown={report.report_markdown}
                chartSurface={hasA2uiContent ? a2uiSurface : null}
                attachments={report.attachments ?? {}}
                onA2uiAction={handleA2uiAction}
                onDownload={(url, suggestedName) => void downloadFile(url, suggestedName)}
                onToast={pushToast}
              />
            )}

            {/* ── 调试面板 ── */}
            <div className="risk-debug">
              <button
                className={`btn-ghost sm${showDebug ? " active" : ""}`}
                onClick={() => setShowDebug((v) => !v)}
              >
                <Bug size={13} />
                {showDebug ? "收起调试" : "调试信息"}
              </button>
              {showDebug && debugInfo && (
                <pre className="debug-content">
{`A2UI Surface: ${debugInfo.compList.length} 个组件
${debugInfo.compList.map((c) => `  ${c.id} (${c.type})`).join("\n") || "  (无)"}

Markdown 中检测到 ${debugInfo.markers.length} 个 A2UI 标记:
${debugInfo.markers.map((m) => `  <!--a2ui:${m.id}--> ${m.found ? "✓ 组件存在" : "✗ 未找到组件"}`).join("\n") || "  (无)"}

图表匹配 (A2UI chart 组件: ${debugInfo.chartComps} 个, Markdown img 标签: ${debugInfo.chartImgCount} 个):
${debugInfo.chartMatches.map((c) => `  ${c.key} ${c.hasA2ui ? "→ A2UI ✓" : "→ 仅静态图"}`).join("\n") || "  (无)"}
`}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
