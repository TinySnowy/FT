// Signal Radar pipeline: collect → classify → synthesise themes → mainstream check → score → data/signals.json
// Run: npm run pipeline   (reads OPENROUTER_API_KEY from .env.local)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { SECTORS, type SourceType } from "../src/config/sectors";
import type { CompanyLink, Dataset, RawItem, Signal, Status, Theme } from "../src/lib/types";
import { collectAll, dedupe } from "./collect";
import { arxivBaseline, crowding, momentum, patents, patentsEnabled, type Crowding, type Momentum, type Patents } from "./evidence";
import { readFileSync } from "node:fs";
import { BACKTEST, timeline } from "./timeline";
import { CLASSIFY_MODEL, SYNTH_MODEL, llmJson } from "./llm";

const WINDOW_DAYS = Number(process.env.WINDOW_DAYS ?? 30);
// Test mode: ONLY_SECTORS=semis limits the run to some sectors; OUT=file writes elsewhere.
const ONLY = process.env.ONLY_SECTORS?.split(",").map((s) => s.trim()).filter(Boolean);
const OUT_FILE = join(__dirname, "..", process.env.OUT ?? "data/signals.json");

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
Assign a sector only if the development would directly affect costs, revenue or competitive position within that sector in 1-5 years; list several sectors only when it clearly spans them (a chip paper that mentions power efficiency is still semis, not energy).
novelty: 5 = genuinely new capability or first-of-kind; 1 = well known. relevance: 5 = directly moves revenue/costs/competitive position of listed companies; 1 = academic only.
Calibrate: most kept items should score 2-3; give 4 only to clearly important items and 5 rarely (a few per batch at most). An incremental academic improvement is relevance 2-3 even if technically strong.
Only use information in the item. Do not invent numbers or companies.`;

export const classifyStats = { batches: 0, splits: 0, lostItems: 0 };

async function classifyBatch(batch: RawItem[]): Promise<Signal[]> {
  const user = batch
    .map((it) => `id: ${it.id}\nsource: ${it.source} (${it.sourceType})${it.metric ? `, ${it.metric}` : ""}\ntitle: ${it.title}\ntext: ${it.summary}`)
    .join("\n---\n");
  try {
    const out = await llmJson<{ items: any[] }>(CLASSIFY_MODEL, CLASSIFY_SYSTEM, user, 6000);
    const byId = new Map(batch.map((b) => [b.id, b]));
    return (out.items ?? [])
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
    // Split and retry so one bad item can't sink the whole batch.
    if (batch.length > 1) {
      classifyStats.splits++;
      const mid = Math.ceil(batch.length / 2);
      return [...(await classifyBatch(batch.slice(0, mid))), ...(await classifyBatch(batch.slice(mid)))];
    }
    classifyStats.lostItems++;
    console.warn(`  could not classify ${batch[0].id}: ${(e as Error).message}`);
    return [];
  }
}

async function classify(items: RawItem[]): Promise<Signal[]> {
  const batches = chunk(items, 20);
  classifyStats.batches = batches.length;
  const results = await pool(batches, 10, async (batch, i) => {
    const r = await classifyBatch(batch);
    process.stdout.write(`  classify batch ${i + 1}/${batches.length}\n`);
    return r;
  });
  return results.flat();
}

// ---------- 2. Synthesise themes per sector ----------
type RawTheme = {
  name: string; type?: Theme["type"]; sectors: string[]; summary: string; sectorImplication: string; signalIds: string[];
  companies: { name: string; ticker: string; impact: CompanyLink["impact"]; rationale: string }[];
  horizon: string; confidence: Theme["confidence"]; watchFor: string; falsifier: string;
  keyPhrases: string[]; newsQuery: string;
};

export async function synthesise(sectorId: string, signals: Signal[]): Promise<RawTheme[]> {
  const sector = SECTORS.find((s) => s.id === sectorId)!;
  const universe = sector.companies.map((c) => `${c.name} (${c.ticker}, ${c.country})`).join("; ");
  const system = `You are a senior analyst on an emerging-markets equity team. Group screened early signals for the ${sector.name} sector into investment themes.
Rules:
- 3 to 8 themes (more when the signals support more distinct developments). A theme should be ONE specific development (e.g. "Hybrid bonding moves into HBM stacks"), not a broad topic ("AI"). Never merge two separate developments into one theme (no "X and Y" themes).
- Each theme needs at least 2 supporting signals, preferably from different source types. Only include a single-signal theme if that signal is novelty 5.
- type: "technology" (new capability, product or method), "policy" (regulation, trade, subsidies) or "market" (demand, pricing, business-model or consumer-behaviour shift).
- Use only the information in the signals. Do not invent numbers, dates, deals or facts.
- companies: 2-5 listed companies most directly exposed. Prefer this coverage universe: ${universe}. If the most directly exposed company is outside the list (e.g. an EDA vendor for a chip-design-tool theme), include it. Only include a company if you can name the concrete mechanism: which revenue line, cost, market share or substitution risk changes. Do not include a company just because it is a large player in the sector.
- Think about losers as well as winners: whose product is substituted, whose pricing power falls, who is exposed to the regulation. Use "negative" or "mixed" where that is the honest answer; an all-positive list is usually wrong.
- impact is positive, negative or mixed; rationale is one sentence on the mechanism.
- sectorImplication: 1-2 sentences on what this means for the sector's economics or competitive structure.
- horizon: rough time to mainstream recognition or commercial impact, e.g. "6-18 months".
- confidence: low/medium/high based on evidence quality and corroboration.
- watchFor: the next observable that would confirm the theme.
- falsifier: the specific observation that would show the thesis is wrong.
- keyPhrases: 1-3 phrases used to COUNT research papers and patents on exactly this development over time. Use the standard term researchers write in abstracts (2-3 words, lower case), then common synonyms or spelling variants, e.g. ["high bandwidth flash"], ["hybrid bonding", "direct bonding"], ["kv cache offloading", "kv cache"]. Not too generic (bad: "advanced packaging", "export controls", "machine learning") and not coined or paper-specific (bad: "cross-replica kv", "variable-granularity hbm"). Policy or market themes with no research footprint may return [].
- newsQuery: 2-5 words to search mainstream news for this theme.
Return JSON: {"themes":[{"name","type","sectors":["${sectorId}"],"summary","sectorImplication","signalIds":[...],"companies":[{"name","ticker","impact","rationale"}],"horizon","confidence","watchFor","falsifier","keyPhrases":[...],"newsQuery"}]}`;
  const user = signals
    .map((s) => `${s.id} | ${s.sourceType} | ${s.source}${s.metric ? ` (${s.metric})` : ""} | novelty ${s.novelty} | ${s.headline}: ${s.whatIsNew}`)
    .join("\n");
  let out: { themes: RawTheme[] };
  try {
    out = await llmJson<{ themes: RawTheme[] }>(SYNTH_MODEL, system, user, 8000);
  } catch (e) {
    console.warn(`  ${sectorId}: ${SYNTH_MODEL} failed (${(e as Error).message}); falling back to ${CLASSIFY_MODEL}`);
    out = await llmJson<{ themes: RawTheme[] }>(CLASSIFY_MODEL, system, user, 8000);
  }
  return out.themes ?? [];
}

// ---------- 2b. Assign leftover signals ----------
// Synthesis cites a subset of signals per theme. A second pass offers every unassigned signal to
// the sector's themes, so a theme's evidence (and corroboration) reflects all matching signals.
async function assignLeftovers(themes: RawTheme[], sigs: Signal[]) {
  if (!themes.length) return;
  const used = new Set(themes.flatMap((t) => t.signalIds ?? []));
  const left = sigs.filter((s) => !used.has(s.id));
  const list = themes.map((t, i) => `T${i}: ${t.name}. ${t.summary}`).join("\n");
  const system = `You assign signals to investment themes. Themes:\n${list}\n
For each signal, give the theme id only if the signal is clearly evidence about that specific development; otherwise "none". Most signals will be "none". Return JSON {"assign":[{"id":"<signal id>","theme":"T0"|"none"}]}.`;
  let added = 0;
  await pool(chunk(left, 40), 6, async (batch) => {
    try {
      const out = await llmJson<{ assign: { id: string; theme: string }[] }>(CLASSIFY_MODEL, system,
        batch.map((s) => `${s.id} | ${s.source} | ${s.headline}: ${s.whatIsNew}`).join("\n"), 4000);
      const ids = new Set(batch.map((b) => b.id));
      for (const a of out.assign ?? []) {
        const k = Number(String(a.theme).replace(/^T/, ""));
        if (ids.has(a.id) && a.theme !== "none" && themes[k]) { (themes[k].signalIds ??= []).push(a.id); added++; }
      }
    } catch (e) {
      console.warn(`  assignment batch failed: ${(e as Error).message}`);
    }
  });
  console.log(`  ${themes[0].sectors?.[0] ?? ""}: ${themes.length} themes, +${added} signals assigned in second pass`);
}

// ---------- 3. Status and scoring (all computed in code) ----------
// Weights follow the narrowed design: momentum 30, corroboration 25, materiality 20, novelty 15, breadth 10,
// then a visible crowding multiplier pushes already-mainstream themes down.
function crowdingMultiplier(c: Crowding): number {
  if (c.majorOutlets < 0) return 0.75;
  let m = c.majorOutlets === 0 ? 1 : c.majorOutlets <= 2 ? 0.85 : c.majorOutlets <= 5 ? 0.6 : c.majorOutlets <= 10 ? 0.4 : 0.3;
  if (c.hits >= 80) m = Math.min(m, 0.6);
  else if (c.hits >= 40) m = Math.min(m, 0.85);
  return m;
}

function score(sigs: Signal[], types: SourceType[], mo: Momentum | null, pat: Patents | null, companies: CompanyLink[], c: Crowding): Theme["scores"] {
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  // Momentum is only credited when measurable (>= 3 recent papers); otherwise its weight is
  // redistributed across the other components instead of plugging in a guessed value.
  let momentumS: number | null = null;
  if (mo && mo.recent90 >= 3) momentumS = mo.ratio == null ? 0.8 : clamp(Math.log2(Math.max(mo.ratio, 0.01)) / 2.5 + 0.2);
  else if (mo && mo.prior365 >= 5) momentumS = 0.1; // had research, now gone quiet
  if (momentumS != null && pat && pat.recent12m >= 3 && pat.recent12m > pat.prior12m) momentumS = clamp(momentumS + 0.1);
  const corroboration = types.length >= 3 ? 1 : types.length === 2 ? 0.6 : 0.25;
  const direct = companies.filter((x) => x.inUniverse && x.link === "direct").length;
  const inferred = companies.filter((x) => x.inUniverse && x.link === "inferred").length;
  const materiality = clamp((direct + 0.5 * inferred) / 3);
  const novelty = !mo || mo.recent90 + mo.prior365 === 0 ? 0.6 : mo.prior365 === 0 ? 1 : mo.prior365 < 5 ? 0.8 : mo.prior365 < 25 ? 0.55 : mo.prior365 < 100 ? 0.35 : 0.2;
  const breadth = clamp(sigs.length / 6);
  const parts: [number | null, number][] = [[momentumS, 0.3], [corroboration, 0.25], [materiality, 0.2], [novelty, 0.15], [breadth, 0.1]];
  const wsum = parts.reduce((a, [v, w]) => a + (v == null ? 0 : w), 0);
  const base = Math.round((100 * parts.reduce((a, [v, w]) => a + (v ?? 0) * w, 0)) / wsum);
  const mult = crowdingMultiplier(c);
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return { momentum: momentumS == null ? null : r2(momentumS), corroboration: r2(corroboration), materiality: r2(materiality), novelty: r2(novelty), breadth: r2(breadth), base, crowdingMultiplier: mult, overall: Math.round(base * mult) };
}

function status(mo: Momentum | null, types: SourceType[], c: Crowding): { status: Status; reason: string } {
  if (c.majorOutlets >= 6 || c.hits >= 80) return { status: "Crowding", reason: `${c.majorOutlets} major-outlet articles, ${c.hits}${c.hits >= 100 ? "+" : ""} total in 90 days` };
  if (mo && mo.recent90 >= 5 && mo.ratio != null && mo.ratio >= 1.8) return { status: "Accelerating", reason: `research rate ${mo.ratio.toFixed(1)}x prior year (${mo.recent90} papers in 90 days)` };
  if (mo && mo.recent90 >= 1 && mo.prior365 <= 2) return { status: "New", reason: `${mo.recent90} papers in 90 days vs ${mo.prior365} in the prior year` };
  if (types.length >= 3) return { status: "Broadening", reason: `seen across ${types.length} independent source types` };
  if ((!mo || mo.recent90 + mo.prior365 === 0) && types.length >= 2 && c.majorOutlets === 0)
    return { status: "Emerging", reason: `${types.length} non-research source types, no research footprint and no major coverage yet` };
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
async function repairPhrases(name: string, summary: string, tried: string[]): Promise<string[]> {
  try {
    const out = await llmJson<{ keyPhrases: string[] }>(
      CLASSIFY_MODEL,
      `These phrases matched zero arXiv abstracts: ${JSON.stringify(tried)}. Give 1-3 replacement phrases (2-3 words, lower case) that researchers actually write in abstracts about this development: standard terminology and common synonyms, not coined terms. Return JSON {"keyPhrases":[...]}.`,
      `Development: ${name}\n${summary}`,
      400,
    );
    return (out.keyPhrases ?? []).map((p) => String(p).toLowerCase().trim()).filter(Boolean).slice(0, 3);
  } catch {
    return [];
  }
}

async function measure(rawThemes: RawTheme[], sigById: Map<string, Signal>, tickers: Set<string>): Promise<Theme[]> {
  await arxivBaseline();
  return pool(rawThemes, 4, async (t, i) => {
    const ids = (t.signalIds ?? []).filter((id) => sigById.has(id)); // drop hallucinated ids
    const sigs = ids.map((id) => sigById.get(id)!);
    const types = [...new Set(sigs.map((s) => s.sourceType))];
    const phrases = (t.keyPhrases ?? []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
    const cats = [...new Set((t.sectors ?? []).flatMap((id) => SECTORS.find((s) => s.id === id)?.researchCats ?? []))];
    let [mo, pat, cr] = await Promise.all([momentum(phrases, cats), patents(phrases), crowding(t.newsQuery || t.name)]);
    // Self-correcting measurement: if the drafted phrases match no papers at all, ask once for the
    // standard terminology and recount, so a coined phrase doesn't silently zero the momentum.
    if (t.type !== "policy" && (!mo || mo.recent90 + mo.prior365 === 0)) {
      const alt = await repairPhrases(t.name, t.summary, phrases);
      if (alt.length) {
        const mo2 = await momentum(alt, cats);
        if (mo2 && mo2.recent90 + mo2.prior365 > 0) {
          phrases.splice(0, phrases.length, ...alt);
          mo = mo2;
          pat = (await patents(alt)) ?? pat;
        }
      }
    }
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
      type: t.type ?? "technology", singleSource: ids.length === 1,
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
  const collected = await collectAll(WINDOW_DAYS, ONLY);
  const raw = dedupe(collected.flatMap((c) => c.items));
  console.log(`  ${raw.length} unique items from ${collected.length} feeds`);

  console.log("Classifying...");
  const signals = await classify(raw);
  console.log(`  kept ${signals.length}/${raw.length} (batch splits: ${classifyStats.splits}, unclassifiable items: ${classifyStats.lostItems})`);

  console.log("Synthesising themes...");
  const bySector = SECTORS.filter((s) => !ONLY || ONLY.includes(s.id)).map((s) => ({ id: s.id, sigs: signals.filter((x) => x.sectors.includes(s.id)) }));
  const rawThemes = (await pool(bySector, 5, async ({ id, sigs }) => {
    if (!sigs.length) return [];
    const all = [...sigs].sort((a, b) => b.novelty * b.relevance - a.novelty * a.relevance).slice(0, 400);
    let themes: RawTheme[] = [];
    try { themes = await synthesise(id, all); } catch (e) { console.warn(`  ${id} failed: ${(e as Error).message}`); return []; }
    await assignLeftovers(themes, all);
    return themes;
  })).flat();

  console.log(`Measuring ${rawThemes.length} themes (arXiv momentum${patentsEnabled() ? ", EPO patents" : ""}, crowding)...`);
  const sigById = new Map(signals.map((s) => [s.id, s]));
  const tickers = new Set(SECTORS.flatMap((s) => s.companies.map((c) => c.ticker.toUpperCase())));
  const themes = await measure(rawThemes, sigById, tickers);
  const kept = themes
    .filter((t) => t.signalIds.length >= 2 || (t.signalIds.length === 1 && sigById.get(t.signalIds[0])!.novelty >= 5))
    .sort((a, b) => b.scores.overall - a.scores.overall);

  const data: Dataset = {
    generatedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    model: { classify: CLASSIFY_MODEL, synthesise: SYNTH_MODEL },
    patentsEnabled: patentsEnabled(),
    quality: { classifyBatches: classifyStats.batches, batchSplits: classifyStats.splits, unclassifiable: classifyStats.lostItems },
    arxivGrowth: Math.round((await arxivBaseline()) * 100) / 100,
    sourceStats: collected.map((c) => ({
      source: c.source, sourceType: c.sourceType, fetched: c.items.length,
      kept: signals.filter((s) => c.items.some((i) => i.id === s.id)).length, error: c.error,
    })),
    signals: signals.sort((a, b) => b.novelty * b.relevance - a.novelty * a.relevance || b.date.localeCompare(a.date)),
    themes: kept,
  };
  writeFileSync(OUT_FILE, JSON.stringify(data, null, 1));
  console.log(`Done in ${Math.round((Date.now() - t0) / 1000)}s: ${signals.length} signals, ${kept.length} themes → ${OUT_FILE}`);
}

// --remeasure: recompute momentum, patents, crowding, links, status and scores for the existing
// snapshot without calling the LLM again (e.g. after adding EPO credentials or changing weights).
async function remeasure() {
  const file = OUT_FILE;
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

// --timeline: add 12-month research-vs-mainstream timelines (audited) to every theme, plus the
// 24-month backtest topics. Pure counting apart from a cheap LLM relevance audit of sampled titles.
async function addTimelines() {
  const file = OUT_FILE;
  const data: Dataset = JSON.parse(readFileSync(file, "utf8"));
  const t0 = Date.now();
  console.log(`Timelines for ${data.themes.length} themes + ${BACKTEST.length} backtest topics...`);
  const part = process.env.TIMELINE_PART ?? "all"; // "themes" | "backtest" | "all"
  if (part === "themes") {
    try { data.backtest = JSON.parse(readFileSync(join(__dirname, "../data/backtest.json"), "utf8")); } catch {}
  }
  await Promise.all([
    part === "backtest" ? Promise.resolve() : pool(data.themes, 3, async (t, i) => {
      const cats = [...new Set(t.sectors.flatMap((id) => SECTORS.find((s) => s.id === id)?.researchCats ?? []))];
      t.timeline = await timeline(t.name, t.keyPhrases, cats, t.newsQuery || t.name);
      console.log(`  theme ${i + 1}/${data.themes.length} ${t.name.slice(0, 60)}`);
    }),
    part === "themes" ? Promise.resolve() : pool(BACKTEST, 1, async (b) => {
      const tl = await timeline(b.name, b.phrases, b.cats, b.newsQuery, 24);
      (data.backtest ??= []).push({ name: b.name, phrases: b.phrases, timeline: tl });
      console.log(`  backtest ${b.name}`);
    }),
  ]);
  data.backtest?.sort((a, b) => BACKTEST.findIndex((x) => x.name === a.name) - BACKTEST.findIndex((x) => x.name === b.name));
  if (part === "backtest") {
    writeFileSync(join(__dirname, "../data/backtest.json"), JSON.stringify(data.backtest, null, 1));
    console.log(`Backtest done in ${Math.round((Date.now() - t0) / 1000)}s → data/backtest.json`);
    return;
  }
  writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(`Done in ${Math.round((Date.now() - t0) / 1000)}s → ${file}`);
}

if (!process.env.NO_MAIN) process.argv.includes("--remeasure") ? remeasure() : process.argv.includes("--timeline") ? addTimelines() : main();
