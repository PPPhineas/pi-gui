import { useState, useCallback, useRef } from "react";
import { Upload, Check, Loader2, AlertCircle } from "lucide-react";
import type { A2uiComponent, A2uiAction } from "../types";
import { parseGeoFile, type ParsedPolygon } from "../../geo-import";

interface FileUploadProps {
  label?: string;
  submitted?: boolean;
}

export function FileUpload({
  component,
  onAction,
}: {
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
}) {
  const { label, submitted: initialSubmitted } = (component.props ?? {}) as Partial<FileUploadProps>;
  const [parsed, setParsed] = useState<ParsedPolygon | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(Boolean(initialSubmitted));
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setErr("");
      setLoading(true);
      try {
        const result = await parseGeoFile(file);
        setParsed(result);
        onAction({
          surfaceId: "",
          action: "geometry_ready",
          componentId: component.id,
          payload: {
            coordinates: result.coordinates,
            vertexCount: result.vertexCount,
            name: result.name ?? undefined,
          },
        });
      } catch (e) {
        setParsed(null);
        setErr(`解析失败：${String(e)}`);
      } finally {
        setLoading(false);
      }
    },
    [onAction, component.id],
  );

  const handleGenerate = useCallback(() => {
    if (!parsed || submitted) return;
    setSubmitted(true);
    onAction({
      surfaceId: "",
      action: "generate_report",
      componentId: component.id,
      payload: {
        coordinates: parsed.coordinates,
        vertexCount: parsed.vertexCount,
        name: parsed.name ?? undefined,
        submitted: true,
      },
    });
  }, [parsed, submitted, onAction, component.id]);

  return (
    <div className="a2ui-file-upload">
      {submitted ? (
        <div className="a2ui-file-done submitted">
          <Check size={15} className="tool-icon ok" />
          <span>
            已提交生成报告
            {parsed ? (parsed.name ? ` · ${parsed.name}` : ` · ${parsed.vertexCount} 个顶点`) : ""}
          </span>
        </div>
      ) : !parsed && (
        <label className="a2ui-file-zone">
          <input
            ref={inputRef}
            type="file"
            accept=".geojson,.json,.kml,.shp,.zip"
            onChange={(e) => handleFile(e.target.files?.[0])}
            hidden
          />
          {loading ? (
            <Loader2 size={20} className="spin" />
          ) : (
            <Upload size={20} />
          )}
          <span>{label ?? "上传灾圈选区文件"}</span>
          <span className="a2ui-file-hint">GeoJSON / KML / Shapefile(.zip)</span>
        </label>
      )}
      {parsed && !submitted && (
        <div className="a2ui-file-done">
          <Check size={15} className="tool-icon ok" />
          <span>
            已解析 {parsed.vertexCount} 个顶点
            {parsed.name ? ` · ${parsed.name}` : ""}
          </span>
          <button className="btn-ghost sm" onClick={handleGenerate}>
            生成报告
          </button>
          <button
            className="btn-ghost sm"
            onClick={() => {
              setParsed(null);
              setErr("");
            }}
          >
            重新选择
          </button>
        </div>
      )}
      {err && (
        <div className="a2ui-file-err">
          <AlertCircle size={14} />
          <span>{err}</span>
        </div>
      )}
      {!submitted && parsed?.warnings?.map((w, i) => (
        <div key={i} className="risk-hint warn" style={{ margin: "4px 0 0" }}>
          {w}
        </div>
      ))}
    </div>
  );
}
