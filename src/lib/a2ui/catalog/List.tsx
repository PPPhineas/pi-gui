import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { A2uiComponent, A2uiAction } from "../types";

interface ListColumn {
  key: string;
  label: string;
}

interface ListRow {
  [key: string]: string;
}

interface ListGroup {
  label: string;
  key?: string;
  items: string[];
}

interface ListProps {
  columns?: ListColumn[];
  rows?: ListRow[];
  groups?: ListGroup[];
  maxDisplay?: number;
}

export function List({
  component,
  onAction,
}: {
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
}) {
  const props = (component.props ?? {}) as Partial<ListProps>;

  // ── groups 模式（如 recommendation_actions） ──
  if (props.groups?.length) {
    return (
      <div className="a2ui-card generic-list groups">
        <div className="a2ui-card-head">
          <span className="a2ui-card-label">分级建议措施</span>
        </div>
        {props.groups.map((g) => {
          if (!g.items?.length) return null;
          return (
            <div key={g.key ?? g.label} className="a2ui-list-section">
              <div className="a2ui-list-section-label">{g.label}</div>
              <div className="a2ui-list-section-items">
                {g.items.map((text, i) => (
                  <button
                    key={i}
                    className="a2ui-list-item-btn"
                    onClick={() =>
                      onAction({
                        surfaceId: "",
                        action: "mark_done",
                        componentId: component.id,
                        payload: { section: g.key ?? g.label, index: i, text },
                      })
                    }
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // ── columns + rows 模式（如 key_points_list） ──
  const columns = props.columns ?? [];
  const rows = props.rows ?? [];
  if (!rows.length) return null;

  const limit = props.maxDisplay ?? 10;
  const [expanded, setExpanded] = useState(rows.length <= limit);
  const visible = expanded ? rows : rows.slice(0, limit);

  const handleRowClick = (row: ListRow, idx: number) => {
    onAction({
      surfaceId: "",
      action: "click_detail",
      componentId: component.id,
      payload: { ...row, index: idx },
    });
  };

  return (
    <div className="a2ui-card generic-list table">
      <div className="a2ui-card-head">
        <span className="a2ui-card-label">列表（{rows.length}）</span>
      </div>
      <div className="a2ui-list-rows">
        {visible.map((row, i) => (
          <button
            key={i}
            className="a2ui-list-row"
            onClick={() => handleRowClick(row, i)}
          >
            {columns.map((col) => (
              <span key={col.key} className={`a2ui-list-cell cell-${col.key}`}>
                {row[col.key] ?? "—"}
              </span>
            ))}
          </button>
        ))}
      </div>
      {rows.length > limit && (
        <button
          className="a2ui-expand-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronRight
            size={14}
            className="chev"
            style={{ transform: expanded ? "rotate(90deg)" : undefined }}
          />
          {expanded ? "收起" : `展开全部 ${rows.length} 条`}
        </button>
      )}
    </div>
  );
}
