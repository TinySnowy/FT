"use client";

import { SOURCE_TYPES } from "@/config/sectors";
import type { Signal, Theme } from "@/lib/types";
import { TYPE_COLORS } from "./charts";
import { StatusBadge, Tip } from "./bits";

// One aligned row per theme: evidence bar (signals, coloured by source type) and mainstream coverage,
// grouped into "not yet in mainstream" vs "already covered" and sorted by score within each group.
export default function EvidenceTable({ themes, signals, onTheme }: { themes: Theme[]; signals: Signal[]; onTheme: (id: string) => void }) {
  const type = new Map(signals.map((s) => [s.id, s.sourceType]));
  const maxSignals = Math.max(1, ...themes.map((t) => t.signalIds.length));
  const groups = [
    { title: "Not yet in mainstream news", sub: "no major-outlet articles in 90 days", rows: themes.filter((t) => t.crowding.majorOutlets <= 0) },
    { title: "Already covered", sub: "at least one major-outlet article", rows: themes.filter((t) => t.crowding.majorOutlets > 0) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {Object.entries(SOURCE_TYPES).map(([k, label]) => (
          <span key={k} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: TYPE_COLORS[k] }} />{label}</span>
        ))}
      </div>
      {groups.map((g) => g.rows.length > 0 && (
        <div key={g.title}>
          <div className="mb-1.5 flex items-baseline gap-2 border-b border-border pb-1.5">
            <h3 className="text-[12px] font-semibold">{g.title}</h3>
            <span className="text-[11px] text-muted-foreground">{g.sub} · {g.rows.length} themes</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(120px,32%)_64px_96px] items-center gap-x-4 px-1 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Theme</span><span>Supporting signals</span><span className="text-right">Major news</span><span>Status</span>
          </div>
          <ul>
            {g.rows.map((t) => {
              const mix = t.signalIds.reduce<Record<string, number>>((a, id) => { const k = type.get(id) ?? "other"; a[k] = (a[k] ?? 0) + 1; return a; }, {});
              const n = t.signalIds.length;
              return (
                <li key={t.id}>
                  <button onClick={() => onTheme(t.id)}
                    className="grid w-full grid-cols-[minmax(0,1fr)_minmax(120px,32%)_64px_96px] items-center gap-x-4 rounded-md px-1 py-1.5 text-left hover:bg-secondary">
                    <span className="truncate text-[12.5px]" title={t.name}>{t.name}</span>
                    <Tip content={Object.entries(mix).map(([k, v]) => `${SOURCE_TYPES[k as keyof typeof SOURCE_TYPES] ?? k}: ${v}`).join(" · ")}>
                      <span className="flex items-center gap-2">
                        <span className="flex h-2.5 overflow-hidden rounded-full bg-secondary" style={{ width: `${Math.max(6, (n / maxSignals) * 100)}%` }}>
                          {Object.entries(mix).map(([k, v]) => <span key={k} style={{ width: `${(v / n) * 100}%`, background: TYPE_COLORS[k] ?? "#6b7686" }} />)}
                        </span>
                        <span className="num text-[11px] text-muted-foreground">{n}</span>
                      </span>
                    </Tip>
                    <span className={`num text-right text-[12px] ${t.crowding.majorOutlets > 5 ? "text-down" : t.crowding.majorOutlets > 0 ? "text-gold" : "text-up"}`}>
                      {t.crowding.majorOutlets < 0 ? "—" : t.crowding.majorOutlets}
                    </span>
                    <span><StatusBadge status={t.status} title={t.statusReason} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
