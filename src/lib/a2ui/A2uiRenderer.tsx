import { createContext, useContext } from "react";
import { getCatalogComponent } from "./catalog/index";
import type { A2uiSurface, A2uiAction, A2uiComponent } from "./types";

export type { A2uiSurface, A2uiComponent, A2uiAction, A2uiPatch } from "./types";

const DataModelCtx = createContext<Record<string, unknown>>({});

interface A2uiRendererProps {
  surface: A2uiSurface;
  onAction: (action: A2uiAction) => void;
  filter?: (type: string) => boolean;
}

function useDataModel(): Record<string, unknown> {
  return useContext(DataModelCtx);
}

function hasRenderablePayload(component: A2uiComponent): boolean {
  const props = component.props ?? {};
  if (component.type === "card" || component.type === "risk_card" || component.type === "hazard_card") {
    return Array.isArray(props.fields) && props.fields.length > 0;
  }
  if (component.type === "list" || component.type === "key_points_list" || component.type === "recommendation_actions") {
    const groups = Array.isArray(props.groups) ? props.groups : [];
    const rows = Array.isArray(props.rows) ? props.rows : [];
    return rows.length > 0 || groups.some((group) => {
      const items = (group as { items?: unknown }).items;
      return Array.isArray(items) && items.length > 0;
    });
  }
  if (component.type === "text") {
    return typeof props.content === "string" && props.content.trim().length > 0;
  }
  if (component.type === "image") {
    return typeof props.src === "string" && props.src.trim().length > 0;
  }
  return true;
}

function RenderComponent({
  component,
  index,
  onAction,
}: {
  component: A2uiComponent;
  index: Map<string, A2uiComponent>;
  onAction: (action: A2uiAction) => void;
}) {
  if (!hasRenderablePayload(component)) return null;
  const C = getCatalogComponent(component.type);
  const children = (component.children ?? [])
    .map((id) => index.get(id))
    .filter((c): c is A2uiComponent => c != null);

  return (
    <div className="a2ui-component" data-a2ui-id={component.id} data-a2ui-type={component.type}>
      <C component={component} onAction={onAction} />
      {children.length > 0 && (
        <div className="a2ui-children">
          {children.map((child) => (
            <RenderComponent
              key={child.id}
              component={child}
              index={index}
              onAction={onAction}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function A2uiRenderer({ surface, onAction, filter }: A2uiRendererProps) {
  const index = new Map(surface.components.map((c) => [c.id, c]));
  const candidates = surface.components.filter(
    (c) =>
      !surface.components.some((other) => other.children?.includes(c.id)),
  );
  const roots = filter ? candidates.filter((c) => filter(c.type)) : candidates;

  return (
    <DataModelCtx.Provider value={surface.dataModel ?? {}}>
      <div className="a2ui-surface" data-surface-id={surface.surfaceId}>
        {roots.map((root) => (
          <RenderComponent
            key={root.id}
            component={root}
            index={index}
            onAction={(act) =>
              onAction({ ...act, surfaceId: surface.surfaceId })
            }
          />
        ))}
      </div>
    </DataModelCtx.Provider>
  );
}

export { useDataModel, getCatalogComponent };
