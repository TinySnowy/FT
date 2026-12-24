import { jsonrepair } from "jsonrepair";
import data from "../../../../data/signals.json";
import type { Dataset } from "@/lib/types";

// "Ask the radar": answers a question using only the current snapshot's themes and signals,
// citing the signals it used. One OpenRouter call per question; capped to protect the key.
const MODEL = process.env.ASK_MODEL ?? "deepseek/deepseek-v4-flash";
const DAILY_CAP = Number(process.env.ASK_DAILY_CAP ?? 150);
const PER_IP_HOURLY = 20;

const usage = { day: "", count: 0 };
const perIp = new Map<string, { hour: number; n: number }>();

const d = data as unknown as Dataset;
const context = [
  "THEMES",
  ...d.themes.map((t) =>
    `[T:${t.id}] ${t.name} | status ${t.status} | ${t.type} | sectors ${t.sectors.join(",")} | ${t.summary} | implication: ${t.sectorImplication} | companies: ${t.companies.map((c) => `${c.name} (${c.impact})`).join("; ")}`),
  "",
  "SIGNALS",
  ...d.signals.map((s) => `[S:${s.id}] ${s.date} | ${s.source} | ${s.sectors.join(",")} | ${s.headline}: ${s.whatIsNew}`),
].join("\n");

const SYSTEM = `You answer questions from an emerging-markets equity analyst using ONLY the radar snapshot below (generated ${d.generatedAt}, covering the last ${d.windowDays} days).
Rules:
- Use only the snapshot. If it does not contain the answer, say so plainly; do not use outside knowledge for facts or numbers.
- Be concise and direct: a short answer first, then up to 6 bullets.
- Cite every factual claim with the exact bracketed ids, e.g. [S:arxiv:2612.12345v1] or [T:theme-id].
- Mention affected listed companies and the direction of impact when relevant.
Return JSON: {"answer":"markdown text with [S:...] / [T:...] citations"}

${context}`;

export async function POST(req: Request) {
  const { question } = await req.json().catch(() => ({ question: "" }));
  const q = String(question ?? "").trim().slice(0, 500);
  if (!q) return Response.json({ error: "Ask a question." }, { status: 400 });
  if (!process.env.OPENROUTER_API_KEY) return Response.json({ error: "Ask is not configured on this deployment." }, { status: 503 });

  const today = new Date().toISOString().slice(0, 10);
  if (usage.day !== today) { usage.day = today; usage.count = 0; }
  if (usage.count >= DAILY_CAP) return Response.json({ error: "Daily question limit reached for this demo." }, { status: 429 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const hour = Math.floor(Date.now() / 3_600_000);
  const rec = perIp.get(ip);
  if (rec && rec.hour === hour && rec.n >= PER_IP_HOURLY) return Response.json({ error: "Too many questions this hour; try again later." }, { status: 429 });
  perIp.set(ip, rec && rec.hour === hour ? { hour, n: rec.n + 1 } : { hour, n: 1 });
  usage.count++;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 1200,
      response_format: { type: "json_object" },
      reasoning: { enabled: false },
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: q }],
    }),
  }).catch(() => null);
  if (!res?.ok) return Response.json({ error: "The model did not respond; please retry." }, { status: 502 });
  const raw: string = (await res.json()).choices?.[0]?.message?.content ?? "";
  const body = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  let answer = "";
  try { answer = JSON.parse(body).answer; } catch { try { answer = JSON.parse(jsonrepair(body)).answer; } catch { answer = raw; } }
  return Response.json({ answer, model: MODEL, remainingToday: DAILY_CAP - usage.count });
}
