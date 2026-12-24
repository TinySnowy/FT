# Signal Radar

A tool that helps an emerging-markets equity team spot important innovations across sectors **before mainstream media covers them**. It links each development to sectors and listed companies and sets out the likely implications.

## Design principle

**Code counts and ranks; the LLM names, groups and drafts; the analyst decides.** LLMs alone do poorly at spotting weak signals. So every number on a theme is computed in code from dated, linked evidence: momentum, patents, crowding, the score and the status. The model screens items, groups them into themes, and drafts implications as hypotheses that each state what would prove them wrong.

## Pipeline (`npm run pipeline`, then `npm run timeline`)

1. **Collect** a rolling 30 days from about 66 free, non-mainstream feeds across six signal types:
   - research: arXiv
   - developer adoption: GitHub, Hugging Face
   - trade press and technical blogs, including Asian and EM outlets (TheElec, DIGITIMES, CnEVPost, TechNode, Inc42, LatamList and others)
   - clinical trials: ClinicalTrials.gov
   - tech community: Hacker News
   - consumer demand: new entrants in Apple's top charts for India, Brazil, Indonesia and Korea, plus Product Hunt
2. **Screen** each item with DeepSeek V4 Flash, in batches with JSON repair and split-retry so no item is silently lost. The screen keeps concrete new developments, tags sectors, and scores novelty and relevance (calibrated so most items land at 2–3).
3. **Group** signals into up to 8 themes per sector. Each theme is one development, typed as technology, policy or market, with exposed companies and the mechanism of impact, losers as well as winners, plus confirm/falsify statements and key phrases. A second pass assigns leftover signals to themes. Themes with fewer than two signals are dropped unless their one signal is top-rated for novelty.
4. **Measure in code:**
   - **research momentum:** arXiv rate over the last 90 days vs the prior 365, within the sector's categories, adjusted for arXiv's own growth
   - **patents:** EPO Open Patent Services
   - **mainstream crowding:** total and major-outlet articles over 90 days, plus the date of the first major mention
   - **company links:** labelled *direct* (named in the evidence or a patent applicant) or *inferred*
   - **phrase repair:** if a theme's phrases match zero papers, the model is asked once for standard terms and the count is redone
5. **Score and label:**
   - **score:** momentum 30, corroboration 25, materiality 20, novelty 15, breadth 10. When momentum can't be measured, its weight is spread across the other components. The total is multiplied by a crowding factor.
   - **status:** New, Accelerating, Emerging, Broadening, Crowding, Fading or Watch
6. **Timelines:** 12 months of monthly research and mainstream counts per theme. An LLM audits sampled titles, so counts are precision-adjusted and the samples are shown. A 24-month backtest covers five known developments.

## Dashboard

- **Overview:** run summary, early-and-strong themes, notable standalone signals, evidence vs mainstream attention, company exposure.
- **Themes:** detail per theme with its research-vs-mainstream chart, measured evidence, score breakdown, companies and sources.
- **Ask the radar:** plain-English questions answered only from the current snapshot, with citations. One capped API call per question.
- **Signals, Companies, Validation** (backtest) and **Method & limits.**

## Daily refresh

`.github/workflows/daily.yml` runs the full pipeline each morning (06:17 SGT) or on demand, then commits the new snapshot, which redeploys the site. It needs these repository secrets: `OPENROUTER_API_KEY`, `GH_PAT`, `EPO_KEY`, `EPO_SECRET`.

## Running locally

```bash
npm install
# .env.local: OPENROUTER_API_KEY=...  GH_PAT=...  EPO_KEY=...  EPO_SECRET=...
TIMELINE_PART=backtest npm run timeline   # ~4 min
npm run pipeline                           # ~7 min, writes data/signals.json
TIMELINE_PART=themes npm run timeline     # ~10-20 min (arXiv allows 1 request / 3 s)
npm run dev
```

To add a sector, add one entry to [`src/config/sectors.ts`](src/config/sectors.ts) (scope, arXiv categories, search terms, feeds, company coverage list). The rest of the pipeline and the UI pick it up.

## Key findings and limitations

- **Backtest:** research did *not* reliably lead mainstream coverage. For company-driven technologies, the announcement reached major outlets first. So arXiv momentum is used as an acceleration and confirmation signal, while early detection relies on trade press and developer activity.
- This is a triage list, not a prediction tool. Most flags won't matter.
- The LLM drafts themes, implications and company links, so an analyst needs to review them.
- English and US sources dominate, and local-language EM sources are the main gap. Health momentum is under-measured because biomedical research is published in journals rather than on arXiv.
- The crowding check uses Google News RSS, whose terms restrict automated use, so it's a stand-in for the prototype only. GDELT is the planned replacement.
- Themes are regenerated on every run. Stable theme identity and stored history are on the roadmap.

The full discussion is in the **Method & limits** tab.

## Stack

Next.js 16, Tailwind 4, shadcn/ui, AG Grid Community, ECharts, fast-xml-parser, DeepSeek via OpenRouter, EPO OPS, GitHub Actions and Vercel.
