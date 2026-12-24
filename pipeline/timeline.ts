// Research-vs-mainstream timelines: monthly arXiv counts and monthly mainstream news counts for a
// topic, plus an LLM audit of sampled titles so counts can be precision-adjusted. Code counts; the
// LLM only judges whether sampled titles are actually about the topic.
import { XMLParser } from "fast-xml-parser";
import { CLASSIFY_MODEL, llmJson } from "./llm";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@" });
const MAJOR = /reuters|bloomberg|wall street journal|wsj|financial times|cnbc|new york times|bbc|guardian|forbes|associated press|ap news|the verge|techcrunch|nikkei|economist|washington post|cnn|business insider|yahoo finance/i;

export type Sample = { title: string; url: string; relevant: boolean | null };
export type Timeline = {
  months: string[]; // "2026-01"
  research: number[]; // raw monthly arXiv counts
  mainstream: number[]; // raw monthly Google News articles (capped at 100 per month)
  majors: number[]; // of which major outlets
  precision: { research: number | null; mainstream: number | null }; // share of sampled titles judged on-topic
  samples: { research: Sample[]; mainstream: Sample[] };
  firstMajor: string | null; // first month with a major-outlet article
  leadMonths: number | null; // months from research take-off to first major coverage
};

// Serial queues honour each source's rate limits; arXiv and news queues run in parallel with each other.
let arxivQ = Promise.resolve();
let newsQ = Promise.resolve();
function queued<T>(which: "arxiv" | "news", gap: number, fn: () => Promise<T>): Promise<T> {
  const prev = which === "arxiv" ? arxivQ : newsQ;
  const run = prev.then(async () => { await sleep(gap); return fn(); });
  const done = run.then(() => undefined, () => undefined);
  if (which === "arxiv") arxivQ = done; else newsQ = done;
  return run;
}

function monthsBack(n: number): { label: string; from: Date; to: Date }[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1 - i), 1));
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    return { label: from.toISOString().slice(0, 7), from, to: to > now ? now : to };
  });
}

const stamp = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "") + "0000";
const arxivQuery = (phrases: string[], cats: string[]) => {
  const p = phrases.map((x) => `abs:"${x}"`).join(" OR ");
  return cats.length ? `(${p}) AND (${cats.map((c) => `cat:${c}`).join(" OR ")})` : p;
};

async function arxivMonth(q: string, from: Date, to: Date): Promise<number> {
  return queued("arxiv", 3100, async () => {
    const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(`(${q}) AND submittedDate:[${stamp(from)} TO ${stamp(to)}]`)}&max_results=1`;
    const m = (await (await fetch(url, { signal: AbortSignal.timeout(30_000) })).text()).match(/<opensearch:totalResults>(\d+)</);
    return m ? Number(m[1]) : 0;
  });
}

// One request returns up to 1,000 newest matching papers with dates; monthly counts and the audit
// sample come from it. Only topics with more papers than that fall back to per-month count queries.
async function arxivSeries(q: string, ms: { label: string; from: Date; to: Date }[]): Promise<{ counts: number[]; sample: Sample[] }> {
  const body = await queued("arxiv", 3100, async () => {
    const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(`(${q}) AND submittedDate:[${stamp(ms[0].from)} TO ${stamp(new Date())}]`)}&sortBy=submittedDate&sortOrder=descending&max_results=1000`;
    return (await fetch(url, { signal: AbortSignal.timeout(60_000) })).text();
  });
  const doc = xml.parse(body);
  const total = Number(doc.feed?.["opensearch:totalResults"]?.["#text"] ?? doc.feed?.["opensearch:totalResults"] ?? 0);
  const entries: any[] = [doc.feed?.entry ?? []].flat();
  const sample = entries.slice(0, 20).map((e) => ({ title: String(e.title).replace(/\s+/g, " ").trim(), url: String(e.id), relevant: null }));
  if (total <= entries.length) {
    const counts = ms.map((m) => entries.filter((e) => String(e.published).slice(0, 7) === m.label).length);
    return { counts, sample };
  }
  const counts = await Promise.all(ms.map((m) => arxivMonth(q, m.from, m.to).catch(() => 0)));
  return { counts, sample };
}

async function newsMonth(query: string, from: Date, to: Date): Promise<{ title: string; source: string; url: string }[]> {
  return queued("news", 1500, async () => {
    const d = (x: Date) => x.toISOString().slice(0, 10);
    const q = `${query} after:${d(from)} before:${d(to)}`;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(5000);
      const text = await (await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20_000) })).text();
      if (!text.includes("<rss")) continue; // throttled: retry once
      return [xml.parse(text).rss?.channel?.item ?? []].flat().map((i: any) => ({
        title: String(i.title), source: String(i.source?.["#text"] ?? i.source ?? ""), url: String(i.link),
      }));
    }
    return [];
  });
}

// One LLM call judges both samples for a topic.
async function audit(topic: string, research: Sample[], mainstream: Sample[]): Promise<void> {
  const all = [...research.map((s, i) => ({ id: `R${i}`, s })), ...mainstream.map((s, i) => ({ id: `N${i}`, s }))];
  if (!all.length) return;
  try {
    const out = await llmJson<{ verdicts: { id: string; relevant: boolean }[] }>(
      CLASSIFY_MODEL,
      `You audit search results. For each title, decide whether it is genuinely about this specific development: "${topic}". Generic mentions of the broad field do not count. Return JSON {"verdicts":[{"id":"R0","relevant":true}]} covering every id.`,
      all.map((a) => `${a.id}: ${a.s.title}`).join("\n"),
      3000,
    );
    const v = new Map((out.verdicts ?? []).map((x) => [x.id, Boolean(x.relevant)]));
    all.forEach((a) => (a.s.relevant = v.has(a.id) ? v.get(a.id)! : null));
  } catch (e) {
    console.warn(`  audit failed for ${topic}: ${(e as Error).message}`);
  }
}

const share = (xs: Sample[]) => {
  const judged = xs.filter((x) => x.relevant != null);
  return judged.length >= 5 ? Math.round((judged.filter((x) => x.relevant).length / judged.length) * 100) / 100 : null;
};

export async function timeline(topic: string, phrases: string[], cats: string[], newsQuery: string, months = 12): Promise<Timeline> {
  const ms = monthsBack(months);
  const q = arxivQuery(phrases, cats);
  const empty = { counts: ms.map(() => 0), sample: [] as Sample[] };
  const [{ counts: research, sample: rSample }, news] = await Promise.all([
    phrases.length ? arxivSeries(q, ms).catch(() => empty) : Promise.resolve(empty),
    Promise.all(ms.map((m) => newsMonth(newsQuery, m.from, m.to).catch(() => []))),
  ]);
  const flatNews = news.flat();
  const nSample: Sample[] = flatNews.slice(-20).map((n) => ({ title: n.title, url: n.url, relevant: null }));
  await audit(topic, rSample, nSample);

  const majors = news.map((items) => items.filter((i) => MAJOR.test(i.source)).length);
  const firstMajorIdx = majors.findIndex((n) => n > 0);
  // Research take-off: first month at or above half the series' peak (needs a non-trivial peak).
  const peak = Math.max(...research);
  const takeoffIdx = peak >= 4 ? research.findIndex((n) => n >= peak / 2) : -1;
  return {
    months: ms.map((m) => m.label),
    research,
    mainstream: news.map((n) => n.length),
    majors,
    precision: { research: share(rSample), mainstream: share(nSample) },
    samples: { research: rSample, mainstream: nSample },
    firstMajor: firstMajorIdx >= 0 ? ms[firstMajorIdx].label : null,
    leadMonths: takeoffIdx >= 0 && firstMajorIdx >= 0 ? firstMajorIdx - takeoffIdx : null,
  };
}

// Known developments used to sanity-check the method (did research lead mainstream?).
export const BACKTEST = [
  { name: "High-bandwidth flash (HBF)", phrases: ["high bandwidth flash"], cats: [], newsQuery: '"high bandwidth flash"' },
  { name: "Humanoid robots", phrases: ["humanoid robot"], cats: ["cs.RO"], newsQuery: '"humanoid robot"' },
  { name: "Sodium-ion batteries", phrases: ["sodium-ion battery", "sodium ion battery"], cats: [], newsQuery: '"sodium-ion battery"' },
  { name: "Co-packaged optics", phrases: ["co-packaged optics"], cats: [], newsQuery: '"co-packaged optics"' },
  { name: "Glass-core substrates", phrases: ["glass core substrate", "glass interposer"], cats: [], newsQuery: '"glass core substrate"' },
];
