import type { A2uiComponent } from "../types";

interface CardField {
  label: string;
  value: string;
}

interface CardProps {
  title?: string;
  fields: CardField[];
}

export function Card({ component }: { component: A2uiComponent }) {
  const { title, fields } = (component.props ?? {}) as Partial<CardProps>;
  if (!fields?.length) return null;

  return (
    <div className="a2ui-card generic-card">
      {title && (
        <div className="a2ui-card-head">
          <span className="a2ui-card-label">{title}</span>
        </div>
      )}
      <div className="a2ui-card-fields">
        {fields.map((f, i) => (
          <div key={i} className="a2ui-field-row">
            <span className="a2ui-field-label">{f.label}</span>
            <span className="a2ui-field-value">{f.value || "—"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
