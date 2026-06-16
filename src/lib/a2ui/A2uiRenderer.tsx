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

function RenderComponent({
  component,
  index,
  onAction,
}: {
  component: A2uiComponent;
  index: Map<string, A2uiComponent>;
  onAction: (action: A2uiAction) => void;
}) {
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
