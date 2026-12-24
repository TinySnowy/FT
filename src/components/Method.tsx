import { SECTORS, SOURCE_TYPES } from "@/config/sectors";
import type { Dataset } from "@/lib/types";
import { StatusBadge, TypeBadge } from "./bits";

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mt-7 mb-2 text-[11px] font-semibold uppercase tracking-wider text-gold">{children}</h3>;

export default function Method({ data }: { data: Dataset }) {
  const failing = data.sourceStats.filter((s) => s.error);
  const fetchedAll = data.sourceStats.reduce((a, s) => a + s.fetched, 0);
  const keptPct = fetchedAll ? Math.round((data.signals.length / fetchedAll) * 100) : 0;
  const sameModel = data.model.classify === data.model.synthesise;
  return (
    <div className="mx-auto max-w-4xl p-6 text-[13px] leading-relaxed">
      <h2 className="text-lg font-semibold">How it works, limitations and roadmap</h2>

      <div className="mt-3 border-l-2 border-gold bg-panel-2/40 px-4 py-3">
        <p className="font-medium">Design principle: <span className="text-gold">code counts and ranks; the LLM names, groups and drafts; the analyst decides.</span></p>
        <p className="mt-1 text-muted-foreground">
          LLMs are poor at spotting weak signals on their own (a 2026 benchmark put seven LLM systems at 4–10% F1 on weak-signal prediction),
          so this is a <b>triage radar</b>, not a trend predictor. Every number on a theme (momentum, patents, crowding, the score) is computed in code from dated, linked evidence.
          The model only screens items, names and groups developments, and drafts implications as falsifiable hypotheses.
        </p>
      </div>

      <H>Screening funnel (this run)</H>
      <p className="mb-2 text-[12px] text-muted-foreground">Items fetched from each source type, how many the screen kept as genuine developments, and how many ended up as evidence inside a theme.</p>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[10px] uppercase text-muted-foreground"><tr><th className="py-1">Source type</th><th className="w-1/2">Fetched → kept → in a theme</th><th className="text-right">Fetched</th><th className="text-right">Kept</th><th className="text-right">In theme</th></tr></thead>
        <tbody>
          {Object.entries(SOURCE_TYPES).map(([k, label]) => {
            const stats = data.sourceStats.filter((s) => s.sourceType === k);
            const fetched = stats.reduce((a, s) => a + s.fetched, 0);
            const kept = data.signals.filter((s) => s.sourceType === k).length;
            const inTheme = data.signals.filter((s) => s.sourceType === k && s.themeId).length;
            const max = Math.max(1, ...Object.keys(SOURCE_TYPES).map((t) => data.sourceStats.filter((s) => s.sourceType === t).reduce((a, s) => a + s.fetched, 0)));
            return (
              <tr key={k} className="border-t border-line">
                <td className="py-1.5">{label}</td>
                <td>
                  <div className="relative h-2.5 rounded bg-secondary" style={{ width: `${(fetched / max) * 100}%` }}>
                    <div className="absolute inset-y-0 left-0 rounded bg-sky-500/60" style={{ width: `${fetched ? (kept / fetched) * 100 : 0}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded bg-gold" style={{ width: `${fetched ? (inTheme / fetched) * 100 : 0}%` }} />
                  </div>
                </td>
                <td className="num text-right">{fetched}</td><td className="num text-right">{kept}</td><td className="num text-right">{inTheme}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-muted-foreground">Grey = fetched, blue = kept by the screen, gold = used as theme evidence. Signals outside themes remain searchable in the Signals tab and via Ask the radar.</p>

      <H>Pipeline</H>
      <ol className="list-decimal space-y-1 pl-5">
        <li><b>Collect</b> the last {data.windowDays} days from {data.sourceStats.length} feeds across six signal types. Each sector&apos;s sources are one config entry.</li>
        <li><b>Screen</b> every item with {data.model.classify}: keep concrete new developments; drop routine corporate news, opinion and toy projects; tag sectors and write a one-line &ldquo;what is new&rdquo;.</li>
        <li><b>Group</b> signals into specific developments per sector with {data.model.synthesise}: up to 8 themes per sector, one development per theme, typed as technology, policy or market. A second pass then offers every signal not yet cited to the sector&apos;s themes, so each theme&apos;s evidence reflects all matching signals; themes left with fewer than two signals are dropped unless their one signal is top-rated for novelty. It drafts the sector implication, exposed companies with the concrete mechanism and losers as well as winners, what would confirm or falsify it, and the key phrases used for measurement.</li>
        <li><b>Measure in code</b> for each development: research momentum (arXiv paper rate, last 90 days vs the prior 365), patent activity (EPO, when enabled), and mainstream crowding. Signal IDs the model invents are dropped; company links are checked against the evidence text and labelled <i>direct</i> or <i>inferred</i>.</li>
        <li><b>Audit the measurement:</b> for each theme, about 20 sampled arXiv titles and 20 news headlines are judged on-topic or not by the model; the share on-topic scales the monthly counts in the 12-month research-vs-mainstream chart, and the samples are shown so an analyst can check what was counted.</li>
        <li><b>Score and label</b>, then publish one JSON snapshot that the dashboard reads, so browsing never depends on a live data API.</li>
        <li><b>Run daily:</b> a scheduled GitHub Action reruns the whole pipeline each morning (or on demand) and commits the new snapshot, which redeploys the site.</li>
        <li><b>Ask the radar</b> is the one live feature: a question is answered by {data.model.classify} using only the current snapshot&apos;s themes and signals, with every claim linked to its source, under a daily cap.</li>
      </ol>

      <H>Signal types and why they lead the mainstream</H>
      <table className="w-full text-[12px]">
        <tbody>
          {([
            ["research", "arXiv preprints (chip architecture, emerging tech, distributed systems, robotics, materials, applied physics, energy systems, quantitative biology)", "Technical results often precede commercial adoption, but our backtest shows big-company announcements can reach mainstream news before papers pile up, so research momentum is used as an acceleration and confirmation signal rather than the earliest one (see Validation)."],
            ["developer", "GitHub repositories created in the window with fast star growth; Hugging Face trending models", "Developer adoption is early and hard to fake at scale (but hype-prone)."],
            ["trade", "Specialist trade press and company technical blogs, including Asian and EM outlets: TheElec (Korea), DIGITIMES (Taiwan), CnEVPost, TechNode and Pandaily (China), Inc42 and MediaNama (India), LatamList, Rest of World, plus Semiconductor Engineering, EE Times, Energy-Storage.news, BioPharma Dive and others", "Insiders report supply-chain, pricing and product changes before general media."],
            ["clinical", "New ClinicalTrials.gov registrations for high-interest modalities", "Trial registrations reveal pipeline strategy years before approvals."],
            ["community", "Hacker News stories with traction", "Practitioner discussion flags technical shifts early."],
            ["consumer", "Apple top-free charts in India, Brazil, Indonesia and Korea (only apps released in the last year, i.e. new entrants); Product Hunt; consumer and retail trade press", "Demand-side evidence of new consumer behaviour in EM, not just US launches."],
          ] as const).map(([t, what, why]) => (
            <tr key={t} className="border-b border-line align-top">
              <td className="w-44 py-2"><TypeBadge type={t} /></td><td className="py-2 pr-3">{what}</td><td className="py-2 text-muted-foreground">{why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-muted-foreground">
        <b>Patents</b> are a confirmation signal, not an early one: applications publish about 18 months after filing. They are used to add momentum and to turn
        an inferred company link into a direct one when the company is a named applicant. {data.patentsEnabled ? "EPO Open Patent Services was enabled for this run." : "The EPO Open Patent Services adapter is built but credentials were not set for this run."}
        <br /><b>Mainstream outlets are never used as evidence</b>; they are only used to measure crowding.
      </p>

      <H>Scoring (all in code)</H>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[10px] uppercase text-muted-foreground"><tr><th className="py-1">Component</th><th>Weight</th><th>Definition</th></tr></thead>
        <tbody>
          {[
            ["Momentum", "30", "arXiv paper rate over the last 90 days ÷ rate over the prior 365 days, on the theme's key phrases within the sector's arXiv categories, divided by arXiv's own growth. Credited only with at least 3 recent papers; otherwise shown as n/a and its weight is redistributed across the other components rather than guessed. If the drafted phrases match no papers, the model is asked once for standard terminology and the count is redone. Rising EPO patent filings add a little."],
            ["Corroboration", "25", "Independent source types supporting the theme: 1 → 25%, 2 → 60%, 3+ → 100%. Guards against hype from a single channel."],
            ["Materiality", "20", "Coverage-list (EM-weighted) companies linked: direct link = 1, inferred = 0.5, capped at 3."],
            ["Novelty", "15", "How little prior-year research exists: none → 100%, under 5 papers → 80%, scaling down to 20% for established topics."],
            ["Breadth", "10", "Number of signals in this run, capped at 6. (Becomes persistence, weeks with activity, once runs are stored over time.)"],
          ].map(([c, w, d]) => (
            <tr key={c} className="border-t border-line align-top"><td className="w-32 py-1.5 font-medium">{c}</td><td className="num w-16">{w}</td><td className="py-1.5 text-muted-foreground">{d}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2">
        The weighted <b>signal score</b> is then multiplied by a visible <b>crowding multiplier</b> from mainstream coverage over 90 days:
        0 major-outlet articles → 1.0, 1–2 → 0.85, 3–5 → 0.6, 6–10 → 0.4, more → 0.3 (also capped at 0.85 above 40 total articles and 0.6 above 80).
        The penalty is deliberately strong because the brief is to get ahead of mainstream coverage; crowded themes stay visible, labelled, and sortable, just lower.
        If the coverage check itself fails, a neutral 0.75 is used. Weights are starting assumptions to be tuned by backtest.
      </p>

      <H>Status labels</H>
      <p className="mb-2 text-[12px] text-muted-foreground">Rules are checked in this order and the first match wins (a theme that is both accelerating and widely covered is labelled Crowding).</p>
      <ul className="space-y-1.5">
        {([
          ["Crowding", "6+ major-outlet articles or 80+ total in 90 days: probably already known to the market."],
          ["Accelerating", "Research rate at least 1.8× the prior year, with 5+ recent papers."],
          ["New", "Recent research activity with almost none (≤ 2 papers) in the prior year."],
          ["Broadening", "Spreading across 3+ independent source types."],
          ["Emerging", "Seen in 2+ non-research source types (e.g. trade press and app charts) with no research footprint and no major coverage: typical of consumer and market shifts."],
          ["Fading", "Research rate below 0.7× an established prior-year base."],
          ["Watch", "Not enough measurable evidence yet to classify."],
        ] as const).map(([s, d]) => <li key={s} className="flex gap-3"><span className="w-28 shrink-0"><StatusBadge status={s} /></span><span className="text-muted-foreground">{d}</span></li>)}
      </ul>

      <H>Worked example: why momentum and crowding are measured separately</H>
      <p>
        High-bandwidth flash (HBF), a NAND-based memory tier for AI inference, is a development the pipeline surfaced on its own. Measured on 24 December 2026:
        <b> 23 arXiv papers in the last 90 days against 16 in the whole prior year</b> (about 5× the rate after adjusting for arXiv&apos;s own growth), <b>13 EPO patent
        publications in the last 12 months against 6 the year before</b> with Sandisk the top applicant, and almost no major-outlet coverage: quiet and accelerating.
        By contrast, humanoid robots show rising research but saturated mainstream coverage: real, but crowded.
      </p>
      <p className="mt-2 text-muted-foreground">
        According to the companies&apos; public announcements, SK hynix and Sandisk began standardising HBF in August 2025, before the first arXiv papers appeared.
        Large-company announcements like this reach major outlets within hours, so they are not an early signal in themselves; the edge lies in sources mainstream media rarely covers: smaller suppliers, local-language filings and standards bodies (roadmap). It also showed that &ldquo;new&rdquo; and
        &ldquo;accelerating&rdquo; are different alerts, and the tool records the first major-outlet mention, not just the recent count. Draft implication: positive for
        SK hynix and Sandisk, with Samsung and Micron exposed as competing memory suppliers; falsified if no accelerator vendor commits to shipping it.
      </p>

      <H>Scaling to more sectors</H>
      <p>
        Sectors are configuration, not code. Each entry in <code className="text-gold">src/config/sectors.ts</code> holds the scope (which also guides the classifier),
        arXiv categories, search terms, feeds, app-store countries and the company coverage list. Adding Materials or Financials is one entry; collection, measurement,
        scoring, filters and the company view pick it up. Theming runs per sector, so cost grows linearly. Current: {SECTORS.map((s) => s.name).join(", ")}.
      </p>

      <H>Limitations and risks</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Low precision is expected.</b> Even good statistical early-warning systems are wrong most of the time (a 2026 study on AI research topics: 27% precision, 63% recall). This is a triage list for analysts, not a buy list.</li>
        <li><b>LLM drafting errors.</b> Groupings, implications and company links can be wrong. Mitigations: cited evidence, invented IDs dropped, direct vs inferred labels, falsifiers, and analyst review.</li>
        <li><b>Momentum depends on key phrases.</b> A theme with unusual wording, or one invisible to arXiv (e.g. glass-core substrates, consumer trends), shows momentum as n/a; its weight moves to the other components, so it is ranked on corroboration, materiality and novelty instead.</li>
        <li><b>Health momentum is under-measured.</b> Biomedical research is published mostly in journals rather than on arXiv, so many health themes show momentum as n/a and land in Watch even when real. Adding a journal source (OpenAlex or Europe PMC) is the fix on the roadmap.</li>
        <li><b>Research collection is recent-heavy.</b> Signals come from the newest ~200 arXiv papers per sector, which covers only the last few days for busy categories; trade press covers the full window. Momentum and the 12-month timelines count the full history, so the measures are not affected.</li>
        <li><b>English and US bias.</b> China, Taiwan and Korea are most of the EM index, but local-language filings, patents and press are not yet covered beyond a few English-language Asian outlets.</li>
        <li><b>Crowding is a proxy,</b> and its current provider (Google News RSS) restricts automated use, so it is a prototype-only stand-in. GDELT is the intended replacement (it timed out when tested). A theme can also be priced in before news volume shows it.</li>
        <li><b>Hype and PR.</b> Stars, upvotes and vendor blogs can be gamed; preprints are not peer-reviewed. Corroboration across independent types is the main guard.</li>
        <li><b>No history store yet.</b> The pipeline runs daily, but each run regenerates its themes, so a theme&apos;s name and identity can change between runs. Persistence, true first-seen dates and app-chart rank changes need stored history and stable theme identity (roadmap).</li>
        <li><b>Ask the radar</b> only knows the current snapshot, can misread or over-summarise like any LLM, and is capped per day to protect the API budget. Its citations are there to be checked.</li>
        <li><b>Single model provider.</b> All LLM steps use {data.model.classify} via OpenRouter; a provider outage or model change affects screening quality. The model is one configuration value.</li>
        <li><b>Prompt injection.</b> Collected text is treated as data; the model has no tools or actions and must return a fixed JSON format.</li>
        <li><b>Licensing.</b> The tool stores links and its own summaries, not full text; source terms need legal review before internal rollout.</li>
      </ul>

      <H>Trade-offs made</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Precision over recall:</b> the screen kept {keptPct}% of items this run ({data.signals.length} of {fetchedAll.toLocaleString()}) to keep the list readable.</li>
        <li><b>Watchlist-style themes over open discovery:</b> themes come from grouping collected items, not from unsupervised burst detection, which would find more but noisier topics.</li>
        <li>{sameModel
          ? <><b>One fast, cheap model for every step:</b> {data.model.classify}. A larger reasoning model was tested for theme synthesis but took over ten minutes per call; the fast model with stricter prompts and code-side checks gave better throughput. A full run costs a few US cents.</>
          : <><b>Cheap model for screening ({data.model.classify}), stronger model for synthesis ({data.model.synthesise}).</b></>}</li>
        <li><b>Daily snapshot over a live backend:</b> reliable and fast for reviewers, refreshed each morning, at the cost of intraday freshness and shared analyst notes.</li>
        <li><b>Per-sector theming:</b> scales linearly but can split cross-sector themes (data-centre power appears under both semis and energy).</li>
      </ul>

      <H>How it improves over time</H>
      <ol className="list-decimal space-y-1 pl-5">
        <li><b>Store history with stable themes:</b> the daily run writes to a database (e.g. Supabase/Postgres) and each run sees the previous themes, reusing their identity when it is the same development. That enables persistence, first-seen dates, week-on-week momentum and &ldquo;new this week&rdquo; alerts.</li>
        <li><b>Deep-research enrichment:</b> for the top themes, a web research agent (e.g. Perplexity) looks for announcements from smaller suppliers, local-language filings and standards bodies (e.g. JEDEC, Open Compute Project), the earliest mainstream mention and counter-evidence, shown separately from the code-measured numbers.</li>
        <li><b>Better measurement sources:</b> GDELT (multilingual, licensed) for crowding instead of Google News; OpenAlex or Lens for research and patents beyond arXiv, including author affiliations as direct company links.</li>
        <li><b>Analyst feedback loop:</b> PMs mark themes useful / noise / already known; verdicts re-weight sources and thresholds and are reported as a hit rate.</li>
        <li><b>Backtest:</b> replay about 20 themes that later went mainstream and 20 that faded, using only data dated before each cut-off; report lead time over first mainstream mention, top-20 precision and false-positive rate.</li>
        <li><b>Discovery lane:</b> burst detection (e.g. Kleinberg) on phrases across all new items, kept only when they appear at two or more independent organisations, so the tool finds what it was not told to look for.</li>
        <li><b>Close the EM gap:</b> exchange filings (DART, TWSE, HKEX, NSE), CNIPA/KIPO patents, and local-language trade press, with translation.</li>
        <li><b>Portfolio link:</b> join company links to holdings and watchlists, with alerts when a held name gets a new negative or crowding theme.</li>
      </ol>

      <H>Source health (this run)</H>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[10px] uppercase text-muted-foreground"><tr><th className="py-1">Feed</th><th>Type</th><th className="text-right">Fetched</th><th className="text-right">Kept</th><th className="pl-3">Status</th></tr></thead>
        <tbody>
          {data.sourceStats.map((s, i) => (
            <tr key={i} className="border-t border-line">
              <td className="py-1">{s.source}</td><td className="text-muted-foreground">{SOURCE_TYPES[s.sourceType]}</td>
              <td className="num text-right">{s.fetched}</td><td className="num text-right">{s.kept}</td>
              <td className={`pl-3 ${s.error ? "text-down" : "text-muted-foreground"}`}>{s.error ?? "ok"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {failing.length > 0 && <p className="mt-2 text-[11px] text-muted-foreground">{failing.length} feed(s) failed this run; the pipeline continues without them.</p>}
    </div>
  );
}
