import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { TitleComponent, TooltipComponent, GridComponent, LegendComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { A2uiComponent } from "../types";

echarts.use([BarChart, TitleComponent, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

interface BarSeries {
  name: string;
  data: (number | string)[];
}

interface ChartBarProps {
  title: string;
  categories: string[];
  series: BarSeries[];
}

export function ChartBar({ component }: { component: A2uiComponent }) {
  const { title, categories, series } = (component.props ?? {}) as Partial<ChartBarProps>;
  const ref = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current || !categories?.length) return;
    try {
      if (!instanceRef.current) {
        instanceRef.current = echarts.init(ref.current, undefined, { renderer: "canvas" });
      }
      instanceRef.current.setOption(
        {
        title: {
          text: title ?? "",
          left: "center",
          textStyle: { fontSize: 13, color: "#5c6068" },
        },
        tooltip: { trigger: "axis" },
        legend: {
          bottom: 0,
          textStyle: { fontSize: 11, color: "#5c6068" },
        },
        grid: { left: 10, right: 10, top: 40, bottom: 32, containLabel: true },
        xAxis: {
          type: "category",
          data: categories,
          axisLabel: { fontSize: 11, color: "#5c6068", rotate: categories.length > 4 ? 30 : 0 },
        },
        yAxis: {
          type: "value",
          axisLabel: { fontSize: 11, color: "#8a8f98" },
        },
        series: (series ?? []).map((s) => ({
          name: s.name,
          type: "bar",
          data: s.data,
          barMaxWidth: 40,
        })),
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
  }, [title, categories, series]);

  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, []);

  return <div ref={ref} className="a2ui-chart chart-bar" />;
}
