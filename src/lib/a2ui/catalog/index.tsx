import React from "react";
import type { A2uiComponent, A2uiAction } from "../types";
import { Card } from "./Card";
import { List } from "./List";
import { Text } from "./Text";
import { Image } from "./Image";
import { FileUpload } from "./FileUpload";
import { ExportPrompt } from "./ExportPrompt";

type CatalogComponent = React.FC<{
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
}>;

const catalog = new Map<string, CatalogComponent>();

function register(type: string, c: CatalogComponent) {
  catalog.set(type, c);
}

register("card", Card);
register("list", List);
register("text", Text);
register("image", Image);

/* 保留旧业务类型向后兼容（过渡期后移除） */
register("risk_card", Card);
register("hazard_card", Card);
register("key_points_list", List);
register("recommendation_actions", List);

/* 文件上传 / 导出提示（非风险报告场景，直接注册，无需懒加载） */
register("file_upload", FileUpload);
register("export_prompt", ExportPrompt);

// ── 懒加载组件（ECharts 图表和地图体积较大） ──

const lazyModules: Record<string, () => Promise<{ default: CatalogComponent }>> = {
  chart: () => import("./Chart").then((m) => ({ default: m.Chart as CatalogComponent })),
  map: () => import("./ChartMap").then((m) => ({ default: m.ChartMap as CatalogComponent })),
  /* 旧名兼容 */
  chart_pie: () => import("./Chart").then((m) => ({ default: m.Chart as CatalogComponent })),
  chart_bar: () => import("./Chart").then((m) => ({ default: m.Chart as CatalogComponent })),
  chart_map: () => import("./ChartMap").then((m) => ({ default: m.ChartMap as CatalogComponent })),
};

function LazyChart({
  component,
  onAction,
  loader,
}: {
  component: A2uiComponent;
  onAction: (action: A2uiAction) => void;
  loader: () => Promise<{ default: CatalogComponent }>;
}) {
  const [Comp, setComp] = React.useState<CatalogComponent | null>(null);
  const [loadErr, setLoadErr] = React.useState(false);

  React.useEffect(() => {
    loader()
      .then((m) => setComp(() => m.default))
      .catch((err: unknown) => {
        console.warn(`[a2ui] 懒加载组件 "${component.type}" 失败:`, err);
        setLoadErr(true);
      });
  }, [component.type, loader]);

  if (loadErr) {
    return (
      <div className="a2ui-unknown">
        <span className="a2ui-unknown-label">图表加载失败：{component.type}</span>
      </div>
    );
  }
  if (!Comp) return <div className="a2ui-chart" style={{ height: 200 }} />;
  return <Comp component={component} onAction={onAction} />;
}

function Fallback({ component }: { component: A2uiComponent }) {
  console.warn(`[a2ui] 未知组件类型 "${component.type}"，已降级为占位`);
  return (
    <div className="a2ui-unknown">
      <span className="a2ui-unknown-label">未支持的组件：{component.type}</span>
    </div>
  );
}

export function getCatalogComponent(type: string): CatalogComponent {
  if (catalog.has(type)) return catalog.get(type)!;

  const loader = lazyModules[type];
  if (loader) {
    return function LazyWrapper(props: { component: A2uiComponent; onAction: (action: A2uiAction) => void }) {
      return <LazyChart {...props} loader={loader} />;
    };
  }

  return Fallback;
}

export function isKnownType(type: string): boolean {
  return catalog.has(type) || type in lazyModules;
}
