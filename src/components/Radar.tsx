"use client";

import { useCallback, useMemo, useState } from "react";
import { SECTORS } from "@/config/sectors";
import { fmtDateTime } from "@/lib/format";
import type { Dataset } from "@/lib/types";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { MiniTimeline } from "./charts";
import Ask from "./Ask";
import CompanyExposure from "./CompanyExposure";
import Method from "./Method";
import Overview from "./Overview";
import SignalsGrid from "./SignalsGrid";
import ThemeDetail from "./ThemeDetail";
import { Panel, SectorTag, StatusBadge } from "./bits";
import Validation from "./Validation";

const TABS = ["Overview", "Themes", "Ask the radar", "Signals", "Companies", "Validation", "Method & limits"] as const;
type Tab = (typeof TABS)[number];

export default function Radar({ data }: { data: Dataset }) {
  const [tab, setTab] = useState<Tab>("Overview");
  const [sector, setSector] = useState("all");
  const [selected, setSelected] = useState(data.themes[0]?.id);

  const themes = useMemo(() => data.themes.filter((t) => sector === "all" || t.sectors.includes(sector)), [data, sector]);
  const signals = useMemo(() => data.signals.filter((s) => sector === "all" || s.sectors.includes(sector)), [data, sector]);
  const theme = themes.find((t) => t.id === selected) ?? themes[0];
  const openTheme = useCallback((id: string) => { setSelected(id); setTab("Themes"); }, []);
  const sourcesOk = data.sourceStats.filter((s) => !s.error).length;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel px-6 py-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-wide"><span className="text-gold">Signal</span> Radar</h1>
          <span className="hidden text-[12px] text-muted-foreground md:inline">Early innovation signals for EM equities, ahead of mainstream coverage</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-up" />
          Run {fmtDateTime(data.generatedAt)} · last {data.windowDays} days · {sourcesOk}/{data.sourceStats.length} feeds ok
        </div>
      </header>

      <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList variant="line" className="h-12 gap-2">
            {TABS.map((t) => (
              <TabsTrigger key={t} value={t} className="px-3 text-[13px] after:bg-gold">{t}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {tab !== "Method & limits" && tab !== "Validation" && tab !== "Ask the radar" && (
          <div className="flex flex-wrap gap-1.5 py-2">
            {[{ id: "all", name: "All sectors" }, ...SECTORS].map((s) => (
              <Button key={s.id} size="sm" variant={s.id === sector ? "default" : "outline"} onClick={() => setSector(s.id)}
                className="h-7 rounded-full px-3 text-[11.5px]">
                {s.name}
              </Button>
            ))}
          </div>
        )}
      </nav>

      <main className="min-h-0 flex-1 overflow-auto">
        {tab === "Overview" && <Overview data={data} themes={themes} signals={signals} onTheme={openTheme} onSector={setSector} />}
        {tab === "Themes" && (
          <div className="grid h-full gap-4 p-4 lg:grid-cols-[400px_minmax(0,1fr)]">
            <Panel title={`Themes ranked (${themes.length})`} className="min-h-[320px] rounded-lg">
              <ul className="h-full overflow-auto">
                {themes.map((t, i) => (
                  <li key={t.id}>
                    <button onClick={() => setSelected(t.id)}
                      className={`flex w-full gap-3 border-b border-line px-4 py-3 text-left hover:bg-panel-2 ${t.id === theme?.id ? "bg-panel-2" : ""}`}>
                      <span className="num w-5 shrink-0 pt-0.5 text-[11px] text-muted-foreground">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[13px] leading-snug ${t.id === theme?.id ? "text-gold" : ""}`}>{t.name}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                          <StatusBadge status={t.status} title={t.statusReason} />
                          <SectorTag id={t.sectors[0]} />
                          <span>{t.signalIds.length} signals</span>
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="num text-sm font-semibold text-gold">{t.scores.overall}</span>
                        <MiniTimeline t={t.timeline} width={64} height={18} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Theme detail" className="min-h-[500px] rounded-lg">
              {theme ? <ThemeDetail theme={theme} signals={data.signals} patentsEnabled={data.patentsEnabled} /> : <p className="p-4 text-muted-foreground">No themes for this sector.</p>}
            </Panel>
          </div>
        )}
        {tab === "Signals" && (
          <div className="h-full p-4">
            <Panel title={`Signal feed (${signals.length})`} right={<span className="text-[10px] text-muted-foreground">hover for &ldquo;what is new&rdquo; · filter any column</span>} className="h-full min-h-[500px] rounded-lg">
              <SignalsGrid signals={signals} themes={data.themes} onTheme={openTheme} />
            </Panel>
          </div>
        )}
        {tab === "Companies" && (
          <div className="h-full p-4">
            <Panel title="Company exposure across themes" right={<span className="text-[10px] text-muted-foreground">direct = named in evidence or patents · inferred = model judgement</span>} className="h-full min-h-[500px] rounded-lg">
              <CompanyExposure themes={themes} onTheme={openTheme} />
            </Panel>
          </div>
        )}
        {tab === "Ask the radar" && <Ask data={data} onTheme={openTheme} />}
        {tab === "Validation" && <Validation data={data} />}
        {tab === "Method & limits" && <Method data={data} />}
      </main>
    </div>
  );
}
