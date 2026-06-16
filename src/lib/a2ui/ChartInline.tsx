import { A2uiRenderer } from "./A2uiRenderer";
import type { A2uiSurface, A2uiComponent, A2uiAction } from "./types";

export function isChartComponent(component: A2uiComponent): boolean {
  return component.type === "chart" || component.type.startsWith("chart_");
}

function normalizeChartKey(value: string): string {
  return decodeURIComponent(value)
    .toLowerCase()
    .replace(/\.[a-z0-9]+(?:[?#].*)?$/i, "")
    .replace(/[^a-z0-9]+/g, "");
}

function containsChartKey(haystack: string, needle: string): boolean {
  const h = normalizeChartKey(haystack);
  const n = normalizeChartKey(needle);
  return !!h && !!n && (h.includes(n) || n.includes(h));
}

function matchChart(src: string, alt: string, surface: A2uiSurface): A2uiComponent | null {
  const a2uiMatch = src.match(/^a2ui:(.+)/);
  if (a2uiMatch) {
    return surface.components.find((c) => c.id === a2uiMatch[1] && isChartComponent(c)) ?? null;
  }
  for (const c of surface.components) {
    if (!isChartComponent(c)) continue;
    if (containsChartKey(src, c.id) || containsChartKey(alt, c.id)) return c;
  }
  return null;
}

interface ChartImgProps {
  src: string;
  alt: string;
  a2uiSurface?: A2uiSurface;
  rewriteSrc?: (src: string) => string;
  onAction?: (action: A2uiAction) => void;
}

function resolveSrc(src: string, rewriteSrc?: (src: string) => string): string {
  return typeof src === "string" && rewriteSrc ? rewriteSrc(src) : src;
}

function Img({ src, alt }: { src: string; alt: string }) {
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
    />
  );
}

export function renderChartImg({
  src,
  alt,
  a2uiSurface,
  rewriteSrc,
  onAction,
}: ChartImgProps) {
  if (!a2uiSurface) {
    if (src.startsWith("a2ui:")) return null;
    return <Img src={resolveSrc(src, rewriteSrc)} alt={alt} />;
  }

  const chartComponent = typeof src === "string" ? matchChart(src, alt, a2uiSurface) : null;

  if (!chartComponent) {
    if (src.startsWith("a2ui:")) return null;
    return <Img src={resolveSrc(src, rewriteSrc)} alt={alt} />;
  }

  return (
    <div className="a2ui-inline-chart">
      <div className="a2ui-chart-overlay" data-a2ui-id={chartComponent.id}>
        <A2uiRenderer
          surface={{ ...a2uiSurface, components: [chartComponent] }}
          onAction={onAction ?? (() => { /* 无交互 */ })}
        />
      </div>
    </div>
  );
}

export function hasAnyChart(surface: A2uiSurface): boolean {
  return surface.components.some(isChartComponent);
}

export type { A2uiComponent };
