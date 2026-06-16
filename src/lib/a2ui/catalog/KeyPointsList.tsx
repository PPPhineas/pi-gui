import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { A2uiComponent, A2uiAction } from "../types";

interface KeyPoint {
  code: string;
  reason: string;
  suggestion: string;
}

interface KeyPointsListProps {
  points: KeyPoint[];
  max_display?: number;
}

export function KeyPointsList({
  component,
  onAction,
}: {
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
}) {
  const { points, max_display } = (component.props ?? {}) as Partial<KeyPointsListProps>;
  const list = points ?? [];
  const limit = max_display ?? 10;
  const [expanded, setExpanded] = useState(list.length <= limit);

  const handleClick = (point: KeyPoint, idx: number) => {
    onAction({
      surfaceId: "",
      action: "click_detail",
      componentId: component.id,
      payload: { monitor_point_code: point.code, index: idx },
    });
  };

  const visible = expanded ? list : list.slice(0, limit);

  return (
    <div className="a2ui-card key-points-list">
      <div className="a2ui-card-head">
        <span className="a2ui-card-label">
          重点监测点（{list.length}）
        </span>
      </div>
      <div className="a2ui-points">
        {visible.map((p, i) => (
          <button
            key={p.code}
            className="a2ui-point-row"
            onClick={() => handleClick(p, i)}
          >
            <span className="a2ui-point-code">{p.code}</span>
            <span className="a2ui-point-reason">{p.reason}</span>
          </button>
        ))}
      </div>
      {list.length > limit && (
        <button
          className="a2ui-expand-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronRight
            size={14}
            className="chev"
            style={{ transform: expanded ? "rotate(90deg)" : undefined }}
          />
          {expanded ? "收起" : `展开全部 ${list.length} 条`}
        </button>
      )}
    </div>
  );
}
