"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import { SECTORS } from "@/config/sectors";
import { fmtDateTime } from "@/lib/format";
import type { Dataset } from "@/lib/types";
import CompanyExposure from "./CompanyExposure";
import Method from "./Method";
import SignalsGrid from "./SignalsGrid";
import ThemeDetail from "./ThemeDetail";
import { Panel, SectorTag, StatusBadge } from "./ui";

const ThemeScatter = dynamic(() => import("./ThemeScatter"), { ssr: false });

const TABS = ["Themes", "Signals", "Companies", "Method & limits"] as const;
type Tab = (typeof TABS)[number];

export default function Radar({ data }: { data: Dataset }) {
  const [tab, setTab] = useState<Tab>("Themes");
  const [sector, setSector] = useState("all");
  const [selected, setSelected] = useState(data.themes[0]?.id);

  const themes = useMemo(() => data.themes.filter((t) => sector === "all" || t.sectors.includes(sector)), [data, sector]);
  const signals = useMemo(() => data.signals.filter((s) => sector === "all" || s.sectors.includes(sector)), [data, sector]);
  const theme = data.themes.find((t) => t.id === selected) ?? themes[0];
  const openTheme = useCallback((id: string) => { setSelected(id); setTab("Themes"); }, []);

  const early = themes.filter((t) => t.scores.crowdingMultiplier >= 0.85 && t.scores.base >= 50).length;
  const statusCounts = themes.reduce<Record<string, number>>((a, t) => ((a[t.status] = (a[t.status] ?? 0) + 1), a), {});
  const sourcesOk = data.sourceStats.filter((s) => !s.error).length;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel px-4 py-2">
        <div className="flex items-baseline gap-3">
          <h1 className="text-sm font-semibold tracking-wide"><span className="text-accent">Signal</span> Radar</h1>
          <span className="hidden text-[11px] text-muted md:inline">Early innovation signals across sectors, ahead of mainstream coverage</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-up" />
          Snapshot {fmtDateTime(data.generatedAt)} · last {data.windowDays} days · {sourcesOk}/{data.sourceStats.length} feeds ok
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2">
        <div className="flex rounded border border-line">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1 text-[12px] ${t === tab ? "bg-panel-2 text-accent" : "text-muted hover:text-text"}`}>{t}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {[{ id: "all", name: "All sectors" }, ...SECTORS].map((s) => (
            <button key={s.id} onClick={() => setSector(s.id)}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] ${s.id === sector ? "border-accent text-accent" : "border-line text-muted hover:text-text"}`}>
              {s.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px border-b border-line bg-line md:grid-cols-4">
        {[
          ["Items scanned → signals kept", `${data.sourceStats.reduce((a, s) => a + s.fetched, 0)} → ${signals.length}`],
          ["Themes", String(themes.length)],
          ["Early & strong themes", `${early} · ${Object.entries(statusCounts).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(", ")}`],
          ["Companies linked", String(new Set(themes.flatMap((t) => t.companies.map((c) => c.ticker))).size)],
        ].map(([k, v]) => (
          <div key={k} className="bg-panel px-4 py-2">
            <div className="text-[10px] uppercase tracking-wider text-muted">{k}</div>
            <div className="num text-sm font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <main className="min-h-0 flex-1 overflow-auto p-2">
        {tab === "Themes" && (
          <div className="grid h-full gap-2 lg:grid-cols-[440px_minmax(0,1fr)]">
            <div className="flex min-h-0 flex-col gap-2">
              <Panel title="Radar: crowding vs signal score" right={<span className="text-[10px] text-muted">bubble = signals · click to open</span>} className="h-[300px] shrink-0">
                <ThemeScatter themes={themes} selected={theme?.id} onSelect={setSelected} />
              </Panel>
              <Panel title={`Themes ranked (${themes.length})`} className="min-h-[300px] flex-1">
                <ul className="h-full overflow-auto">
                  {themes.map((t, i) => (
                    <li key={t.id}>
                      <button onClick={() => setSelected(t.id)}
                        className={`flex w-full gap-3 border-b border-line px-3 py-2 text-left hover:bg-panel-2 ${t.id === theme?.id ? "bg-panel-2" : ""}`}>
                        <span className="num w-5 shrink-0 pt-0.5 text-[11px] text-muted">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[12.5px] leading-snug ${t.id === theme?.id ? "text-accent" : ""}`}>{t.name}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                            <StatusBadge status={t.status} title={t.statusReason} />
                            {t.sectors.map((s) => <SectorTag key={s} id={s} />)}
                            <span>{t.signalIds.length} signals · {t.sourceTypes.length} source types</span>
                          </span>
                        </span>
                        <span className="num shrink-0 text-sm font-semibold text-accent">{t.scores.overall}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
            <Panel title="Theme detail" className="min-h-[500px]">
              {theme ? <ThemeDetail theme={theme} signals={data.signals} patentsEnabled={data.patentsEnabled} /> : <p className="p-4 text-muted">No themes for this sector.</p>}
            </Panel>
          </div>
        )}
        {tab === "Signals" && (
          <Panel title={`Signal feed (${signals.length})`} right={<span className="text-[10px] text-muted">hover a row for &ldquo;what is new&rdquo; · filter any column</span>} className="h-full min-h-[500px]">
            <SignalsGrid signals={signals} themes={data.themes} onTheme={openTheme} />
          </Panel>
        )}
        {tab === "Companies" && (
          <Panel title="Company exposure across themes" right={<span className="text-[10px] text-muted">EM-weighted coverage list · AI-linked, verify before use</span>} className="h-full min-h-[500px]">
            <CompanyExposure themes={themes} onTheme={openTheme} />
          </Panel>
        )}
        {tab === "Method & limits" && <Method data={data} />}
      </main>
    </div>
  );
}
