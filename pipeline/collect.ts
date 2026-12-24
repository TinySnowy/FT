// Collectors: each returns RawItems from one free, non-mainstream source type.
import { XMLParser } from "fast-xml-parser";
import { SECTORS, type SourceType } from "../src/config/sectors";
import type { RawItem } from "../src/lib/types";

const UA = { "User-Agent": "Mozilla/5.0 (SignalRadar research prototype)" };
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@" });
const DAY = 86_400_000;

const clean = (s: unknown) =>
  String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const arr = <T,>(x: T | T[] | undefined): T[] => (x == null ? [] : Array.isArray(x) ? x : [x]);

async function get(url: string, asText = false) {
  const headers: Record<string, string> = { ...UA };
  const ghToken = process.env.GITHUB_TOKEN ?? process.env.GH_PAT;
  if (url.startsWith("https://api.github.com") && ghToken) headers.Authorization = `Bearer ${ghToken}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(25_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return asText ? res.text() : res.json();
}

export type Collected = { source: string; sourceType: SourceType; items: RawItem[]; error?: string };

async function run(source: string, sourceType: SourceType, fn: () => Promise<RawItem[]>): Promise<Collected> {
  try {
    return { source, sourceType, items: await fn() };
  } catch (e) {
    return { source, sourceType, items: [], error: (e as Error).message };
  }
}

function arxiv(cats: string[], sector: string, since: Date) {
  return run(`arXiv ${cats.join(", ")}`, "research", async () => {
    const q = cats.map((c) => `cat:${c}`).join("+OR+");
    const body = await get(`https://export.arxiv.org/api/query?search_query=${q}&sortBy=submittedDate&sortOrder=descending&max_results=200`, true);
    return arr(xml.parse(body).feed?.entry)
      .map((e: any) => ({
        id: `arxiv:${String(e.id).split("/abs/")[1]}`,
        sourceType: "research" as const,
        source: `arXiv ${arr(e.category).map((c: any) => c["@term"])[0] ?? ""}`,
        title: clean(e.title),
        summary: clean(e.summary).slice(0, 2000), // full abstract
        url: String(e.id),
        date: String(e.published).slice(0, 10),
        sectorHint: [sector],
      }))
      .filter((i) => i.date >= since.toISOString().slice(0, 10));
  });
}

function github(term: string, sector: string, since: Date) {
  return run(`GitHub: ${term}`, "developer", async () => {
    const q = encodeURIComponent(`${term} created:>${since.toISOString().slice(0, 10)} stars:>30`);
    const body = await get(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=10`);
    return arr(body.items).map((r: any) => ({
      id: `gh:${r.full_name}`,
      sourceType: "developer" as const,
      source: "GitHub",
      title: r.full_name,
      summary: clean(r.description).slice(0, 400),
      url: r.html_url,
      date: String(r.created_at).slice(0, 10),
      sectorHint: [sector],
      metric: `${r.stargazers_count.toLocaleString()} stars`,
    }));
  });
}

function hackerNews(term: string, sector: string, since: Date) {
  return run(`Hacker News: ${term}`, "community", async () => {
    const t = Math.floor(since.getTime() / 1000);
    const body = await get(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(term)}&tags=story&numericFilters=created_at_i>${t},points>40&hitsPerPage=12`,
    );
    return arr(body.hits).map((h: any) => ({
      id: `hn:${h.objectID}`,
      sourceType: "community" as const,
      source: "Hacker News",
      title: clean(h.title),
      summary: h.url ? `Linked: ${h.url}` : clean(h.story_text).slice(0, 400),
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      date: String(h.created_at).slice(0, 10),
      sectorHint: [sector],
      metric: `${h.points} points · ${h.num_comments ?? 0} comments`,
    }));
  });
}

function rss(name: string, url: string, sector: string, since: Date) {
  const type: SourceType = name === "Product Hunt" ? "consumer" : "trade";
  return run(name, type, async () => {
    const doc = xml.parse(await get(url, true));
    const entries = arr(doc.rss?.channel?.item ?? doc.feed?.entry);
    return entries
      .map((e: any) => {
        const link = typeof e.link === "string" ? e.link : arr(e.link)[0]?.["@href"] ?? "";
        const date = new Date(e.pubDate ?? e.published ?? e.updated ?? Date.now());
        return {
          id: `rss:${link}`,
          sourceType: type,
          source: name,
          title: clean(e.title),
          summary: clean(e.description ?? e.summary ?? e.content ?? e["content:encoded"]).slice(0, 1200),
          url: link,
          date: isNaN(+date) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10),
          sectorHint: [sector],
        };
      })
      .filter((i) => i.url && i.date >= since.toISOString().slice(0, 10))
      .slice(0, 25);
  });
}

function clinicalTrials(query: string, sector: string, since: Date) {
  return run("ClinicalTrials.gov", "clinical", async () => {
    const from = since.toISOString().slice(0, 10);
    const body = await get(
      `https://clinicaltrials.gov/api/v2/studies?pageSize=30&query.term=${encodeURIComponent(query)}` +
        `&filter.advanced=${encodeURIComponent(`AREA[StudyFirstPostDate]RANGE[${from},MAX]`)}&sort=StudyFirstPostDate:desc`,
    );
    return arr(body.studies).map((s: any) => {
      const p = s.protocolSection;
      const id = p.identificationModule.nctId;
      return {
        id: `ct:${id}`,
        sourceType: "clinical" as const,
        source: "ClinicalTrials.gov",
        title: clean(p.identificationModule.briefTitle),
        summary: `${clean(p.descriptionModule?.briefSummary).slice(0, 1200)} Sponsor: ${p.sponsorCollaboratorsModule?.leadSponsor?.name ?? "n/a"}. Phase: ${arr(p.designModule?.phases).join("/") || "n/a"}.`,
        url: `https://clinicaltrials.gov/study/${id}`,
        date: p.statusModule?.studyFirstPostDateStruct?.date ?? from,
        sectorHint: [sector],
      };
    });
  });
}

function huggingFace(sector: string, since: Date) {
  return run("Hugging Face trending", "developer", async () => {
    const body = await get("https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=30&full=false");
    return arr(body)
      .filter((m: any) => !m.createdAt || m.createdAt >= new Date(since.getTime() - 60 * DAY).toISOString())
      .map((m: any) => ({
        id: `hf:${m.id}`,
        sourceType: "developer" as const,
        source: "Hugging Face",
        title: m.id,
        summary: `Trending model. Task: ${m.pipeline_tag ?? "n/a"}. Tags: ${arr(m.tags).slice(0, 8).join(", ")}`,
        url: `https://huggingface.co/${m.id}`,
        date: String(m.createdAt ?? new Date().toISOString()).slice(0, 10),
        sectorHint: [sector],
        metric: `${(m.likes ?? 0).toLocaleString()} likes · ${(m.downloads ?? 0).toLocaleString()} downloads`,
      }));
  });
}

const COUNTRY: Record<string, string> = { in: "India", br: "Brazil", id: "Indonesia", kr: "Korea", cn: "China", mx: "Mexico" };

// Apple top-free charts: only apps released in the last year, i.e. new entrants climbing the chart.
function appStore(country: string, sector: string) {
  return run(`App Store top free (${COUNTRY[country] ?? country})`, "consumer", async () => {
    const body = await get(`https://rss.marketingtools.apple.com/api/v2/${country}/apps/top-free/100/apps.json`);
    const cutoff = new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10);
    return arr(body.feed?.results)
      .map((a: any, i: number) => ({ a, rank: i + 1 }))
      .filter(({ a }) => (a.releaseDate ?? "") >= cutoff)
      .map(({ a, rank }) => ({
        id: `app:${country}:${a.id}`,
        sourceType: "consumer" as const,
        source: `App Store ${COUNTRY[country] ?? country}`,
        title: `${a.name} (${a.artistName})`,
        summary: `New app (released ${a.releaseDate}) at #${rank} in ${COUNTRY[country] ?? country} top free. Genres: ${arr(a.genres).map((g: any) => g.name ?? g).join(", ")}.`,
        url: a.url,
        date: new Date().toISOString().slice(0, 10),
        sectorHint: [sector],
        metric: `#${rank} top free, ${COUNTRY[country] ?? country}`,
      }));
  });
}

// Run every configured source with light concurrency (GitHub search is ~10 req/min unauthenticated).
export async function collectAll(windowDays: number, only?: string[]): Promise<Collected[]> {
  const sectors = SECTORS.filter((s) => !only || only.includes(s.id));
  const since = new Date(Date.now() - windowDays * DAY);
  const jobs: (() => Promise<Collected>)[] = [];
  // GitHub search runs sequentially in one job to stay under its rate limit.
  jobs.push(async () => {
    const all: Collected[] = [];
    for (const s of sectors) for (const t of s.github) all.push(await github(t, s.id, since));
    githubResults.push(...all.slice(1));
    return all[0] ?? { source: "GitHub", sourceType: "developer", items: [] };
  });
  for (const s of sectors) {
    if (s.arxiv.length) jobs.push(() => arxiv(s.arxiv, s.id, since));
    s.hn.forEach((t) => jobs.push(() => hackerNews(t, s.id, since)));
    s.rss.forEach((f) => jobs.push(() => rss(f.name, f.url, s.id, since)));
    if (s.clinicalTrials) jobs.push(() => clinicalTrials(s.clinicalTrials!, s.id, since));
    if (s.huggingFace) jobs.push(() => huggingFace(s.id, since));
    s.appStoreCountries?.forEach((c) => jobs.push(() => appStore(c, s.id)));
  }
  const out: Collected[] = [];
  const githubResults: Collected[] = [];
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < jobs.length) out.push(await jobs[i++]());
  }));
  return [...out, ...githubResults];
}

// Merge duplicates (same id or same title) and keep the union of sector hints.
export function dedupe(items: RawItem[]): RawItem[] {
  const byKey = new Map<string, RawItem>();
  for (const it of items) {
    const key = it.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80) || it.id;
    const prev = byKey.get(key) ?? byKey.get(it.id);
    if (prev) prev.sectorHint = [...new Set([...prev.sectorHint, ...it.sectorHint])];
    else byKey.set(key, { ...it });
  }
  return [...byKey.values()];
}
