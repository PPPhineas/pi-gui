import type { A2uiComponent, A2uiAction } from "../types";

interface RecommendationActionsProps {
  urgent: string[];
  near_term: string[];
  routine: string[];
}

const SECTIONS: { key: keyof RecommendationActionsProps; label: string; cls: string }[] = [
  { key: "urgent", label: "紧急措施", cls: "urgent" },
  { key: "near_term", label: "近期措施", cls: "near-term" },
  { key: "routine", label: "常规措施", cls: "routine" },
];

export function RecommendationActions({
  component,
  onAction,
}: {
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
}) {
  const props = (component.props ?? {}) as Partial<RecommendationActionsProps>;

  return (
    <div className="a2ui-card recommendations">
      <div className="a2ui-card-head">
        <span className="a2ui-card-label">分级建议措施</span>
      </div>
      {SECTIONS.map(({ key, label, cls }) => {
        const items = props[key];
        if (!items?.length) return null;
        return (
          <div key={key} className={`a2ui-rec-section ${cls}`}>
            <div className="a2ui-rec-label">{label}</div>
            <div className="a2ui-rec-items">
              {items.map((text, i) => (
                <button
                  key={i}
                  className="a2ui-rec-btn"
                  onClick={() =>
                    onAction({
                      surfaceId: "",
                      action: "mark_done",
                      componentId: component.id,
                      payload: { section: key, index: i, text },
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
