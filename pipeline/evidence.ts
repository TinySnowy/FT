// Code-measured evidence per theme: research momentum (arXiv), crowding (mainstream news),
// and patent activity (EPO OPS, when credentials are set). The LLM never produces these numbers.
import { XMLParser } from "fast-xml-parser";

const DAY = 86_400_000;
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stamp = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "") + "0000";

// ---------- arXiv momentum ----------
// arXiv asks for at most one request every 3 seconds, so calls go through a serial queue.
let arxivQueue = Promise.resolve();
function arxivCount(query: string): Promise<number> {
  const run = arxivQueue.then(async () => {
    await sleep(3100);
    const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&max_results=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    const m = (await res.text()).match(/<opensearch:totalResults>(\d+)</);
    if (!m) throw new Error("no count");
    return Number(m[1]);
  });
  arxivQueue = run.then(() => undefined, () => undefined);
  return run;
}

export type Momentum = { phrases: string[]; recent90: number; prior365: number; ratio: number | null; rawRatio: number | null };

// arXiv's own growth inflates every raw ratio, so ratios are divided by the growth of a neutral phrase.
let baseline: Promise<number> | null = null;
export function arxivBaseline(): Promise<number> {
  baseline ??= (async () => {
    const now = new Date(), d90 = new Date(now.getTime() - 90 * DAY), d455 = new Date(now.getTime() - 455 * DAY);
    const q = `abs:"we propose"`;
    const r = await arxivCount(`${q} AND submittedDate:[${stamp(d90)} TO ${stamp(now)}]`);
    const p = await arxivCount(`${q} AND submittedDate:[${stamp(d455)} TO ${stamp(d90)}]`);
    return p > 0 ? r / 90 / (p / 365) : 1;
  })().catch(() => 1);
  return baseline;
}

// Daily paper rate over the last 90 days vs the 365 days before that.
// cats: arXiv categories the theme's sector publishes in, so generic phrases don't count unrelated fields.
export async function momentum(phrases: string[], cats: string[] = []): Promise<Momentum | null> {
  const ps = phrases.filter(Boolean).slice(0, 3);
  if (!ps.length) return null;
  const phraseQ = ps.map((p) => `abs:"${p}"`).join(" OR ");
  const terms = cats.length ? `(${phraseQ}) AND (${cats.map((c) => `cat:${c}`).join(" OR ")})` : phraseQ;
  const now = new Date();
  const d90 = new Date(now.getTime() - 90 * DAY);
  const d455 = new Date(now.getTime() - 455 * DAY);
  try {
    const recent90 = await arxivCount(`(${terms}) AND submittedDate:[${stamp(d90)} TO ${stamp(now)}]`);
    const prior365 = await arxivCount(`(${terms}) AND submittedDate:[${stamp(d455)} TO ${stamp(d90)}]`);
    const rawRatio = prior365 > 0 ? recent90 / 90 / (prior365 / 365) : null;
    const growth = await arxivBaseline();
    const ratio = rawRatio == null ? null : Math.round((rawRatio / growth) * 100) / 100;
    return { phrases: ps, recent90, prior365, ratio, rawRatio: rawRatio == null ? null : Math.round(rawRatio * 100) / 100 };
  } catch {
    return null;
  }
}

// ---------- Crowding (mainstream coverage) ----------
// Google News RSS search. Its terms restrict automated use, so this is a prototype-only
// stand-in; GDELT is the production replacement (timed out when tested).
const MAJOR = /reuters|bloomberg|wall street journal|wsj|financial times|cnbc|new york times|bbc|guardian|forbes|associated press|ap news|the verge|techcrunch|nikkei|economist|washington post|cnn|business insider|yahoo finance/i;
const plain = new XMLParser();

export type Crowding = {
  provider: string; hits: number; majorOutlets: number; firstMajor: string | null;
  sample: { title: string; source: string; url: string; date: string }[];
};

// Google News silently returns empty feeds when queried too fast, so requests are spaced out
// and an empty result is retried before being believed.
let newsQueue = Promise.resolve();
async function newsItems(query: string): Promise<any[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:90d`)}&hl=en-US&gl=US&ceid=US:en`;
  const run = newsQueue.then(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await sleep(attempt === 0 ? 1500 : 6000);
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20_000) });
      const items: any[] = [plain.parse(await res.text()).rss?.channel?.item ?? []].flat();
      if (items.length) return items;
    }
    return [];
  });
  newsQueue = run.then(() => undefined, () => undefined);
  return run;
}

export async function crowding(query: string): Promise<Crowding> {
  const empty: Crowding = { provider: "Google News (90 days)", hits: -1, majorOutlets: -1, firstMajor: null, sample: [] };
  try {
    const items = await newsItems(query);
    const parsed = items.map((i) => ({
      title: String(i.title), source: String(i.source ?? ""), url: String(i.link),
      date: new Date(i.pubDate ?? Date.now()).toISOString().slice(0, 10),
    }));
    const majors = parsed.filter((p) => MAJOR.test(p.source)).sort((a, b) => a.date.localeCompare(b.date));
    return {
      ...empty, hits: parsed.length, majorOutlets: majors.length, firstMajor: majors[0]?.date ?? null,
      sample: (majors.length ? majors : parsed).slice(0, 3),
    };
  } catch {
    return empty;
  }
}

// ---------- Patents (EPO Open Patent Services) ----------
export type Patents = { recent12m: number; prior12m: number; applicants: string[] };

let epoToken: { value: string; exp: number } | null = null;
async function epoAuth(): Promise<string | null> {
  const key = process.env.EPO_KEY, secret = process.env.EPO_SECRET;
  if (!key || !secret) return null;
  if (epoToken && epoToken.exp > Date.now()) return epoToken.value;
  const res = await fetch("https://ops.epo.org/3.2/auth/accesstoken", {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error(`EPO auth ${res.status}`);
  const j = await res.json();
  epoToken = { value: j.access_token, exp: Date.now() + (Number(j.expires_in) - 60) * 1000 };
  return epoToken.value;
}

let epoQueue = Promise.resolve();
async function epoSearch(cql: string, biblio: boolean): Promise<{ total: number; body: any }> {
  const run = epoQueue.then(async () => {
    await sleep(700);
    const token = await epoAuth();
    const path = biblio ? "search/biblio" : "search";
    const res = await fetch(`https://ops.epo.org/3.2/rest-services/published-data/${path}?q=${encodeURIComponent(cql)}&Range=1-25`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/xml" },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 404) return { total: 0, body: null }; // OPS returns 404 for no results
    if (!res.ok) throw new Error(`EPO ${res.status}`);
    const body = xml.parse(await res.text());
    const total = Number(JSON.stringify(body).match(/"@total-result-count":"(\d+)"/)?.[1] ?? 0);
    return { total, body };
  });
  epoQueue = run.then(() => undefined, () => undefined);
  return run;
}

export const patentsEnabled = () => Boolean(process.env.EPO_KEY && process.env.EPO_SECRET);

export async function patents(phrases: string[]): Promise<Patents | null> {
  if (!patentsEnabled() || !phrases.length) return null;
  const terms = phrases.slice(0, 2).map((p) => `ta="${p.replace(/-/g, " ")}"`).join(" or ");
  const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const now = new Date(), y1 = new Date(now.getTime() - 365 * DAY), y2 = new Date(now.getTime() - 730 * DAY);
  try {
    const recent = await epoSearch(`(${terms}) and pd within "${ymd(y1)} ${ymd(now)}"`, true);
    const prior = await epoSearch(`(${terms}) and pd within "${ymd(y2)} ${ymd(y1)}"`, false);
    const names = [...JSON.stringify(recent.body ?? {}).matchAll(/"applicant-name":\{"name":"([^"]+)"/g)].map((m) => m[1].replace(/\s*\[[A-Z]{2}\]$/, "").trim());
    // OPS lists each applicant in original script and in English, with case/suffix variants: keep one Latin form.
    const key = (n: string) => n.toUpperCase().replace(/[.,]/g, "").replace(/\b(INC|CORP|CORPORATION|CO|LTD|LIMITED|LLC|GMBH|AG|SA|PLC)\b/g, "").replace(/\s+/g, " ").trim();
    const counts = new Map<string, { name: string; n: number }>();
    for (const n of names.filter((x) => /^[\x20-\x7E]+$/.test(x))) {
      const k = key(n);
      const c = counts.get(k) ?? { name: n, n: 0 };
      c.n++;
      counts.set(k, c);
    }
    const applicants = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 5).map((c) => c.name);
    return { recent12m: recent.total, prior12m: prior.total, applicants };
  } catch (e) {
    console.warn(`  patents failed: ${(e as Error).message}`);
    return null;
  }
}
