import type { A2uiSurface, A2uiPatch } from "./types";

export function applyPatch(
  surface: A2uiSurface,
  patch: A2uiPatch,
): A2uiSurface {
  if (patch.surfaceId !== surface.surfaceId) return surface;

  const map = new Map(surface.components.map((c) => [c.id, c]));

  for (const op of patch.operations) {
    switch (op.op) {
      case "add":
      case "replace":
        if (op.value) map.set(op.value.id, op.value);
        break;
      case "remove":
        map.delete(op.path);
        break;
    }
  }

  return { ...surface, components: [...map.values()] };
}
