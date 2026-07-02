import { useEffect, useRef } from "react";
import type { A2uiComponent } from "../types";

/* ECharts 按需渲染：props.chartType 决定注册哪些模块 */
import * as echarts from "echarts/core";
import { PieChart, BarChart, LineChart } from "echarts/charts";
import { TitleComponent, TooltipComponent, LegendComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  PieChart, BarChart, LineChart,
  TitleComponent, TooltipComponent, LegendComponent, GridComponent,
  CanvasRenderer,
]);

type ChartSeries = {
  name: string;
  data: (number | string | null)[];
  displayName?: string;
  monitorPointName?: string;
  monitorPointCode?: string;
};

interface ChartProps {
  chartType: string;
  title?: string;
  data?: { name: string; value: number }[];
  categories?: string[];
  series?: ChartSeries[];
  bars?: ChartSeries[];
  lines?: ChartSeries[];
  [key: string]: unknown;
}

type TooltipParam = {
  axisValueLabel?: string;
  axisValue?: string | number;
  name?: string;
  seriesName?: string;
  value?: string | number | Array<string | number | null> | null;
  marker?: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char] ?? char));
}

function seriesTitle(param: TooltipParam, meta: Map<string, ChartSeries>) {
  const rawName = param.seriesName ?? param.name ?? "";
  const info = meta.get(rawName);
  return info?.displayName || info?.monitorPointName || rawName;
}

function seriesCode(param: TooltipParam, meta: Map<string, ChartSeries>) {
  const rawName = param.seriesName ?? param.name ?? "";
  return meta.get(rawName)?.monitorPointCode ?? "";
}

function formatValue(value: TooltipParam["value"]) {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== null && item !== undefined).join(" / ");
  }
  return value ?? "—";
}

function formatAxisTooltip(params: unknown, meta: Map<string, ChartSeries>) {
  const list = Array.isArray(params) ? (params as TooltipParam[]) : [params as TooltipParam];
  const title = list[0]?.axisValueLabel ?? list[0]?.axisValue ?? list[0]?.name ?? "";
  const rows = list.map((item) => {
    const name = seriesTitle(item, meta);
    const code = seriesCode(item, meta);
    const codeText = code && code !== name ? `<span style="color:#8a8f98;">编号：${escapeHtml(code)}</span>` : "";
    return `<div style="margin-top:6px;">${item.marker ?? ""}<strong>${escapeHtml(name)}</strong>：${escapeHtml(String(formatValue(item.value)))}${codeText ? `<br/>${codeText}` : ""}</div>`;
  });
  return [`<div style="font-weight:600;margin-bottom:4px;">${escapeHtml(String(title))}</div>`, ...rows].join("");
}

function tooltip(trigger: "item" | "axis", series: ChartSeries[] = []) {
  const meta = new Map(series.map((item) => [item.name, item]));
  return {
    trigger,
    confine: false,
    appendToBody: true,
    extraCssText: "max-width: 420px; white-space: normal; word-break: break-word; z-index: 9999;",
    formatter: trigger === "axis" && meta.size ? (params: unknown) => formatAxisTooltip(params, meta) : undefined,
  };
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
      tooltip: tooltip("item"),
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
      tooltip: tooltip("axis", series),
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


function renderLine(instance: echarts.ECharts, props: ChartProps) {
  const { title, categories, series } = props;
  if (!categories?.length || !series?.length) return;
  instance.setOption(
    {
      title: {
        text: title ?? "",
        left: "center",
        textStyle: { fontSize: 13, color: "#5c6068" },
      },
      tooltip: tooltip("axis", series),
      legend: {
        bottom: 0,
        type: "scroll",
        textStyle: { fontSize: 11, color: "#5c6068" },
      },
      grid: { left: 10, right: 10, top: 42, bottom: 44, containLabel: true },
      xAxis: {
        type: "category",
        data: categories,
        axisLabel: { fontSize: 11, color: "#5c6068", hideOverlap: true },
      },
      yAxis: {
        type: "value",
        axisLabel: { fontSize: 11, color: "#8a8f98" },
      },
      series: series.map((s) => ({
        name: s.name,
        type: "line",
        data: s.data,
        connectNulls: true,
        smooth: true,
        symbolSize: 5,
      })),
    },
    { notMerge: true },
  );
}

function renderBarLine(instance: echarts.ECharts, props: ChartProps) {
  const { title, categories, bars, lines } = props;
  if (!categories?.length || (!bars?.length && !lines?.length)) return;
  instance.setOption(
    {
      title: {
        text: title ?? "",
        left: "center",
        textStyle: { fontSize: 13, color: "#5c6068" },
      },
      tooltip: tooltip("axis", [...(bars ?? []), ...(lines ?? [])]),
      legend: {
        bottom: 0,
        type: "scroll",
        textStyle: { fontSize: 11, color: "#5c6068" },
      },
      grid: { left: 10, right: 18, top: 42, bottom: 44, containLabel: true },
      xAxis: {
        type: "category",
        data: categories,
        axisLabel: { fontSize: 11, color: "#5c6068", hideOverlap: true },
      },
      yAxis: [
        { type: "value", name: "雨量(mm)", axisLabel: { fontSize: 11, color: "#8a8f98" } },
        { type: "value", name: "变形值", axisLabel: { fontSize: 11, color: "#8a8f98" } },
      ],
      series: [
        ...(bars ?? []).map((s) => ({
          name: s.name,
          type: "bar",
          yAxisIndex: 0,
          data: s.data,
          barMaxWidth: 34,
        })),
        ...(lines ?? []).map((s) => ({
          name: s.name,
          type: "line",
          yAxisIndex: 1,
          data: s.data,
          connectNulls: true,
          smooth: true,
          symbolSize: 5,
        })),
      ],
    },
    { notMerge: true },
  );
}
const RENDERERS: Record<string, (inst: echarts.ECharts, props: ChartProps) => void> = {
  pie: renderPie,
  bar: renderBar,
  line: renderLine,
  barLine: renderBarLine,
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
  }, [chartType, props.title, props.data, props.categories, props.series, props.bars, props.lines]);

  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, []);

  return <div ref={ref} className={`a2ui-chart chart-${chartType}`} />;
}




