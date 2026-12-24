"use client";

import dynamic from "next/dynamic";
import type { Dataset, Theme } from "@/lib/types";
import { Card as UICard, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EvidenceMix, MiniTimeline } from "./charts";
import EvidenceTable from "./EvidenceTable";
import { SECTORS } from "@/config/sectors";
import { SectorTag, StatusBadge, TypeBadge } from "./bits";
import { fmtDate } from "@/lib/format";
import type { Signal } from "@/lib/types";

const CompanyExposureChart = dynamic(() => import("./charts").then((m) => m.CompanyExposureChart), { ssr: false });

function Card({ title, sub, children, className = "" }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <UICard className={className}>
      <CardHeader>
        <CardTitle className="text-[14px]">{title}</CardTitle>
        {sub && <CardDescription className="text-[11.5px]">{sub}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </UICard>
  );
}

const EARLY = new Set(["Accelerating", "New", "Emerging", "Broadening"]);

export default function Overview({ data, themes, signals, onTheme }: { data: Dataset; themes: Theme[]; signals: Signal[]; onTheme: (id: string) => void; onSector?: (id: string) => void }) {
  const fetched = data.sourceStats.reduce((a, s) => a + s.fetched, 0);
  const top = themes.filter((t) => EARLY.has(t.status) && t.scores.crowdingMultiplier >= 0.6).slice(0, 6);
  // Never show an empty card: top up with the best remaining (non-crowded) themes, clearly marked.
  const filler = top.length >= 3 ? [] : themes.filter((t) => !top.includes(t) && t.status !== "Crowding").slice(0, 3 - top.length);
  const cards = [...top.map((t) => ({ t, early: true })), ...filler.map((t) => ({ t, early: false }))];
  const crowded = themes.filter((t) => t.status === "Crowding").length;
  const companies = new Set(themes.flatMap((t) => t.companies.map((c) => c.ticker))).size;
  const sigType = new Map(data.signals.map((s) => [s.id, s.sourceType]));
  const mix = (t: Theme) => t.signalIds.reduce<Record<string, number>>((a, id) => { const k = sigType.get(id) ?? "other"; a[k] = (a[k] ?? 0) + 1; return a; }, {});
  // High-rated signals that no theme picked up: uncorroborated so far, but worth a look.
  const standalone = signals
    .filter((s) => !s.themeId && s.novelty >= 4 && s.relevance >= 4)
    .sort((a, b) => b.novelty * b.relevance - a.novelty * a.relevance || b.date.localeCompare(a.date))
    .slice(0, 8);
  const country = new Map(SECTORS.flatMap((s) => s.companies.map((c) => [c.ticker.toUpperCase(), c.country])));
  const countryOf = (ticker: string) => country.get(ticker.toUpperCase()) ?? "non-coverage";

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-5">
      <p className="max-w-4xl text-[15px] leading-relaxed text-text/90">
        This run read <b>{fetched.toLocaleString()}</b> items from <b>{data.sourceStats.length}</b> research, developer, trade-press, clinical and consumer feeds over
        the last {data.windowDays} days, kept <b>{data.signals.length}</b> as genuine developments, and grouped them into <b>{themes.length}</b> themes linked to{" "}
        <b>{companies}</b> listed companies. <span className="text-up">{top.length} are early and strong</span>; {crowded} are already crowded in mainstream news.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Signals kept", `${data.signals.length}`, `of ${fetched.toLocaleString()} items screened`],
          ["Themes", `${themes.length}`, `${new Set(themes.map((t) => t.type)).size} types: technology, policy, market`],
          ["Early & strong", `${top.length}`, "accelerating / new / emerging, not crowded"],
          ["Companies linked", `${companies}`, `${themes.flatMap((t) => t.companies).filter((c) => c.link === "direct").length} direct links in evidence`],
        ].map(([k, v, s]) => (
          <UICard key={k} className="gap-1 py-4">
            <CardContent>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{k}</div>
              <div className="num mt-1 text-3xl font-semibold">{v}</div>
              <div className="mt-1 text-[11.5px] text-muted-foreground">{s}</div>
            </CardContent>
          </UICard>
        ))}
      </div>

      <Card title="Early and strong" sub="ranked by score · blue = research papers, amber = mainstream articles (12 months)">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {cards.map(({ t, early }) => (
            <button key={t.id} onClick={() => onTheme(t.id)}
              className="group flex flex-col rounded-xl border border-border bg-secondary/40 p-4 text-left ring-gold/40 transition hover:-translate-y-0.5 hover:bg-secondary hover:ring-1">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <StatusBadge status={t.status} title={t.statusReason} /><SectorTag id={t.sectors[0]} />
                  {!early && <span className="text-[10px] text-muted-foreground">not yet early &amp; strong</span>}
                </span>
                <span className="num text-lg font-semibold text-gold">{t.scores.overall}</span>
              </div>
              <h3 className="mt-2 text-[14px] font-medium leading-snug group-hover:text-gold">{t.name}</h3>
              <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">{t.sectorImplication}</p>
              <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                <div className="text-[11px] text-muted-foreground">
                  {t.companies.slice(0, 3).map((c) => (
                    <span key={c.ticker} className={`mr-2 ${c.impact === "positive" ? "text-up" : c.impact === "negative" ? "text-down" : "text-gold"}`}>
                      {c.name.split(" (")[0]}
                    </span>
                  ))}
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <MiniTimeline t={t.timeline} />
                  <EvidenceMix counts={mix(t)} />
                </div>
              </div>
            </button>
          ))}
          {!cards.length && <p className="text-muted-foreground">No uncrowded themes for this filter; see the Themes tab for crowded ones.</p>}
        </div>
      </Card>

      <Card title="Notable standalone signals" sub="rated 4–5 for novelty and relevance but not yet part of any theme · uncorroborated: watch">
        {standalone.length ? (
          <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            {standalone.map((s) => (
              <li key={s.id} className="border-l-2 border-border pl-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                  <TypeBadge type={s.sourceType} />{s.sectors.map((x) => <SectorTag key={x} id={x} />)}<span>{s.source} · {fmtDate(s.date)}</span>
                  <span className="num">· novelty {s.novelty}, relevance {s.relevance}</span>
                </div>
                <a href={s.url} target="_blank" className="mt-1 block text-[13px] font-medium leading-snug hover:text-gold">{s.headline} ↗</a>
                <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">{s.whatIsNew}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-[12px] text-muted-foreground">No highly rated standalone signals for this filter; all strong signals are already inside themes.</p>}
      </Card>

      <div className="grid gap-5">
        <Card title="Evidence vs mainstream attention" sub="click a row to open the theme">
          <EvidenceTable themes={themes} signals={data.signals} onTheme={onTheme} />
          <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
            The radar is meant to be early, so the themes that matter most are near the top of the first group: plenty of independent evidence and no major-outlet
            coverage yet. Bar length is the number of supporting signals; colours show which source types they come from (more colours = better corroboration).
          </p>
        </Card>
        <Card title="Which companies are exposed, and which way" sub="number of themes linking each company · green positive, red negative, gold mixed">
          <CompanyExposureChart themes={themes} countryOf={countryOf} />
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
            Links are drafted by the model with a stated mechanism and checked in code: a link is <i>direct</i> when the company is named in the evidence or is a patent
            applicant, otherwise <i>inferred</i>. Open the Companies tab for the reasons behind each link.
          </p>
        </Card>
      </div>
    </div>
  );
}
