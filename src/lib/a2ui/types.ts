export interface A2uiComponent {
  id: string;
  type: string;
  children?: string[];
  props?: Record<string, unknown>;
}

export interface A2uiSurface {
  surfaceId: string;
  components: A2uiComponent[];
  dataModel?: Record<string, unknown>;
}

export interface A2uiPatchOp {
  op: "replace" | "add" | "remove";
  path: string;
  value?: A2uiComponent;
}

export interface A2uiPatch {
  surfaceId: string;
  operations: A2uiPatchOp[];
}

export interface A2uiAction {
  surfaceId: string;
  action: string;
  componentId: string;
  payload?: unknown;
}
