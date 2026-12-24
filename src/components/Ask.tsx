"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Dataset } from "@/lib/types";

const EXAMPLES = [
  "What is happening in Korean and Taiwanese memory?",
  "Which themes are negative for listed EM companies, and why?",
  "Summarise the most important robotics developments for a PM.",
  "Any signals on batteries or EV charging in China?",
];

// Renders the answer and turns [S:id] / [T:id] citations into links.
function Answer({ text, data, onTheme }: { text: string; data: Dataset; onTheme: (id: string) => void }) {
  const sig = new Map(data.signals.map((s) => [s.id, s]));
  const parts = text.split(/(\[[ST]:[^\]]+\])/g);
  return (
    <div className="whitespace-pre-wrap text-[14px] leading-relaxed">
      {parts.map((p, i) => {
        const m = p.match(/^\[([ST]):([^\]]+)\]$/);
        if (!m) return <span key={i}>{p.replace(/\*\*(.+?)\*\*/g, "$1")}</span>;
        if (m[1] === "T") {
          const t = data.themes.find((x) => x.id === m[2]);
          return <button key={i} onClick={() => onTheme(m[2])} className="mx-0.5 rounded bg-gold/15 px-1 text-[11px] text-gold hover:bg-gold/25">{t ? t.name.slice(0, 40) : "theme"}</button>;
        }
        const s = sig.get(m[2]);
        return s
          ? <a key={i} href={s.url} target="_blank" title={s.headline} className="mx-0.5 rounded bg-secondary px-1 text-[11px] text-sky-300 hover:bg-accent">{s.source}</a>
          : <span key={i} className="text-[11px] text-muted-foreground">[source]</span>;
      })}
    </div>
  );
}

export default function Ask({ data, onTheme }: { data: Dataset; onTheme: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ q: string; answer?: string; error?: string; model?: string } | null>(null);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      const j = await r.json();
      setRes({ q: question, ...j });
    } catch {
      setRes({ q: question, error: "Request failed." });
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div>
        <h2 className="text-lg font-semibold">Ask the radar</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Questions are answered only from this run&apos;s {data.signals.length} signals and {data.themes.length} themes, with every claim linked to its source.
          It searches all signals, including the ones not grouped into a theme.
        </p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. What is changing in AI memory, and who is exposed?"
          className="h-11 flex-1 rounded-lg border border-input bg-card px-4 text-[14px] outline-none placeholder:text-muted-foreground focus:border-gold/60" />
        <Button type="submit" disabled={busy} className="h-11 px-5">{busy ? <Loader2 className="animate-spin" /> : <Send />}Ask</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((e) => (
          <Button key={e} variant="outline" size="sm" className="h-auto rounded-full py-1 text-[12px] font-normal" onClick={() => { setQ(e); ask(e); }}>{e}</Button>
        ))}
      </div>
      {busy && <p className="text-[13px] text-muted-foreground">Reading {data.signals.length} signals…</p>}
      {res && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-[12px] text-muted-foreground">Q: {res.q}</p>
            {res.error ? <p className="text-down">{res.error}</p> : <Answer text={res.answer ?? ""} data={data} onTheme={onTheme} />}
            {res.model && <p className="text-[10px] text-muted-foreground">{res.model.split("/").pop()}</p>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
