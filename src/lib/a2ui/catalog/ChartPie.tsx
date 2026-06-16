import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { PieChart } from "echarts/charts";
import { TitleComponent, TooltipComponent, LegendComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { A2uiComponent } from "../types";

echarts.use([PieChart, TitleComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

interface ChartPieProps {
  title: string;
  data: { name: string; value: number }[];
}

export function ChartPie({ component }: { component: A2uiComponent }) {
  const { title, data } = (component.props ?? {}) as Partial<ChartPieProps>;
  const ref = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current || !data?.length) return;
    try {
      if (!instanceRef.current) {
        instanceRef.current = echarts.init(ref.current, undefined, { renderer: "canvas" });
      }
      instanceRef.current.setOption(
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
            data: data.map((d) => ({
              name: d.name,
              value: d.value,
            })),
          },
        ],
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
  }, [title, data]);

  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, []);

  return <div ref={ref} className="a2ui-chart chart-pie" />;
}
