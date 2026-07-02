import type { A2uiComponent } from "../types";
import { absStatic } from "../../risk-api";

interface ImageProps {
  src: string;
  alt?: string;
  width?: number;
}

export function Image({ component }: { component: A2uiComponent }) {
  const { src, alt, width } = (component.props ?? {}) as Partial<ImageProps>;
  if (!src) return null;

  return (
    <div className="a2ui-image-wrapper">
      <img
        src={absStatic(src)}
        alt={alt ?? ""}
        width={width}
        className="a2ui-image"
        loading="lazy"
      />
    </div>
  );
}
