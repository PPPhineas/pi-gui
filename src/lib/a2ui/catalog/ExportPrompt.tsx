import { Download } from "lucide-react";
import type { A2uiAction, A2uiComponent } from "../types";

export function ExportPrompt({
  component,
  onAction,
}: {
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
}) {
  const title = String(component.props?.title ?? "报告预览已生成");
  const message = String(component.props?.message ?? "是否需要导出完整压缩包？");
  const reportId = typeof component.props?.reportId === "string" ? component.props.reportId : "";

  return (
    <div className="a2ui-card export-prompt">
      <div className="a2ui-card-head">
        <span className="a2ui-card-label">{title}</span>
      </div>
      <p className="a2ui-card-body">{message}</p>
      <div className="a2ui-export-actions">
        <button
          className="btn-accent"
          type="button"
          disabled={!reportId}
          onClick={() =>
            onAction({
              surfaceId: "",
              action: "export_report",
              componentId: component.id,
              payload: { reportId },
            })
          }
        >
          <Download size={14} /> 导出压缩包
        </button>
      </div>
    </div>
  );
}
