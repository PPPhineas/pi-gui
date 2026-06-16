import type { A2uiComponent } from "../types";

const LEVEL_COLORS: Record<string, string> = {
  "极高": "var(--danger)",
  "高": "#e46b13",
  "中": "#c99400",
  "低": "var(--ok)",
};

interface RiskCardProps {
  level: string;
  basis: string;
}

export function RiskCard({ component }: { component: A2uiComponent }) {
  const { level, basis } = (component.props ?? {}) as Partial<RiskCardProps>;
  const color = LEVEL_COLORS[level ?? ""] ?? "var(--text-dim)";

  return (
    <div className="a2ui-card risk-card">
      <div className="a2ui-card-head">
        <span className="a2ui-card-label">整体风险等级</span>
        <span className="a2ui-risk-level" style={{ color }}>
          {level ?? "—"}
        </span>
      </div>
      <p className="a2ui-card-body">{basis ?? ""}</p>
    </div>
  );
}
