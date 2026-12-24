# Signal Radar

A tool for an investment team to spot important innovations across sectors **before mainstream media covers them**. Each development is linked to sectors and listed companies, with the likely implications.

## Design principle

**Code counts and ranks; the LLM names, groups and drafts; the analyst decides.** LLMs alone do poorly at spotting weak signals. So every number on a theme is computed in code from dated, linked evidence: momentum, patents, crowding and the score. The model drafts implications as hypotheses that could be proven wrong.

## What it does

1. **Collects** the last 14 days from about 60 free, non-mainstream feeds across six signal types:
   - research (arXiv)
   - developer adoption (GitHub, Hugging Face)
   - trade press and technical blogs, including EM and Asian outlets (TheElec, DIGITIMES, CnEVPost, TechNode, Inc42, LatamList and others)
   - clinical trials (ClinicalTrials.gov)
   - tech community (Hacker News)
   - consumer demand: new entrants in Apple's top charts for India, Brazil, Indonesia and Korea, plus Product Hunt
2. **Screens** each item with an LLM and keeps only concrete new developments.
3. **Groups** signals into specific developments for each sector. The LLM drafts the sector implication, the exposed companies, what would confirm or falsify the theme, and key technical phrases.
4. **Measures in code:**
   - **research momentum:** arXiv paper rate over the last 90 days vs the prior 365
   - **patent activity:** EPO Open Patent Services, when credentials are set
   - **mainstream crowding**
   - **company links:** labelled *direct* when the company is named in the evidence or is a patent applicant, and *inferred* otherwise
5. **Scores and labels** each theme:
   - **score:** momentum 30, corroboration 25, materiality 20, novelty 15, breadth 10, multiplied by a crowding factor
   - **status:** New, Accelerating, Broadening, Crowding, Fading or Watch

The dashboard has four tabs:
- **Themes:** a radar chart, a ranked list, and a detail view with the measured evidence, score breakdown, companies, confirm/falsify points and sources.
- **Signals:** a filterable feed of every kept signal.
- **Companies:** exposure across all themes for each company.
- **Method & limits:** methodology, limitations, risks, trade-offs, roadmap and source health.

## Adding a sector

Sectors are configuration. To add one, add an entry to [`src/config/sectors.ts`](src/config/sectors.ts) with its scope, arXiv categories, search terms, RSS feeds and company coverage list. The pipeline and UI pick it up automatically.

## Running it

```bash
npm install
echo "OPENROUTER_API_KEY=..." > .env.local   # optional: GH_PAT=... (GitHub limits), EPO_KEY=... EPO_SECRET=... (patents)
npm run pipeline    # ~5 min (arXiv allows 1 request / 3 s), writes data/signals.json
npm run dev         # http://localhost:3000
```

Models are set through the `CLASSIFY_MODEL` and `SYNTH_MODEL` environment variables. The defaults are Claude Haiku 5.5 for screening and Claude Sonnet 5.5 for synthesis, both via OpenRouter. A full run costs well under a dollar.

## Stack

Next.js 16, Tailwind 4, AG Grid Community, ECharts, fast-xml-parser, and OpenRouter. The dashboard is a static page that reads the latest `data/signals.json` snapshot, so it never depends on a live API while someone is viewing it.

## Key limitations

- This is a triage list, not a prediction tool. Most flags won't matter, which is also true of good statistical early-warning systems.
- The LLM drafts the themes, implications and company links, so an analyst needs to review them. The numbers come from code.
- English and US sources dominate, and local-language EM filings, patents and press are a gap.
- The crowding check uses Google News RSS, whose terms restrict automated use, so it's a stand-in for the prototype only. GDELT is the planned replacement.
- Each run is a snapshot. Scheduling and storing runs, for example GitHub Actions writing to Supabase, is the first roadmap item.

The full discussion is in the **Method & limits** tab.
