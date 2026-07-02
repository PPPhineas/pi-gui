import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, MessageSquarePlus, RefreshCw, Trash2, Wand2 } from "lucide-react";
import { Markdown } from "./Markdown";
import { A2uiRenderer, type A2uiAction, type A2uiSurface } from "../lib/a2ui";
import { ErrorBoundary } from "../lib/a2ui/ErrorBoundary";
import {
  absStatic,
  getBundleUrl,
  getRiskReport,
  reviseRiskReport,
  type RiskReportAnnotation,
  type RiskReportDetailResponse,
} from "../lib/risk-api";

interface ReportAnnotationState extends RiskReportAnnotation {
  status: "open" | "applied";
  block_index?: number;
}

type ReportVersionBodies = Record<string, { markdown: string; attachments: Record<string, string> }>;

interface ReportVersionCache {
  detail?: RiskReportDetailResponse;
  selectedVersionId?: string;
  bodies: ReportVersionBodies;
}

interface RiskReportViewerProps {
  reportId?: string;
  markdown: string;
  chartSurface?: A2uiSurface | null;
  attachments?: Record<string, string>;
  onA2uiAction?: (action: A2uiAction) => void;
  onDownload: (url: string, suggestedName?: string) => void;
  onToast?: (message: string) => void;
}

const ANNOTATION_STORAGE_PREFIX = "risk.annotations.";
const VERSION_STORAGE_PREFIX = "risk.reportVersions.";

function versionLabel(version: number, source?: string): string {
  return `v${version}${source === "revision" ? " 修订" : " 原始"}`;
}

function getAnnotationStorageKey(reportId: string): string {
  return `${ANNOTATION_STORAGE_PREFIX}${reportId}`;
}

function getVersionStorageKey(reportId: string): string {
  return `${VERSION_STORAGE_PREFIX}${reportId}`;
}

function isAnnotationState(value: unknown): value is ReportAnnotationState {
  const annotation = value as Partial<ReportAnnotationState>;
  return (
    typeof annotation?.block_id === "string" &&
    typeof annotation.block_text === "string" &&
    typeof annotation.comment === "string" &&
    (annotation.block_index === undefined || typeof annotation.block_index === "number") &&
    (annotation.status === "open" || annotation.status === "applied")
  );
}

function loadAnnotations(reportId?: string): ReportAnnotationState[] {
  if (!reportId) return [];
  try {
    const raw = localStorage.getItem(getAnnotationStorageKey(reportId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isAnnotationState) : [];
  } catch {
    return [];
  }
}

function saveAnnotations(reportId: string | undefined, annotations: ReportAnnotationState[]): void {
  if (!reportId) return;
  try {
    if (annotations.length) {
      localStorage.setItem(getAnnotationStorageKey(reportId), JSON.stringify(annotations));
    } else {
      localStorage.removeItem(getAnnotationStorageKey(reportId));
    }
  } catch {
    // localStorage quota or privacy mode; annotations still work for current mount.
  }
}

function isVersionBodies(value: unknown): value is ReportVersionBodies {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value as Record<string, unknown>).every((entry) => {
    const body = entry as Partial<{ markdown: unknown; attachments: unknown }>;
    return (
      typeof body.markdown === "string" &&
      Boolean(body.attachments) &&
      typeof body.attachments === "object" &&
      !Array.isArray(body.attachments)
    );
  });
}

function isReportDetail(value: unknown): value is RiskReportDetailResponse {
  const detail = value as Partial<RiskReportDetailResponse>;
  return (
    typeof detail?.report_id === "string" &&
    typeof detail.current_version === "number" &&
    Array.isArray(detail.versions) &&
    Boolean(detail.current) &&
    typeof detail.current === "object"
  );
}

function isVersionCache(value: unknown): value is ReportVersionCache {
  const cache = value as Partial<ReportVersionCache>;
  return (
    Boolean(cache) &&
    typeof cache === "object" &&
    isVersionBodies(cache.bodies) &&
    (cache.selectedVersionId === undefined || typeof cache.selectedVersionId === "string") &&
    (cache.detail === undefined || isReportDetail(cache.detail))
  );
}

function loadVersionCache(reportId?: string): ReportVersionCache {
  if (!reportId) return { bodies: {} };
  try {
    const raw = localStorage.getItem(getVersionStorageKey(reportId));
    if (!raw) return { bodies: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (isVersionCache(parsed)) return parsed;
    if (isVersionBodies(parsed)) return { bodies: parsed };
    return { bodies: {} };
  } catch {
    return { bodies: {} };
  }
}

function saveVersionCache(reportId: string | undefined, cache: ReportVersionCache): void {
  if (!reportId) return;
  try {
    if (Object.keys(cache.bodies).length || cache.detail) {
      localStorage.setItem(getVersionStorageKey(reportId), JSON.stringify(cache));
    } else {
      localStorage.removeItem(getVersionStorageKey(reportId));
    }
  } catch {
    // Ignore quota failures; current mount still has the in-memory cache.
  }
}

function mergeReportDetails(
  remote: RiskReportDetailResponse,
  cached?: RiskReportDetailResponse,
): RiskReportDetailResponse {
  if (!cached) return remote;
  const versions = new Map(remote.versions.map((version) => [version.version_id, version]));
  for (const version of cached.versions) {
    if (!versions.has(version.version_id)) versions.set(version.version_id, version);
  }
  return {
    ...remote,
    versions: Array.from(versions.values()).sort((a, b) => a.version - b.version),
  };
}

function isNotChartType(type: string): boolean {
  return type !== "chart" && !type.startsWith("chart_") && type !== "map";
}

function hasNonChartComponents(surface?: A2uiSurface | null): boolean {
  return Boolean(surface?.components.some((component) => isNotChartType(component.type)));
}

function normalizeBlockText(text: string): string {
  return text.replace(/\s+/g, "").toLowerCase();
}

function textMatchScore(source: string, candidate: string): number {
  const a = normalizeBlockText(source);
  const b = normalizeBlockText(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length);
  }

  const grams = new Set<string>();
  for (let i = 0; i <= a.length - 4; i += 1) grams.add(a.slice(i, i + 4));
  if (!grams.size) return 0;
  let hits = 0;
  for (let i = 0; i <= b.length - 4; i += 1) {
    if (grams.has(b.slice(i, i + 4))) hits += 1;
  }
  return hits / grams.size;
}

const RiskReportBody = memo(function RiskReportBody({
  markdown,
  chartSurface,
  onA2uiAction,
  onAnnotateBlock,
  annotationStatus,
  annotationMode,
  activeAnnotationId,
}: {
  markdown: string;
  chartSurface?: A2uiSurface | null;
  onA2uiAction?: (action: A2uiAction) => void;
  onAnnotateBlock?: (block: { blockId: string; blockText: string; blockIndex: number }) => void;
  annotationStatus: Record<string, "open" | "applied">;
  annotationMode: boolean;
  activeAnnotationId: string;
}) {
  return (
    <Markdown
      a2uiSurface={chartSurface ?? undefined}
      rewriteSrc={absStatic}
      onA2uiAction={onA2uiAction}
      enableHighlight={false}
      onAnnotateBlock={onAnnotateBlock}
      annotationStatus={annotationStatus}
      annotationMode={annotationMode}
      activeAnnotationId={activeAnnotationId}
    >
      {markdown}
    </Markdown>
  );
});

export function RiskReportViewer({
  reportId,
  markdown,
  chartSurface,
  attachments,
  onA2uiAction,
  onDownload,
  onToast,
}: RiskReportViewerProps) {
  const [detail, setDetail] = useState<RiskReportDetailResponse | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [currentMarkdown, setCurrentMarkdown] = useState(markdown);
  const [currentAttachments, setCurrentAttachments] = useState<Record<string, string>>(attachments ?? {});
  const [versionBodies, setVersionBodies] = useState<ReportVersionBodies>({});
  const [annotations, setAnnotations] = useState<ReportAnnotationState[]>([]);
  const [activeAnnotationId, setActiveAnnotationId] = useState("");
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [revising, setRevising] = useState(false);
  const [annotationMode, setAnnotationMode] = useState(false);
  const [reportReady, setReportReady] = useState(false);
  const skipNextAnnotationSaveRef = useRef(true);
  const skipNextVersionSaveRef = useRef(true);
  const selectedVersionIdRef = useRef("");
  const versionBodiesRef = useRef<ReportVersionBodies>({});

  const selectedMeta = detail?.versions.find((v) => v.version_id === selectedVersionId);
  const openAnnotations = annotations.filter((a) => a.status === "open" && a.comment.trim());
  const annotationStatusKey = useMemo(
    () =>
      annotations
        .map((annotation) => `${annotation.block_id}:${annotation.status}`)
        .join("|"),
    [annotations],
  );
  const annotationStatus = useMemo(() => {
    const out: Record<string, "open" | "applied"> = {};
    for (const annotation of annotations) out[annotation.block_id] = annotation.status;
    return out;
    // Only block id/status affects report highlighting. Comment text changes must not re-render charts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotationStatusKey]);

  useEffect(() => {
    selectedVersionIdRef.current = selectedVersionId;
  }, [selectedVersionId]);

  useEffect(() => {
    versionBodiesRef.current = versionBodies;
  }, [versionBodies]);

  const loadVersions = useCallback(async () => {
    if (!reportId) return;
    setLoadingVersions(true);
    try {
      const next = await getRiskReport(reportId);
      const cached = loadVersionCache(reportId);
      const mergedDetail = mergeReportDetails(next, cached.detail);
      const mergedBodies = {
        ...cached.bodies,
        ...versionBodiesRef.current,
        [next.current.version_id]: {
          markdown: next.current.report_markdown,
          attachments: next.current.attachments ?? {},
        },
      };
      const currentSelectedVersionId = selectedVersionIdRef.current;
      const preferredVersion =
        currentSelectedVersionId && mergedDetail.versions.some((version) => version.version_id === currentSelectedVersionId)
          ? currentSelectedVersionId
          : cached.selectedVersionId && mergedDetail.versions.some((version) => version.version_id === cached.selectedVersionId)
            ? cached.selectedVersionId
            : next.current.version_id;
      const preferredBody = mergedBodies[preferredVersion] ?? mergedBodies[next.current.version_id];

      setDetail(mergedDetail);
      setSelectedVersionId(preferredBody ? preferredVersion : next.current.version_id);
      setCurrentMarkdown((preferredBody ?? mergedBodies[next.current.version_id]).markdown);
      setCurrentAttachments((preferredBody ?? mergedBodies[next.current.version_id]).attachments);
      setVersionBodies(mergedBodies);
    } catch (err) {
      onToast?.(`版本刷新失败：${String(err)}`);
    } finally {
      setLoadingVersions(false);
    }
  }, [onToast, reportId]);

  useEffect(() => {
    skipNextAnnotationSaveRef.current = true;
    skipNextVersionSaveRef.current = true;
    const cached = loadVersionCache(reportId);
    const selected = cached.selectedVersionId && cached.bodies[cached.selectedVersionId]
      ? cached.selectedVersionId
      : undefined;
    const selectedBody = selected ? cached.bodies[selected] : undefined;
    setDetail(cached.detail ?? null);
    setSelectedVersionId(selected ?? cached.detail?.current.version_id ?? "");
    setCurrentMarkdown(markdown);
    setCurrentAttachments(attachments ?? {});
    if (selectedBody) {
      setCurrentMarkdown(selectedBody.markdown);
      setCurrentAttachments(selectedBody.attachments);
    }
    setVersionBodies(cached.bodies);
    setAnnotations(loadAnnotations(reportId));
    setActiveAnnotationId("");
  }, [attachments, markdown, reportId]);

  useEffect(() => {
    if (skipNextAnnotationSaveRef.current) {
      skipNextAnnotationSaveRef.current = false;
      return;
    }
    saveAnnotations(reportId, annotations);
  }, [annotations, reportId]);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  useEffect(() => {
    if (skipNextVersionSaveRef.current) {
      skipNextVersionSaveRef.current = false;
      return;
    }
    saveVersionCache(reportId, {
      bodies: versionBodies,
      detail: detail ?? undefined,
      selectedVersionId: selectedVersionId || undefined,
    });
  }, [detail, reportId, selectedVersionId, versionBodies]);

  useEffect(() => {
    setReportReady(false);
    const timer = window.setTimeout(() => setReportReady(true), 300);
    return () => window.clearTimeout(timer);
  }, [currentMarkdown, chartSurface]);

  const handleVersionChange = useCallback(
    async (versionId: string) => {
      if (!detail || !reportId) return;
      const meta = detail.versions.find((v) => v.version_id === versionId);
      if (!meta) return;
      const cached = versionBodies[versionId];
      if (cached) {
        setSelectedVersionId(versionId);
        setCurrentMarkdown(cached.markdown);
        setCurrentAttachments(cached.attachments);
        return;
      }
      if (versionId === detail.current.version_id) {
        const body = {
          markdown: detail.current.report_markdown,
          attachments: detail.current.attachments ?? {},
        };
        setVersionBodies((prev) => ({ ...prev, [versionId]: body }));
        setSelectedVersionId(versionId);
        setCurrentMarkdown(body.markdown);
        setCurrentAttachments(body.attachments);
        return;
      }
      try {
        const next = await getRiskReport(reportId);
        const current = next.current.version_id === versionId ? next.current : null;
        setDetail(next);
        if (current) {
          setCurrentMarkdown(current.report_markdown);
          setCurrentAttachments(current.attachments ?? {});
          setVersionBodies((prev) => ({
            ...prev,
            [current.version_id]: {
              markdown: current.report_markdown,
              attachments: current.attachments ?? {},
            },
          }));
        } else {
          onToast?.("该旧版本正文未在当前会话缓存，后端当前只返回最新正文。");
        }
      } catch (err) {
        onToast?.(`版本切换失败：${String(err)}`);
      }
    },
    [detail, onToast, reportId, versionBodies],
  );

  const addAnnotation = useCallback(
    (block: { blockId: string; blockText: string; blockIndex: number }) => {
      setAnnotations((prev) => {
        if (prev.some((annotation) => annotation.block_id === block.blockId)) return prev;
        return [
          ...prev,
          {
            block_id: block.blockId,
            block_text: block.blockText,
            block_index: block.blockIndex,
            comment: "",
            status: "open",
          },
        ];
      });
      setActiveAnnotationId(block.blockId);
    },
    [],
  );

  const applyAnnotations = useCallback(async () => {
    if (!reportId || !selectedVersionId) return;
    if (!openAnnotations.length) {
      onToast?.("请先填写至少一条批注意见。");
      return;
    }
    setRevising(true);
    try {
      const revised = await reviseRiskReport(reportId, {
        base_version_id: selectedVersionId,
        annotations: openAnnotations.map((annotation) => ({
          block_id: annotation.block_id,
          block_text: annotation.block_text,
          comment: annotation.comment,
        })),
        mode: "full_markdown",
      });
      setCurrentMarkdown(revised.report_markdown);
      setCurrentAttachments(revised.attachments ?? {});
      setSelectedVersionId(revised.version_id);
      setDetail((prev) => {
        if (!prev) return prev;
        if (prev.versions.some((version) => version.version_id === revised.version_id)) {
          return {
            ...prev,
            current_version: revised.version,
          };
        }
        return {
          ...prev,
          current_version: revised.version,
          versions: [
            ...prev.versions,
            {
              version_id: revised.version_id,
              version: revised.version,
              created_at: new Date().toISOString(),
              source: "revision",
              figures: revised.figures,
              attachments: revised.attachments,
              change_summary: revised.change_summary,
            },
          ].sort((a, b) => a.version - b.version),
        };
      });
      setVersionBodies((prev) => ({
        ...prev,
        [revised.version_id]: {
          markdown: revised.report_markdown,
          attachments: revised.attachments ?? {},
        },
      }));
      setAnnotations((prev) =>
        prev
          .filter((a) => a.comment.trim())
          .map((a) => (a.status === "open" ? { ...a, status: "applied" } : a)),
      );
      await loadVersions();
      onToast?.(`已生成 ${versionLabel(revised.version, "revision")}`);
    } catch (err) {
      onToast?.(`批注修订失败：${String(err)}`);
    } finally {
      setRevising(false);
    }
  }, [loadVersions, onToast, openAnnotations, reportId, selectedVersionId]);

  const updateAnnotationComment = useCallback((blockId: string, comment: string) => {
    setAnnotations((prev) =>
      prev.map((annotation) =>
        annotation.block_id === blockId && annotation.status === "open"
          ? { ...annotation, comment }
          : annotation,
      ),
    );
  }, []);

  const removeAnnotation = useCallback((blockId: string) => {
    setAnnotations((prev) =>
      prev.filter((annotation) => !(annotation.block_id === blockId && annotation.status === "open")),
    );
    setActiveAnnotationId((prev) => (prev === blockId ? "" : prev));
  }, []);

  const focusAnnotationTarget = useCallback((annotation: ReportAnnotationState) => {
    const exact = document.getElementById(`annotation-${annotation.block_id}`);
    if (exact) {
      setActiveAnnotationId(annotation.block_id);
      exact.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    let best: HTMLElement | undefined;
    let bestScore = 0;
    const candidates = document.querySelectorAll<HTMLElement>(".risk-report-body [data-block-id][data-block-text]");
    for (const el of candidates) {
      const score = textMatchScore(annotation.block_text, el.dataset.blockText ?? "");
      if (score > bestScore) {
        best = el;
        bestScore = score;
      }
    }
    if (best && bestScore >= 0.25) {
      const nextBlockId = best.dataset.blockId || annotation.block_id;
      setActiveAnnotationId(nextBlockId);
      best.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (typeof annotation.block_index !== "number") return;
    const byIndex = document.querySelector<HTMLElement>(
      `.risk-report-body [data-block-index="${annotation.block_index}"]`,
    );
    if (!byIndex) return;
    const nextBlockId = byIndex.dataset.blockId || annotation.block_id;
    setActiveAnnotationId(nextBlockId);
    byIndex.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  if (!reportReady) {
    return (
      <div className="risk-report-rendering">
        <Loader2 size={15} className="spin" />
        <span>正在处理报告正文…</span>
      </div>
    );
  }

  return (
    <>
      {reportId && (
        <div className="risk-report-toolbar">
          {detail?.versions.length ? (
            <select
              value={selectedVersionId}
              onChange={(event) => void handleVersionChange(event.target.value)}
              disabled={loadingVersions || revising}
            >
              {detail.versions.map((version) => (
                <option key={version.version_id} value={version.version_id}>
                  {versionLabel(version.version, version.source)}
                </option>
              ))}
            </select>
          ) : (
            <span className="risk-version-fallback">版本：初始报告</span>
          )}
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void loadVersions()}
            disabled={loadingVersions || revising}
          >
            <RefreshCw size={14} /> 刷新版本
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onDownload(getBundleUrl(reportId, selectedVersionId || undefined), `${reportId}.zip`)}
          >
            <Download size={14} /> 导出压缩包
          </button>
          <button
            type="button"
            className={`btn-ghost${annotationMode ? " active" : ""}`}
            onClick={() => setAnnotationMode((v) => !v)}
            disabled={revising}
          >
            <MessageSquarePlus size={14} /> 批注模式
          </button>
        </div>
      )}

      {annotationMode && (
        <div className="risk-hint ok">批注模式已开启：点击报告正文中的标题、段落或列表项，在右侧填写多条批注意见后统一提交。</div>
      )}

      {selectedMeta?.change_summary?.length ? (
        <div className="risk-hint ok">本版变更：{selectedMeta.change_summary.join("；")}</div>
      ) : null}

      <div className={`risk-report-review${annotationMode || annotations.length ? " with-comments" : ""}`}>
          <div className="risk-report-body">
            {hasNonChartComponents(chartSurface) && (
              <div className="risk-report-a2ui">
                <ErrorBoundary>
                  <A2uiRenderer
                    surface={chartSurface!}
                    filter={isNotChartType}
                    onAction={onA2uiAction ?? (() => {})}
                  />
                </ErrorBoundary>
              </div>
            )}
            <RiskReportBody
              markdown={currentMarkdown}
              chartSurface={chartSurface}
              onA2uiAction={onA2uiAction}
              onAnnotateBlock={reportId ? addAnnotation : undefined}
              annotationStatus={annotationStatus}
              annotationMode={annotationMode}
              activeAnnotationId={activeAnnotationId}
            />
          </div>
          {(annotationMode || annotations.length > 0) && (
            <aside className="risk-comment-rail">
              <div className="risk-comment-rail-head">
                <span>批注</span>
                <span>{revising ? "正在生成新版…" : `${openAnnotations.length} 条待提交`}</span>
              </div>
              {annotations.length === 0 ? (
                <div className="risk-comment-empty">点击正文添加批注。</div>
              ) : (
                annotations.map((annotation, index) => (
                  <div
                    key={annotation.block_id}
                    className={`risk-comment-card ${annotation.status}${annotation.block_id === activeAnnotationId ? " active" : ""}`}
                    onClick={() => focusAnnotationTarget(annotation)}
                  >
                    <div className="risk-comment-meta">
                      <span>批注 {index + 1}</span>
                      <span>{annotation.status === "open" ? "待提交" : "已应用"}</span>
                    </div>
                    <div className="risk-comment-target">{annotation.block_text}</div>
                    {annotation.status === "open" ? (
                      <>
                        <textarea
                          value={annotation.comment}
                          onChange={(event) => updateAnnotationComment(annotation.block_id, event.target.value)}
                          placeholder="输入批注意见"
                          disabled={revising}
                        />
                        <button
                          type="button"
                          className="icon-btn sm"
                          title="删除批注"
                          disabled={revising}
                          onClick={(event) => {
                            event.stopPropagation();
                            removeAnnotation(annotation.block_id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    ) : (
                      <p>{annotation.comment}</p>
                    )}
                  </div>
                ))
              )}
              {annotations.some((annotation) => annotation.status === "open") && (
                <button
                  type="button"
                  className="btn-accent"
                  onClick={() => void applyAnnotations()}
                  disabled={revising || !selectedVersionId}
                >
                  {revising ? <Loader2 size={14} className="spin" /> : <Wand2 size={14} />}
                  {revising ? "正在生成新版…" : "应用全部批注生成新版"}
                </button>
              )}
            </aside>
          )}
        </div>

      {(reportId || Object.entries(currentAttachments).length > 0) && (
        <div className="risk-actions">
          {reportId && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onDownload(getBundleUrl(reportId, selectedVersionId || undefined), `${reportId}.zip`)}
            >
              <Download size={14} /> 导出压缩包
            </button>
          )}
          {Object.entries(currentAttachments).map(([name, url]) => (
            <button
              key={name}
              type="button"
              className="btn-ghost"
              onClick={() => onDownload(absStatic(url), name)}
            >
              <Download size={14} /> 导出{name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
