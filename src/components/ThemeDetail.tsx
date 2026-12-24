import { fmtDate } from "@/lib/format";
import type { Signal, Theme } from "@/lib/types";
import { ImpactBadge, LinkBadge, ScoreBar, SectorTag, StatusBadge, TypeBadge } from "./ui";

const H = ({ children }: { children: React.ReactNode }) => (
  <h4 className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</h4>
);

function Measure({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="border border-line bg-panel-2/40 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className="num mt-0.5 text-[13px] font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-[10px] leading-snug text-muted">{sub}</div>}
    </div>
  );
}

export default function ThemeDetail({ theme, signals, patentsEnabled }: { theme: Theme; signals: Signal[]; patentsEnabled: boolean }) {
  const evidence = theme.signalIds.map((id) => signals.find((s) => s.id === id)).filter(Boolean) as Signal[];
  const { momentum: mo, patents: pat, crowding: cr, scores: sc } = theme;
  const pct = (x: number) => Math.round(x * 100);

  return (
    <div className="h-full overflow-auto p-4 text-[13px] leading-relaxed">
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge status={theme.status} />
        {theme.sectors.map((s) => <SectorTag key={s} id={s} />)}
        <span className="text-[10px] text-muted">· {theme.statusReason}</span>
      </div>
      <h3 className="mt-1.5 text-base font-semibold leading-snug text-text">{theme.name}</h3>
      <p className="mt-0.5 text-[11px] text-muted">Horizon {theme.horizon} · confidence {theme.confidence}</p>

      <H>Measured in code</H>
      <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Measure
          label="Research momentum (arXiv)"
          value={mo ? (mo.ratio != null ? `${mo.ratio.toFixed(1)}x` : mo.recent90 > 0 ? "new" : "—") : "—"}
          sub={mo ? <>{mo.recent90} papers last 90d vs {mo.prior365} prior 365d<br />phrases: {mo.phrases.map((p) => `“${p}”`).join(", ")}</> : "no research footprint"}
        />
        <Measure
          label="Patents (EPO, 12 months)"
          value={pat ? `${pat.recent12m} vs ${pat.prior12m}` : "—"}
          sub={pat ? (pat.applicants.length ? `top applicants: ${pat.applicants.join(", ")}` : "no applicants found") : patentsEnabled ? "no matching filings" : "patent source not enabled in this run"}
        />
        <Measure
          label="Mainstream crowding"
          value={cr.majorOutlets < 0 ? "check failed" : `${cr.majorOutlets} major · ${cr.hits}${cr.hits >= 100 ? "+" : ""} total`}
          sub={<>{cr.provider}{cr.firstMajor && <> · first major mention {fmtDate(cr.firstMajor)}</>}</>}
        />
      </div>

      <H>Score breakdown</H>
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
        <ScoreBar label="Momentum ×30" value={pct(sc.momentum)} hint="arXiv paper rate vs prior year, minimum-count gated; patents add a little" />
        <ScoreBar label="Corroboration ×25" value={pct(sc.corroboration)} hint="Independent source types: 1 → 25, 2 → 60, 3+ → 100" />
        <ScoreBar label="Materiality ×20" value={pct(sc.materiality)} hint="Coverage-list companies linked: direct = 1, inferred = 0.5, capped at 3" />
        <ScoreBar label="Novelty ×15" value={pct(sc.novelty)} hint="Fewer papers in the prior year = newer" />
        <ScoreBar label="Breadth ×10" value={pct(sc.breadth)} hint="Signals in this run, capped at 6" />
      </div>
      <p className="num mt-2 text-[12px] text-muted">
        Signal score <span className="text-text">{sc.base}</span> × crowding multiplier <span className="text-text">{sc.crowdingMultiplier}</span> = overall <span className="font-semibold text-accent">{sc.overall}</span>
      </p>

      <H>What is happening</H>
      <p className="mt-1">{theme.summary}</p>

      <H>Sector implication</H>
      <p className="mt-1">{theme.sectorImplication}</p>

      <H>Companies exposed</H>
      <table className="mt-1 w-full text-[12px]">
        <tbody>
          {theme.companies.map((c) => (
            <tr key={c.ticker + c.name} className="border-b border-line/60 align-top">
              <td className="w-48 py-1.5 pr-2">
                <div className="font-medium">{c.name}</div>
                <div className="flex items-center gap-1 text-[10px] text-muted">{c.ticker} <LinkBadge link={c.link} />{!c.inUniverse && <span>· outside coverage list</span>}</div>
              </td>
              <td className="w-20 py-1.5"><ImpactBadge impact={c.impact} /></td>
              <td className="py-1.5 text-muted">{c.rationale}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="border-l-2 border-up/60 pl-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Would confirm</div><p className="mt-1">{theme.watchFor}</p></div>
        <div className="border-l-2 border-down/60 pl-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Would falsify</div><p className="mt-1">{theme.falsifier || "—"}</p></div>
      </div>

      {cr.sample.length > 0 && (
        <>
          <H>Mainstream coverage found</H>
          <ul className="mt-1 space-y-0.5 text-[12px]">
            {cr.sample.map((s) => (
              <li key={s.url} className="truncate"><a href={s.url} target="_blank" className="text-muted hover:text-accent">↗ {fmtDate(s.date)} · {s.source}: {s.title}</a></li>
            ))}
          </ul>
        </>
      )}

      <H>Evidence ({evidence.length} signals)</H>
      <ul className="mt-1 space-y-2">
        {evidence.map((s) => (
          <li key={s.id} className="border-l-2 border-line pl-3">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
              <TypeBadge type={s.sourceType} /> <span>{s.source}</span> <span>· {fmtDate(s.date)}</span>
              {s.metric && <span>· {s.metric}</span>}
            </div>
            <a href={s.url} target="_blank" className="mt-0.5 block font-medium hover:text-accent">{s.headline} ↗</a>
            <p className="text-[12px] text-muted">{s.whatIsNew}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[10px] text-muted">
        Numbers above are computed in code. The theme text, implications and company links are drafted by an LLM from the cited evidence; they are hypotheses for an analyst to accept or dismiss.
      </p>
    </div>
  );
}
