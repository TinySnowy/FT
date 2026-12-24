// Signal Radar pipeline: collect → classify → synthesise themes → mainstream check → score → data/signals.json
// Run: npm run pipeline   (reads OPENROUTER_API_KEY from .env.local)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { SECTORS, type SourceType } from "../src/config/sectors";
import type { CompanyLink, Dataset, RawItem, Signal, Status, Theme } from "../src/lib/types";
import { collectAll, dedupe } from "./collect";
import { arxivBaseline, crowding, momentum, patents, patentsEnabled, type Crowding, type Momentum, type Patents } from "./evidence";
import { readFileSync } from "node:fs";
import { CLASSIFY_MODEL, SYNTH_MODEL, llmJson } from "./llm";

const WINDOW_DAYS = Number(process.env.WINDOW_DAYS ?? 14);

async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

// ---------- 1. Classify each item ----------
const SECTOR_GUIDE = SECTORS.map((s) => `- ${s.id}: ${s.name}. ${s.scope}`).join("\n");

const CLASSIFY_SYSTEM = `You screen raw items for an emerging-markets equity investment team looking for early signals of innovation before mainstream media covers them.
Sectors:
${SECTOR_GUIDE}

For each item decide "keep": true only if it describes a concrete new development (technical result, new product or approach, adoption shift, clinical programme, supply-chain change, emerging consumer behaviour) that could plausibly matter to companies in these sectors within 1-5 years.
Set keep=false for: routine corporate news (earnings, hires, lawsuits), opinion without new information, generic tutorials or toy repos, incremental academic tweaks with no commercial angle, and items outside all sectors.
Return JSON: {"items":[{"id":"...","keep":true,"sectors":["semis"],"headline":"<=12 words, plain","whatIsNew":"one factual sentence: what is new and why it matters","novelty":1-5,"relevance":1-5}]}
novelty: 5 = genuinely new capability or first-of-kind; 1 = well known. relevance: 5 = directly moves revenue/costs/competitive position of listed companies; 1 = academic only.
Only use information in the item. Do not invent numbers or companies.`;

async function classify(items: RawItem[]): Promise<Signal[]> {
  const batches = chunk(items, 20);
  const results = await pool(batches, 5, async (batch, i) => {
    const user = batch
      .map((it) => `id: ${it.id}\nsource: ${it.source} (${it.sourceType})${it.metric ? `, ${it.metric}` : ""}\ntitle: ${it.title}\ntext: ${it.summary}`)
      .join("\n---\n");
    try {
      const out = await llmJson<{ items: any[] }>(CLASSIFY_MODEL, CLASSIFY_SYSTEM, user, 4000);
      process.stdout.write(`  classify batch ${i + 1}/${batches.length}\n`);
      const byId = new Map(batch.map((b) => [b.id, b]));
      return out.items
        .filter((o) => o.keep && byId.has(o.id))
        .map((o) => ({
          ...byId.get(o.id)!,
          sectors: (o.sectors ?? []).filter((s: string) => SECTORS.some((x) => x.id === s)),
          headline: String(o.headline ?? byId.get(o.id)!.title),
          whatIsNew: String(o.whatIsNew ?? ""),
          novelty: Number(o.novelty) || 1,
          relevance: Number(o.relevance) || 1,
        }))
        .filter((s) => s.sectors.length);
    } catch (e) {
      console.warn(`  classify batch ${i + 1} failed: ${(e as Error).message}`);
      return [];
    }
  });
  return results.flat();
}

// ---------- 2. Synthesise themes per sector ----------
type RawTheme = {
  name: string; sectors: string[]; summary: string; sectorImplication: string; signalIds: string[];
  companies: { name: string; ticker: string; impact: CompanyLink["impact"]; rationale: string }[];
  horizon: string; confidence: Theme["confidence"]; watchFor: string; falsifier: string;
  keyPhrases: string[]; newsQuery: string;
};

async function synthesise(sectorId: string, signals: Signal[]): Promise<RawTheme[]> {
  const sector = SECTORS.find((s) => s.id === sectorId)!;
  const universe = sector.companies.map((c) => `${c.name} (${c.ticker}, ${c.country})`).join("; ");
  const system = `You are a senior analyst on an emerging-markets equity team. Group screened early signals for the ${sector.name} sector into investment themes.
Rules:
- 3 to 6 themes. A theme should be a specific development (e.g. "Hybrid bonding moves into HBM stacks"), not a broad topic ("AI").
- Prefer themes supported by several signals and by different source types; a single-signal theme is allowed only if novelty is high.
- Use only the information in the signals. Do not invent numbers, dates, deals or facts.
- companies: 2-5 listed companies most exposed. Prefer this coverage universe: ${universe}. You may add another listed company if clearly more relevant. impact is positive, negative or mixed; rationale is one sentence on the mechanism (revenue, cost, share, substitution risk).
- sectorImplication: 1-2 sentences on what this means for the sector's economics or competitive structure.
- horizon: rough time to mainstream recognition or commercial impact, e.g. "6-18 months".
- confidence: low/medium/high based on evidence quality and corroboration.
- watchFor: the next observable that would confirm the theme.
- falsifier: the specific observation that would show the thesis is wrong.
- keyPhrases: 1-3 exact technical phrases (2-4 words, lower case) that research abstracts and patents about this development would contain, e.g. "high bandwidth flash", "hybrid bonding". Avoid generic words.
- newsQuery: 2-5 words to search mainstream news for this theme.
Return JSON: {"themes":[{"name","sectors":["${sectorId}"],"summary","sectorImplication","signalIds":[...],"companies":[{"name","ticker","impact","rationale"}],"horizon","confidence","watchFor","falsifier","keyPhrases":[...],"newsQuery"}]}`;
  const user = signals
    .map((s) => `${s.id} | ${s.sourceType} | ${s.source}${s.metric ? ` (${s.metric})` : ""} | novelty ${s.novelty} | ${s.headline}: ${s.whatIsNew}`)
    .join("\n");
  const out = await llmJson<{ themes: RawTheme[] }>(SYNTH_MODEL, system, user, 6000);
  return out.themes ?? [];
}

// ---------- 3. Status and scoring (all computed in code) ----------
// Weights follow the narrowed design: momentum 30, corroboration 25, materiality 20, novelty 15, breadth 10,
// then a visible crowding multiplier pushes already-mainstream themes down.
function crowdingMultiplier(c: Crowding): number {
  if (c.majorOutlets < 0) return 0.75;
  let m = c.majorOutlets === 0 ? 1 : c.majorOutlets <= 2 ? 0.85 : c.majorOutlets <= 5 ? 0.6 : c.majorOutlets <= 10 ? 0.4 : 0.25;
  if (c.hits >= 80) m = Math.min(m, 0.6);
  else if (c.hits >= 40) m = Math.min(m, 0.85);
  return m;
}

function score(sigs: Signal[], types: SourceType[], mo: Momentum | null, pat: Patents | null, companies: CompanyLink[], c: Crowding): Theme["scores"] {
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  // Momentum: paper-rate ratio, credited only with a minimum count; patent growth adds a little.
  let momentumS = 0.3; // neutral when the theme has no measurable research footprint
  if (mo && mo.recent90 >= 3) momentumS = mo.ratio == null ? 0.8 : clamp(Math.log2(Math.max(mo.ratio, 0.01)) / 2.5 + 0.2);
  else if (mo && mo.recent90 < 3 && mo.prior365 >= 5) momentumS = 0.1;
  if (pat && pat.recent12m >= 3) momentumS = clamp(momentumS + (pat.recent12m > pat.prior12m ? 0.1 : 0));
  const corroboration = types.length >= 3 ? 1 : types.length === 2 ? 0.6 : 0.25;
  const direct = companies.filter((x) => x.inUniverse && x.link === "direct").length;
  const inferred = companies.filter((x) => x.inUniverse && x.link === "inferred").length;
  const materiality = clamp((direct + 0.5 * inferred) / 3);
  const novelty = !mo || mo.recent90 + mo.prior365 === 0 ? 0.6 : mo.prior365 === 0 ? 1 : mo.prior365 < 5 ? 0.8 : mo.prior365 < 25 ? 0.55 : mo.prior365 < 100 ? 0.35 : 0.2;
  const breadth = clamp(sigs.length / 6);
  const base = Math.round(100 * (0.3 * momentumS + 0.25 * corroboration + 0.2 * materiality + 0.15 * novelty + 0.1 * breadth));
  const mult = crowdingMultiplier(c);
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return { momentum: r2(momentumS), corroboration: r2(corroboration), materiality: r2(materiality), novelty: r2(novelty), breadth: r2(breadth), base, crowdingMultiplier: mult, overall: Math.round(base * mult) };
}

function status(mo: Momentum | null, types: SourceType[], c: Crowding): { status: Status; reason: string } {
  if (c.majorOutlets >= 6 || c.hits >= 80) return { status: "Crowding", reason: `${c.majorOutlets} major-outlet articles, ${c.hits}${c.hits >= 100 ? "+" : ""} total in 90 days` };
  if (mo && mo.recent90 >= 5 && mo.ratio != null && mo.ratio >= 1.8) return { status: "Accelerating", reason: `research rate ${mo.ratio.toFixed(1)}x prior year (${mo.recent90} papers in 90 days)` };
  if (mo && mo.recent90 >= 1 && mo.prior365 <= 2) return { status: "New", reason: `${mo.recent90} papers in 90 days vs ${mo.prior365} in the prior year` };
  if (types.length >= 3) return { status: "Broadening", reason: `seen across ${types.length} independent source types` };
  if (mo && mo.prior365 >= 8 && mo.ratio != null && mo.ratio < 0.7) return { status: "Fading", reason: `research rate ${mo.ratio.toFixed(1)}x prior year` };
  return { status: "Watch", reason: mo ? `research rate ${mo.ratio == null ? "n/a" : mo.ratio.toFixed(1) + "x"}, ${types.length} source type(s)` : "no measurable research footprint yet" };
}

// A link is "direct" when the company (or an alias) is named in the evidence or is a patent applicant.
const GENERIC = /^(the|china|bank|group|global|delta|tata|sun|eli|dr\.?|boston|hon|quanta|saudi|reliance|hyundai)$/i;
function aliases(name: string): string[] {
  const parts = name.split(/[()]/).map((p) => p.trim()).filter(Boolean);
  const first = parts.length === 1 ? [parts[0].split(/\s+/)[0]] : []; // "Samsung Electronics" → "Samsung"
  return [...new Set([...parts, ...first])].filter((a) => a.length >= 3 && !GENERIC.test(a));
}
function linkType(name: string, evidence: string, applicants: string[]): "direct" | "inferred" {
  const hay = (evidence + " " + applicants.join(" ")).toLowerCase();
  return aliases(name).some((a) => new RegExp(`\\b${a.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(hay)) ? "direct" : "inferred";
}


// Code-side measurement of LLM-drafted themes; also used by --remeasure on an existing snapshot.
async function measure(rawThemes: RawTheme[], sigById: Map<string, Signal>, tickers: Set<string>): Promise<Theme[]> {
  await arxivBaseline();
  return pool(rawThemes, 4, async (t, i) => {
    const ids = (t.signalIds ?? []).filter((id) => sigById.has(id)); // drop hallucinated ids
    const sigs = ids.map((id) => sigById.get(id)!);
    const types = [...new Set(sigs.map((s) => s.sourceType))];
    const phrases = (t.keyPhrases ?? []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
    const [mo, pat, cr] = await Promise.all([momentum(phrases), patents(phrases), crowding(t.newsQuery || t.name)]);
    const evidence = sigs.map((s) => `${s.title} ${s.summary}`).join(" ");
    const companies: CompanyLink[] = (t.companies ?? []).map((c) => ({
      ...c, inUniverse: tickers.has(String(c.ticker).toUpperCase()), link: linkType(c.name, evidence, pat?.applicants ?? []),
    }));
    const id = slug(t.name);
    sigs.forEach((s) => (s.themeId ??= id));
    const st = status(mo, types, cr);
    process.stdout.write(`  ${i + 1}/${rawThemes.length} ${st.status.padEnd(12)} ${t.name.slice(0, 70)}\n`);
    return {
      id, name: t.name, sectors: t.sectors?.length ? t.sectors : [], summary: t.summary,
      sectorImplication: t.sectorImplication, signalIds: ids, sourceTypes: types, companies,
      horizon: t.horizon, confidence: t.confidence, watchFor: t.watchFor, falsifier: t.falsifier ?? "",
      keyPhrases: phrases, newsQuery: t.newsQuery, status: st.status, statusReason: st.reason,
      momentum: mo, patents: pat, crowding: cr, scores: score(sigs, types, mo, pat, companies, cr),
    };
  });
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

async function main() {
  const t0 = Date.now();
  console.log(`Collecting (last ${WINDOW_DAYS} days)...`);
  const collected = await collectAll(WINDOW_DAYS);
  const raw = dedupe(collected.flatMap((c) => c.items));
  console.log(`  ${raw.length} unique items from ${collected.length} feeds`);

  console.log("Classifying...");
  const signals = await classify(raw);
  console.log(`  kept ${signals.length}/${raw.length}`);

  console.log("Synthesising themes...");
  const bySector = SECTORS.map((s) => ({ id: s.id, sigs: signals.filter((x) => x.sectors.includes(s.id)) }));
  const rawThemes = (await pool(bySector, 5, async ({ id, sigs }) => {
    if (!sigs.length) return [];
    const top = [...sigs].sort((a, b) => b.novelty * b.relevance - a.novelty * a.relevance).slice(0, 90);
    try { return await synthesise(id, top); } catch (e) { console.warn(`  ${id} failed: ${(e as Error).message}`); return []; }
  })).flat();

  console.log(`Measuring ${rawThemes.length} themes (arXiv momentum${patentsEnabled() ? ", EPO patents" : ""}, crowding)...`);
  const sigById = new Map(signals.map((s) => [s.id, s]));
  const tickers = new Set(SECTORS.flatMap((s) => s.companies.map((c) => c.ticker.toUpperCase())));
  const themes = await measure(rawThemes, sigById, tickers);
  const kept = themes.filter((t) => t.signalIds.length).sort((a, b) => b.scores.overall - a.scores.overall);

  const data: Dataset = {
    generatedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    model: { classify: CLASSIFY_MODEL, synthesise: SYNTH_MODEL },
    patentsEnabled: patentsEnabled(),
    arxivGrowth: Math.round((await arxivBaseline()) * 100) / 100,
    sourceStats: collected.map((c) => ({
      source: c.source, sourceType: c.sourceType, fetched: c.items.length,
      kept: signals.filter((s) => c.items.some((i) => i.id === s.id)).length, error: c.error,
    })),
    signals: signals.sort((a, b) => b.novelty * b.relevance - a.novelty * a.relevance || b.date.localeCompare(a.date)),
    themes: kept,
  };
  writeFileSync(join(__dirname, "../data/signals.json"), JSON.stringify(data, null, 1));
  console.log(`Done in ${Math.round((Date.now() - t0) / 1000)}s: ${signals.length} signals, ${kept.length} themes → data/signals.json`);
}

// --remeasure: recompute momentum, patents, crowding, links, status and scores for the existing
// snapshot without calling the LLM again (e.g. after adding EPO credentials or changing weights).
async function remeasure() {
  const file = join(__dirname, "../data/signals.json");
  const data: Dataset = JSON.parse(readFileSync(file, "utf8"));
  const sigById = new Map(data.signals.map((s) => [s.id, s]));
  const tickers = new Set(SECTORS.flatMap((s) => s.companies.map((c) => c.ticker.toUpperCase())));
  data.signals.forEach((s) => delete s.themeId);
  const raw: RawTheme[] = data.themes.map((t) => ({ ...t, companies: t.companies.map(({ name, ticker, impact, rationale }) => ({ name, ticker, impact, rationale })) }));
  const themes = await measure(raw, sigById, tickers);
  data.themes = themes.filter((t) => t.signalIds.length).sort((a, b) => b.scores.overall - a.scores.overall);
  data.patentsEnabled = patentsEnabled();
  data.arxivGrowth = Math.round((await arxivBaseline()) * 100) / 100;
  writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(`Re-measured ${data.themes.length} themes (arXiv growth ${data.arxivGrowth}x, patents ${data.patentsEnabled ? "on" : "off"})`);
}

process.argv.includes("--remeasure") ? remeasure() : main();
