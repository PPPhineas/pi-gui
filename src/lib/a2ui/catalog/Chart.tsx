import { useEffect, useRef } from "react";
import type { A2uiComponent } from "../types";

/* ECharts 按需渲染：props.chartType 决定注册哪些模块 */
import * as echarts from "echarts/core";
import { PieChart } from "echarts/charts";
import { BarChart } from "echarts/charts";
import { TitleComponent, TooltipComponent, LegendComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  PieChart, BarChart,
  TitleComponent, TooltipComponent, LegendComponent, GridComponent,
  CanvasRenderer,
]);

interface ChartProps {
  chartType: string;
  title?: string;
  data?: { name: string; value: number }[];
  categories?: string[];
  series?: { name: string; data: (number | string)[] }[];
  [key: string]: unknown;
}

function renderPie(instance: echarts.ECharts, props: ChartProps) {
  const { title, data } = props;
  if (!data?.length) return;
  instance.setOption(
    {
      title: {
        text: title ?? "",
        left: "center",
        top: 8,
        textStyle: { fontSize: 13, color: "#5c6068", lineHeight: 18 },
      },
      tooltip: { trigger: "item" },
      legend: {
        bottom: 8,
        textStyle: { fontSize: 11, color: "#5c6068" },
      },
      series: [
        {
          type: "pie",
          radius: ["30%", "54%"],
          center: ["50%", "56%"],
          label: { show: false },
          emphasis: {
            label: { show: true, fontSize: 14, fontWeight: "bold" },
          },
          data: data.map((d) => ({ name: d.name, value: d.value })),
        },
      ],
    },
    { notMerge: true },
  );
}

function renderBar(instance: echarts.ECharts, props: ChartProps) {
  const { title, categories, series } = props;
  if (!categories?.length || !series?.length) return;
  instance.setOption(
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
      series: series.map((s) => ({
        name: s.name,
        type: "bar",
        data: s.data,
        barMaxWidth: 40,
      })),
    },
    { notMerge: true },
  );
}

const RENDERERS: Record<string, (inst: echarts.ECharts, props: ChartProps) => void> = {
  pie: renderPie,
  bar: renderBar,
};

export function Chart({ component }: { component: A2uiComponent }) {
  const props = (component.props ?? {}) as Partial<ChartProps>;
  const chartType = props.chartType ?? "";
  const ref = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current || !chartType) return;
    const render = RENDERERS[chartType];
    if (!render) return;
    try {
      if (!instanceRef.current) {
        instanceRef.current = echarts.init(ref.current, undefined, { renderer: "canvas" });
      }
      render(instanceRef.current, props as ChartProps);
      const onResize = () => instanceRef.current?.resize();
      window.addEventListener("resize", onResize);
      return () => {
        window.removeEventListener("resize", onResize);
      };
    } catch {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    }
    // 依赖 chartType + 序列化后的数据字段
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartType, props.title, props.data, props.categories, props.series]);

  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, []);

  return <div ref={ref} className={`a2ui-chart chart-${chartType}`} />;
}
