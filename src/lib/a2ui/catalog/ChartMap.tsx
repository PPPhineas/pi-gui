import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { ScatterChart, LinesChart } from "echarts/charts";
import {
  TitleComponent,
  TooltipComponent,
  ToolboxComponent,
  GridComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { A2uiComponent } from "../types";

echarts.use([
  ScatterChart,
  LinesChart,
  TitleComponent,
  TooltipComponent,
  ToolboxComponent,
  GridComponent,
  CanvasRenderer,
]);

interface MapPoint {
  code: string;
  lon: number;
  lat: number;
  name: string;
  warning: string;
}

interface ChartMapProps {
  center: [number, number];
  zoneBoundary?: [number, number][];
  points?: MapPoint[];
  clusterHulls?: [number, number][][];
  hotspotGrid?: { lon: number[]; lat: number[]; z: number[] };
}

const WARNING_COLORS: Record<string, string> = {
  "红色": "#c42b1c",
  "橙色": "#e46b13",
  "黄色": "#c99400",
  "蓝色": "#0f6cbd",
};

function warningColor(level: string): string {
  for (const [k, v] of Object.entries(WARNING_COLORS)) {
    if (level.includes(k)) return v;
  }
  return "#8a8f98";
}

export function ChartMap({ component }: { component: A2uiComponent }) {
  const { center, zoneBoundary, points, clusterHulls, hotspotGrid } =
    (component.props ?? {}) as Partial<ChartMapProps>;
  const ref = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current || !center) return;
    try {
      if (!instanceRef.current) {
        instanceRef.current = echarts.init(ref.current, undefined, { renderer: "canvas" });
      }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series: any[] = [];

    // 灾圈边界
    if (zoneBoundary?.length) {
      series.push({
        type: "lines",
        coordinateSystem: "cartesian2d",
        polyline: false,
        data: [{ coords: zoneBoundary }],
        lineStyle: { color: "#c42b1c", width: 2, type: "dashed" },
        silent: true,
      } as never);
    }

    // 点位（按预警等级分 trace）
    const pts = points ?? [];
    const byWarning: Record<string, MapPoint[]> = {};
    for (const p of pts) {
      const k = p.warning || "未定级";
      (byWarning[k] ??= []).push(p);
    }
    for (const [level, list] of Object.entries(byWarning)) {
      series.push({
        type: "scatter",
        symbolSize: 7,
        itemStyle: { color: warningColor(level) },
        name: level,
        data: list.map((p) => ({
          name: p.code,
          value: [p.lon, p.lat, p.name],
        })),
      } as never);
    }

    // 连片带凸包
    for (const hull of clusterHulls ?? []) {
      if (hull.length < 3) continue;
      const closed = [...hull, hull[0]];
      series.push({
        type: "lines",
        coordinateSystem: "cartesian2d",
        polyline: false,
        data: [{ coords: closed }],
        lineStyle: { color: "#0f6cbd", width: 1.5, opacity: 0.6 },
        silent: true,
      } as never);
    }

    // 核密度热点 grid
    if (hotspotGrid?.lon?.length && hotspotGrid.lat?.length && hotspotGrid.z?.length) {
      const { lon, lat, z } = hotspotGrid;
      const zMax = Math.max(...z, 0.01);
      series.push({
        type: "scatter",
        symbolSize: (_val: number[]) => 3,
        data: lon
          .map((_, i) => [lon[i], lat[i], Math.min((z[i] ?? 0) / zMax, 1)])
          .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
        itemStyle: { color: "rgba(15,108,189,0.4)" },
        silent: true,
        name: "核密度",
      } as never);
    }

    const boundaryLons = zoneBoundary?.map(([lon]) => lon) ?? [];
    const boundaryLats = zoneBoundary?.map(([, lat]) => lat) ?? [];
    const allLons = [...pts.map((p) => p.lon), ...boundaryLons];
    const allLats = [...pts.map((p) => p.lat), ...boundaryLats];
    const lonMin = Math.min(...allLons, center[0] - 0.3);
    const lonMax = Math.max(...allLons, center[0] + 0.3);
    const latMin = Math.min(...allLats, center[1] - 0.3);
    const latMax = Math.max(...allLats, center[1] + 0.3);

    instanceRef.current.setOption(
      {
        title: {
          text: `空间分布 (${pts.length} 点)`,
          left: "center",
          textStyle: { fontSize: 13, color: "#5c6068" },
        },
        tooltip: {
          trigger: "item",
          formatter: (params: { name?: string; value?: unknown }) => {
            const v = params.value as [number, number, string] | undefined;
            return v ? `${v[2]}<br/>${v[0].toFixed(5)}°E, ${v[1].toFixed(5)}°N` : "";
          },
        },
        toolbox: { feature: { zoom: {}, restore: {} }, right: 8, top: 8 },
        grid: { top: 48, right: 12, bottom: 12, left: 48, containLabel: false },
        xAxis: { type: "value", min: lonMin, max: lonMax, axisLabel: { fontSize: 10, color: "#8a8f98" } },
        yAxis: { type: "value", min: latMin, max: latMax, axisLabel: { fontSize: 10, color: "#8a8f98" } },
        dataZoom: [
          { type: "inside" },
          { type: "inside", yAxisIndex: 0 },
        ],
        series: series as echarts.EChartsCoreOption["series"],
      },
      { notMerge: true },
    );

    const onResize = () => instanceRef.current?.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
    };
    } catch {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    }
  }, [center, zoneBoundary, points, clusterHulls, hotspotGrid]);

  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, []);

  return <div ref={ref} className="a2ui-chart chart-map" />;
}
