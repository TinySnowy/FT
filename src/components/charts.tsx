"use client";

import ReactECharts from "echarts-for-react";
import { SECTORS } from "@/config/sectors";
import type { Theme, Timeline } from "@/lib/types";

const AXIS = { axisLabel: { color: "#6b7686", fontSize: 10 }, axisLine: { lineStyle: { color: "#222a36" } }, splitLine: { lineStyle: { color: "#1a202a" } } };
const TOOLTIP = { backgroundColor: "#161b24", borderColor: "#2a3342", textStyle: { color: "#d7dde6", fontSize: 11 } };
const RESEARCH = "#38bdf8";
const MAINSTREAM = "#f0b429";
const MAJOR = "#ef4444";

const monthLabel = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

// Research (papers/month, precision-adjusted when audited) vs mainstream coverage (articles/month).
export function TimelineChart({ t, height = 240, compact = false }: { t: Timeline; height?: number; compact?: boolean }) {
  const pr = t.precision.research ?? 1;
  const pm = t.precision.mainstream ?? 1;
  const research = t.research.map((v) => Math.round(v * pr));
  const mainstream = t.mainstream.map((v) => Math.round(v * pm));
  return (
    <ReactECharts
      style={{ height, width: "100%" }}
      notMerge
      option={{
        grid: { left: 36, right: 36, top: compact ? 10 : 34, bottom: 24 },
        tooltip: { trigger: "axis", ...TOOLTIP },
        legend: compact ? undefined : { top: 0, left: 0, textStyle: { color: "#8b96a8", fontSize: 10 }, itemWidth: 14, itemHeight: 8, itemGap: 16 },
        xAxis: { type: "category", data: t.months.map(monthLabel), ...AXIS, splitLine: { show: false } },
        yAxis: [
          // Axis numbers are coloured to match their series (left = papers, right = articles) instead of axis titles that collide with the legend.
          { type: "value", ...AXIS, axisLabel: { color: RESEARCH, fontSize: 10 }, minInterval: 1 },
          { type: "value", ...AXIS, axisLabel: { color: MAINSTREAM, fontSize: 10 }, splitLine: { show: false }, minInterval: 1 },
        ],
        series: [
          { name: "Research papers (left)", type: "bar", data: research, itemStyle: { color: RESEARCH, opacity: 0.75, borderRadius: [2, 2, 0, 0] }, barMaxWidth: 14 },
          { name: "Mainstream articles (right)", type: "line", yAxisIndex: 1, data: mainstream, smooth: true, symbol: "none", itemStyle: { color: MAINSTREAM }, lineStyle: { color: MAINSTREAM, width: 2 }, areaStyle: { color: "rgba(240,180,41,0.08)" } },
          { name: "Major outlets (right)", type: "line", yAxisIndex: 1, data: t.majors, symbol: "circle", symbolSize: 5, lineStyle: { color: MAJOR, width: 1, type: "dashed" }, itemStyle: { color: MAJOR } },
        ],
      }}
    />
  );
}

// Tiny two-line sparkline for cards: research (blue) vs mainstream (amber), each scaled to its own max.
export function MiniTimeline({ t, width = 120, height = 32 }: { t?: Timeline; width?: number; height?: number }) {
  if (!t) return <div style={{ width, height }} className="rounded bg-panel-2/60" />;
  const line = (xs: number[]) => {
    const max = Math.max(1, ...xs);
    return xs.map((v, i) => `${((i / (xs.length - 1)) * width).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`).join(" ");
  };
  return (
    <svg width={width} height={height} aria-label="research vs mainstream, 12 months">
      <polyline points={line(t.research)} fill="none" stroke={RESEARCH} strokeWidth={1.5} />
      <polyline points={line(t.mainstream)} fill="none" stroke={MAINSTREAM} strokeWidth={1.5} strokeDasharray="3 2" />
    </svg>
  );
}

const STATUS_COLORS: Record<string, string> = {
  Accelerating: "#22c55e", New: "#38bdf8", Emerging: "#2dd4bf", Broadening: "#a78bfa", Watch: "#6b7686", Fading: "#52525b", Crowding: "#ef4444",
};

// Themes per sector, stacked by status.
export function SectorStatusChart({ themes, onSector }: { themes: Theme[]; onSector?: (id: string) => void }) {
  const statuses = Object.keys(STATUS_COLORS).filter((s) => themes.some((t) => t.status === s));
  const sectors = SECTORS.filter((s) => themes.some((t) => t.sectors[0] === s.id));
  return (
    <ReactECharts
      style={{ height: 220, width: "100%" }}
      notMerge
      onEvents={{ click: (p: { dataIndex: number }) => onSector?.(sectors[p.dataIndex].id) }}
      option={{
        grid: { left: 150, right: 16, top: 26, bottom: 8 },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, ...TOOLTIP },
        legend: { top: 0, left: 0, textStyle: { color: "#8b96a8", fontSize: 10 }, itemWidth: 10, itemHeight: 8 },
        xAxis: { type: "value", minInterval: 1, ...AXIS },
        yAxis: { type: "category", data: sectors.map((s) => s.name), inverse: true, axisLabel: { color: "#c4ccd8", fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false } },
        series: statuses.map((st) => ({
          name: st, type: "bar", stack: "s", barWidth: 16,
          itemStyle: { color: STATUS_COLORS[st] },
          data: sectors.map((s) => themes.filter((t) => t.sectors[0] === s.id && t.status === st).length || null),
        })),
      }}
    />
  );
}

// Evidence vs attention: x = major-outlet articles (90 days), y = supporting signals, size = independent
// source types, colour = status. Top-left = strong evidence that mainstream media has not picked up.
export function EvidenceMap({ themes, onSelect }: { themes: Theme[]; onSelect: (id: string) => void }) {
  const ys = themes.map((t) => t.signalIds.length).sort((a, b) => a - b);
  const midY = ys[Math.floor(ys.length / 2)] ?? 3;
  const maxY = Math.max(6, ...ys) * 1.15;
  const xOf = (t: Theme) => Math.max(0, t.crowding.majorOutlets) + 1; // log axis needs > 0
  const maxX = Math.max(60, ...themes.map(xOf)) * 1.3;
  const series = Object.keys(STATUS_COLORS).filter((s) => themes.some((t) => t.status === s)).map((st) => ({
    name: st, type: "scatter",
    itemStyle: { color: STATUS_COLORS[st], opacity: 0.9, borderColor: "#0b0e13", borderWidth: 1 },
    symbolSize: (v: number[]) => 10 + v[2] * 6,
    data: themes.filter((t) => t.status === st).map((t) => ({ value: [xOf(t), t.signalIds.length, t.sourceTypes.length], name: t.name, id: t.id })),
  }));
  const q = (name: string, coord: [number, number]) => ({ name, coord });
  return (
    <ReactECharts
      style={{ height: 340, width: "100%" }}
      notMerge
      onEvents={{ click: (p: { data?: { id?: string } }) => p.data?.id && onSelect(p.data.id) }}
      option={{
        grid: { left: 44, right: 16, top: 30, bottom: 44 },
        legend: { top: 0, right: 0, textStyle: { color: "#8b96a8", fontSize: 10 }, itemWidth: 10, itemHeight: 8 },
        tooltip: {
          ...TOOLTIP,
          formatter: (p: { data: { name: string; value: number[] } }) =>
            `<div style="max-width:280px;white-space:normal"><b>${p.data.name}</b><br/><span style="color:#8b96a8">${p.data.value[1]} signals · ${p.data.value[2]} source types · ${p.data.value[0] - 1} major-outlet articles</span></div>`,
        },
        xAxis: {
          type: "log", min: 1, max: maxX, name: "Major-outlet articles, last 90 days  →  more mainstream attention", nameLocation: "middle", nameGap: 28,
          nameTextStyle: { color: "#8b96a8", fontSize: 10 }, ...AXIS,
          axisLabel: { color: "#6b7686", fontSize: 10, formatter: (v: number) => String(Math.round(v - 1)) },
        },
        yAxis: { type: "value", min: 0, max: Math.ceil(maxY), name: "Supporting signals", nameTextStyle: { color: "#8b96a8", fontSize: 10 }, ...AXIS, minInterval: 1 },
        series: [
          ...series,
          {
            type: "scatter", data: [], silent: true,
            markLine: { silent: true, symbol: "none", lineStyle: { color: "#2a3342", type: "dashed" }, label: { show: false }, data: [{ xAxis: 3 }, { yAxis: midY }] },
            markPoint: {
              silent: true, symbol: "rect", symbolSize: 1,
              label: { color: "#6b7686", fontSize: 10, fontWeight: 600 },
              data: [
                q("STRONG EVIDENCE · LITTLE ATTENTION", [1.4, maxY * 0.95]),
                q("REAL BUT CROWDED", [maxX / 3, maxY * 0.95]),
                q("EARLY · THIN EVIDENCE", [1.4, 0.4]),
                q("ATTENTION > EVIDENCE", [maxX / 3, 0.4]),
              ].map((d) => ({ ...d, label: { ...d, formatter: d.name, position: "inside", align: d.coord[0] < 3 ? "left" : "center" } })),
            },
          },
        ],
      }}
    />
  );
}

// Company exposure: positive theme links to the right, negative to the left, mixed shown in gold.
export function CompanyExposureChart({ themes, countryOf, onCompany }: { themes: Theme[]; countryOf: (ticker: string) => string; onCompany?: (name: string) => void }) {
  const agg = new Map<string, { name: string; ticker: string; p: number; n: number; m: number }>();
  for (const t of themes) for (const c of t.companies) {
    const k = c.ticker.toUpperCase();
    const a = agg.get(k) ?? { name: c.name.split(" (")[0], ticker: c.ticker, p: 0, n: 0, m: 0 };
    if (c.impact === "positive") a.p++; else if (c.impact === "negative") a.n++; else a.m++;
    agg.set(k, a);
  }
  const rows = [...agg.values()].sort((a, b) => b.p + b.n + b.m - (a.p + a.n + a.m) || b.n - a.n).slice(0, 16);
  const labels = rows.map((r) => `${r.name} · ${countryOf(r.ticker)}`);
  return (
    <ReactECharts
      style={{ height: Math.max(240, rows.length * 24 + 50), width: "100%" }}
      notMerge
      onEvents={{ click: (p: { dataIndex: number }) => onCompany?.(rows[p.dataIndex].name) }}
      option={{
        grid: { left: 190, right: 20, top: 26, bottom: 10 },
        legend: { top: 0, right: 0, textStyle: { color: "#8b96a8", fontSize: 10 }, itemWidth: 10, itemHeight: 8 },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, ...TOOLTIP, valueFormatter: (v: number) => String(Math.abs(v)) },
        xAxis: { type: "value", minInterval: 1, ...AXIS, axisLabel: { color: "#6b7686", fontSize: 10, formatter: (v: number) => String(Math.abs(v)) } },
        yAxis: { type: "category", data: labels, inverse: true, axisLabel: { color: "#c4ccd8", fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false } },
        series: [
          { name: "Negative", type: "bar", stack: "x", barWidth: 12, itemStyle: { color: "#ef4444", borderRadius: [3, 0, 0, 3] }, data: rows.map((r) => (r.n ? -r.n : null)) },
          { name: "Positive", type: "bar", stack: "x", barWidth: 12, itemStyle: { color: "#22c55e" }, data: rows.map((r) => r.p || null) },
          { name: "Mixed", type: "bar", stack: "x", barWidth: 12, itemStyle: { color: "#f0b429", borderRadius: [0, 3, 3, 0] }, data: rows.map((r) => r.m || null) },
        ],
      }}
    />
  );
}

export const TYPE_COLORS: Record<string, string> = { research: "#38bdf8", developer: "#a78bfa", trade: "#f59e0b", clinical: "#fb7185", community: "#fb923c", consumer: "#34d399" };

// Evidence mix bar for a theme: which source types its signals come from.
export function EvidenceMix({ counts, width = 120 }: { counts: Record<string, number>; width?: number }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-secondary" style={{ width }} aria-label="evidence mix by source type">
      {Object.entries(counts).map(([k, v]) => (
        <div key={k} title={`${k}: ${v}`} style={{ width: `${(v / total) * 100}%`, background: TYPE_COLORS[k] ?? "#6b7686" }} />
      ))}
    </div>
  );
}
