import type { A2uiComponent } from "../types";

interface HazardCardProps {
  hazard_type: string;
  cause: string;
  source_note: string;
}

export function HazardCard({ component }: { component: A2uiComponent }) {
  const { hazard_type, cause, source_note } =
    (component.props ?? {}) as Partial<HazardCardProps>;

  return (
    <div className="a2ui-card hazard-card">
      <div className="a2ui-card-head">
        <span className="a2ui-card-label">主要灾害类型</span>
        <span className="a2ui-hazard-type">{hazard_type ?? "—"}</span>
      </div>
      <p className="a2ui-card-body">{cause ?? ""}</p>
      {source_note && (
        <p className="a2ui-card-note">{source_note}</p>
      )}
    </div>
  );
}
