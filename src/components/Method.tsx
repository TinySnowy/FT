import { SECTORS, SOURCE_TYPES } from "@/config/sectors";
import type { Dataset } from "@/lib/types";
import { StatusBadge, TypeBadge } from "./ui";

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mt-7 mb-2 text-[11px] font-semibold uppercase tracking-wider text-accent">{children}</h3>;

export default function Method({ data }: { data: Dataset }) {
  const failing = data.sourceStats.filter((s) => s.error);
  return (
    <div className="mx-auto max-w-4xl p-6 text-[13px] leading-relaxed">
      <h2 className="text-lg font-semibold">How it works, limitations and roadmap</h2>

      <div className="mt-3 border-l-2 border-accent bg-panel-2/40 px-4 py-3">
        <p className="font-medium">Design principle: <span className="text-accent">code counts and ranks; the LLM names, groups and drafts; the analyst decides.</span></p>
        <p className="mt-1 text-muted">
          LLMs are poor at spotting weak signals on their own (a 2026 benchmark put seven LLM systems at 4–10% F1 on weak-signal prediction),
          so this is a <b>triage radar</b>, not a trend predictor. Every number on a theme (momentum, patents, crowding, the score) is computed in code from dated, linked evidence.
          The model only screens items, names and groups developments, and drafts implications as falsifiable hypotheses.
        </p>
      </div>

      <H>Pipeline</H>
      <ol className="list-decimal space-y-1 pl-5">
        <li><b>Collect</b> the last {data.windowDays} days from {data.sourceStats.length} feeds across six signal types. Each sector&apos;s sources are one config entry.</li>
        <li><b>Screen</b> every item with {data.model.classify}: keep concrete new developments; drop routine corporate news, opinion and toy projects; tag sectors and write a one-line &ldquo;what is new&rdquo;.</li>
        <li><b>Group</b> signals into specific developments per sector with {data.model.synthesise}, which also drafts the sector implication, exposed companies (from an EM-weighted coverage list), what would confirm or falsify it, and the key technical phrases used for measurement.</li>
        <li><b>Measure in code</b> for each development: research momentum (arXiv paper rate, last 90 days vs the prior 365), patent activity (EPO, when enabled), and mainstream crowding. Signal IDs the model invents are dropped; company links are checked against the evidence text and labelled <i>direct</i> or <i>inferred</i>.</li>
        <li><b>Score and label</b>, then publish one static JSON snapshot that the dashboard reads, so the page never depends on a live API.</li>
      </ol>

      <H>Signal types and why they lead the mainstream</H>
      <table className="w-full text-[12px]">
        <tbody>
          {([
            ["research", "arXiv preprints (chip architecture, emerging tech, distributed systems, robotics, materials, applied physics, energy systems, quantitative biology)", "Technical results typically appear 6–24 months before commercial news. Also the basis of the momentum measure."],
            ["developer", "GitHub repositories created in the window with fast star growth; Hugging Face trending models", "Developer adoption is early and hard to fake at scale (but hype-prone)."],
            ["trade", "Specialist trade press and company technical blogs, including Asian and EM outlets: TheElec (Korea), DIGITIMES (Taiwan), CnEVPost, TechNode and Pandaily (China), Inc42 and MediaNama (India), LatamList, Rest of World, plus Semiconductor Engineering, EE Times, Energy-Storage.news, BioPharma Dive and others", "Insiders report supply-chain, pricing and product changes before general media."],
            ["clinical", "New ClinicalTrials.gov registrations for high-interest modalities", "Trial registrations reveal pipeline strategy years before approvals."],
            ["community", "Hacker News stories with traction", "Practitioner discussion flags technical shifts early."],
            ["consumer", "Apple top-free charts in India, Brazil, Indonesia and Korea (only apps released in the last year, i.e. new entrants); Product Hunt; consumer and retail trade press", "Demand-side evidence of new consumer behaviour in EM, not just US launches."],
          ] as const).map(([t, what, why]) => (
            <tr key={t} className="border-b border-line align-top">
              <td className="w-44 py-2"><TypeBadge type={t} /></td><td className="py-2 pr-3">{what}</td><td className="py-2 text-muted">{why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-muted">
        <b>Patents</b> are a confirmation signal, not an early one: applications publish about 18 months after filing. They are used to add momentum and to turn
        an inferred company link into a direct one when the company is a named applicant. {data.patentsEnabled ? "EPO Open Patent Services was enabled for this run." : "The EPO Open Patent Services adapter is built but credentials were not set for this run."}
        <br /><b>Mainstream outlets are never used as evidence</b>; they are only used to measure crowding.
      </p>

      <H>Scoring (all in code)</H>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[10px] uppercase text-muted"><tr><th className="py-1">Component</th><th>Weight</th><th>Definition</th></tr></thead>
        <tbody>
          {[
            ["Momentum", "30", "arXiv paper rate over the last 90 days ÷ rate over the prior 365 days, on the theme's key phrases; credited only when there are at least 3 recent papers. Rising patent filings add a little."],
            ["Corroboration", "25", "Independent source types supporting the theme: 1 → 25%, 2 → 60%, 3+ → 100%. Guards against hype from a single channel."],
            ["Materiality", "20", "Coverage-list (EM-weighted) companies linked: direct link = 1, inferred = 0.5, capped at 3."],
            ["Novelty", "15", "How little prior-year research exists: none → 100%, under 5 papers → 80%, scaling down to 20% for established topics."],
            ["Breadth", "10", "Number of signals in this run, capped at 6. (Becomes persistence, weeks with activity, once runs are stored over time.)"],
          ].map(([c, w, d]) => (
            <tr key={c} className="border-t border-line align-top"><td className="w-32 py-1.5 font-medium">{c}</td><td className="num w-16">{w}</td><td className="py-1.5 text-muted">{d}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2">
        The weighted <b>signal score</b> is then multiplied by a visible <b>crowding multiplier</b> from mainstream coverage over 90 days:
        0 major-outlet articles → 1.0, 1–2 → 0.85, 3–5 → 0.6, 6–10 → 0.4, more → 0.25 (also capped at 0.85 above 40 total articles and 0.6 above 80).
        Weights are starting assumptions to be tuned by backtest.
      </p>

      <H>Status labels</H>
      <ul className="space-y-1.5">
        {([
          ["Crowding", "6+ major-outlet articles or 80+ total in 90 days: probably already known to the market."],
          ["Accelerating", "Research rate at least 1.8× the prior year, with 5+ recent papers."],
          ["New", "Recent research activity with almost none (≤ 2 papers) in the prior year."],
          ["Broadening", "Spreading across 3+ independent source types."],
          ["Fading", "Research rate below 0.7× an established prior-year base."],
          ["Watch", "Not enough measurable evidence yet to classify."],
        ] as const).map(([s, d]) => <li key={s} className="flex gap-3"><span className="w-28 shrink-0"><StatusBadge status={s} /></span><span className="text-muted">{d}</span></li>)}
      </ul>

      <H>Worked example: why momentum and crowding are measured separately</H>
      <p>
        High-bandwidth flash (HBF), a NAND-based memory tier for AI inference, illustrates the method. In a manual test on 24 December 2026, arXiv abstracts
        mentioning it rose to 26 in the last 90 days against 15 in the whole prior year (about 7× the rate), while major outlets had almost no coverage in that window:
        quiet and accelerating. By contrast, &ldquo;humanoid robot&rdquo; papers rose about 2.2× but mainstream coverage was saturated: real, but crowded.
      </p>
      <p className="mt-2 text-muted">
        The HBF timeline also shaped the design: SK hynix and Sandisk announced a standardisation effort (Aug 2025) before the first arXiv paper (Jan 2026),
        and Bloomberg covered it in Feb 2026. So company and standards announcements must be a source, &ldquo;new&rdquo; and &ldquo;accelerating&rdquo; are different alerts,
        and the tool should store the <i>first</i> mainstream mention, not just the recent count. Draft implication: positive for SK hynix (direct: co-author of the specification),
        inferred for Samsung (competing memory supplier); falsified if no accelerator vendor commits to shipping it.
      </p>

      <H>Scaling to more sectors</H>
      <p>
        Sectors are configuration, not code. Each entry in <code className="text-accent">src/config/sectors.ts</code> holds the scope (which also guides the classifier),
        arXiv categories, search terms, feeds, app-store countries and the company coverage list. Adding Materials or Financials is one entry; collection, measurement,
        scoring, filters and the company view pick it up. Theming runs per sector, so cost grows linearly. Current: {SECTORS.map((s) => s.name).join(", ")}.
      </p>

      <H>Limitations and risks</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Low precision is expected.</b> Even good statistical early-warning systems are wrong most of the time (a 2026 study on AI research topics: 27% precision, 63% recall). This is a triage list for analysts, not a buy list.</li>
        <li><b>LLM drafting errors.</b> Groupings, implications and company links can be wrong. Mitigations: cited evidence, invented IDs dropped, direct vs inferred labels, falsifiers, and analyst review.</li>
        <li><b>Momentum depends on key phrases.</b> A theme with unusual wording, or one invisible to arXiv (e.g. glass-core substrates, consumer trends), gets a neutral momentum score rather than a measured one.</li>
        <li><b>English and US bias.</b> China, Taiwan and Korea are most of the EM index, but local-language filings, patents and press are not yet covered beyond a few English-language Asian outlets.</li>
        <li><b>Crowding is a proxy,</b> and its current provider (Google News RSS) restricts automated use, so it is a prototype-only stand-in. GDELT is the intended replacement (it timed out when tested). A theme can also be priced in before news volume shows it.</li>
        <li><b>Hype and PR.</b> Stars, upvotes and vendor blogs can be gamed; preprints are not peer-reviewed. Corroboration across independent types is the main guard.</li>
        <li><b>Snapshot only.</b> Without stored history, persistence and true first-seen dates cannot be measured yet; app-chart signals have no baseline.</li>
        <li><b>Prompt injection.</b> Collected text is treated as data; the model has no tools or actions and must return a fixed JSON format.</li>
        <li><b>Licensing.</b> The tool stores links and its own summaries, not full text; source terms need legal review before internal rollout.</li>
      </ul>

      <H>Trade-offs made</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Precision over recall:</b> the screen keeps roughly 40% of items to keep the list readable.</li>
        <li><b>Watchlist-style themes over open discovery:</b> themes come from grouping collected items, not from unsupervised burst detection, which would find more but noisier topics.</li>
        <li><b>Cheap model for screening, stronger model for synthesis:</b> a full run takes a few minutes and costs well under a dollar.</li>
        <li><b>Static snapshot over a live backend:</b> reliable and fast for reviewers, at the cost of freshness and shared analyst notes.</li>
        <li><b>Per-sector theming:</b> scales linearly but can split cross-sector themes (data-centre power appears under both semis and energy).</li>
      </ul>

      <H>How it improves over time</H>
      <ol className="list-decimal space-y-1 pl-5">
        <li><b>Schedule and store:</b> a daily GitHub Action runs the pipeline and writes to a database (e.g. Supabase/Postgres). History enables persistence, first-seen dates, week-on-week momentum and &ldquo;new this week&rdquo; alerts.</li>
        <li><b>Analyst feedback loop:</b> PMs mark themes useful / noise / already known; verdicts re-weight sources and thresholds and are reported as a hit rate.</li>
        <li><b>Backtest:</b> replay about 20 themes that later went mainstream and 20 that faded, using only data dated before each cut-off; report lead time over first mainstream mention, top-20 precision and false-positive rate.</li>
        <li><b>Discovery lane:</b> burst detection (e.g. Kleinberg) on phrases across all new items, kept only when they appear at two or more independent organisations, so the tool finds what it was not told to look for.</li>
        <li><b>Close the EM gap:</b> exchange filings (DART, TWSE, HKEX, NSE), CNIPA/KIPO patents, and local-language trade press, with translation.</li>
        <li><b>Portfolio link:</b> join company links to holdings and watchlists, with alerts when a held name gets a new negative or crowding theme.</li>
      </ol>

      <H>Source health (this run)</H>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[10px] uppercase text-muted"><tr><th className="py-1">Feed</th><th>Type</th><th className="text-right">Fetched</th><th className="text-right">Kept</th><th className="pl-3">Status</th></tr></thead>
        <tbody>
          {data.sourceStats.map((s, i) => (
            <tr key={i} className="border-t border-line">
              <td className="py-1">{s.source}</td><td className="text-muted">{SOURCE_TYPES[s.sourceType]}</td>
              <td className="num text-right">{s.fetched}</td><td className="num text-right">{s.kept}</td>
              <td className={`pl-3 ${s.error ? "text-down" : "text-muted"}`}>{s.error ?? "ok"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {failing.length > 0 && <p className="mt-2 text-[11px] text-muted">{failing.length} feed(s) failed this run; the pipeline continues without them.</p>}
    </div>
  );
}
