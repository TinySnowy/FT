"use client";

import ReactECharts from "echarts-for-react";
import { SECTORS } from "@/config/sectors";
import type { Theme } from "@/lib/types";

const COLORS = ["#f0b429", "#38bdf8", "#f472b6", "#a78bfa", "#34d399", "#fb923c"];

// x = how uncrowded the theme still is (crowding multiplier), y = signal score before crowding. Top-right = early and strong.
export default function ThemeScatter({ themes, selected, onSelect }: { themes: Theme[]; selected?: string; onSelect: (id: string) => void }) {
  const series = SECTORS.map((s, i) => ({
    name: s.name,
    type: "scatter",
    symbolSize: (v: number[]) => 8 + Math.min(v[2], 9) * 2.2,
    itemStyle: { color: COLORS[i % COLORS.length], opacity: 0.85, borderColor: "#0b0e13" },
    emphasis: { scale: 1.3 },
    data: themes
      .filter((t) => t.sectors[0] === s.id)
      .map((t) => ({
        value: [t.scores.crowdingMultiplier * 100 + ((t.scores.base * 7) % 9) - 4, t.scores.base, t.signalIds.length],
        name: t.name, id: t.id,
        itemStyle: t.id === selected ? { borderColor: "#fff", borderWidth: 2, opacity: 1 } : undefined,
      })),
  }));

  const axis = (name: string) => ({
    name, nameLocation: "middle", nameGap: 22, min: 0, max: 105,
    nameTextStyle: { color: "#7d8898", fontSize: 10 },
    axisLabel: { color: "#4b5563", fontSize: 9 }, splitLine: { lineStyle: { color: "#1a202a" } },
    axisLine: { lineStyle: { color: "#222a36" } },
  });

  return (
    <ReactECharts
      style={{ height: "100%", width: "100%" }}
      notMerge
      option={{
        grid: { left: 40, right: 12, top: 12, bottom: 34 },
        tooltip: {
          backgroundColor: "#161b24", borderColor: "#222a36", textStyle: { color: "#d7dde6", fontSize: 11 },
          formatter: (p: { data: { name: string; value: number[] } }) =>
            `<div style="max-width:260px;white-space:normal">${p.data.name}<br/><span style="color:#7d8898">signal score ${p.data.value[1]} · ${p.data.value[2]} signals</span></div>`,
        },
        xAxis: axis("Uncrowded (less mainstream coverage →)"),
        yAxis: axis("Signal score (before crowding)"),
        series: [
          ...series,
          {
            type: "scatter", data: [], silent: true,
            markArea: {
              silent: true, itemStyle: { color: "rgba(240,180,41,0.05)" },
              label: { color: "#7d8898", fontSize: 9, position: "insideTopRight" },
              data: [[{ name: "Early & strong", coord: [72, 50] }, { coord: [105, 105] }]],
            },
          },
        ],
      }}
      onEvents={{ click: (p: { data?: { id?: string } }) => p.data?.id && onSelect(p.data.id) }}
    />
  );
}
