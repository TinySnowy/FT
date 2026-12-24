import type { SourceType } from "@/config/sectors";
import { SECTORS, SOURCE_TYPES } from "@/config/sectors";

export function Panel({ title, right, children, className = "" }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex min-h-0 flex-col border border-line bg-panel ${className}`}>
      <header className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <h2 className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</h2>
        {right}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

const TYPE_STYLE: Record<SourceType, string> = {
  research: "border-sky-500/40 text-sky-300",
  developer: "border-violet-500/40 text-violet-300",
  trade: "border-amber-500/40 text-amber-300",
  clinical: "border-rose-500/40 text-rose-300",
  community: "border-orange-500/40 text-orange-300",
  consumer: "border-emerald-500/40 text-emerald-300",
};

export function TypeBadge({ type }: { type: SourceType }) {
  return <span className={`inline-block whitespace-nowrap rounded border px-1.5 text-[10px] ${TYPE_STYLE[type]}`}>{SOURCE_TYPES[type]}</span>;
}

export const sectorName = (id: string) => SECTORS.find((s) => s.id === id)?.name ?? id;

export function SectorTag({ id }: { id: string }) {
  return <span className="inline-block whitespace-nowrap rounded bg-panel-2 px-1.5 text-[10px] text-muted">{sectorName(id)}</span>;
}

export function ImpactBadge({ impact }: { impact: "positive" | "negative" | "mixed" }) {
  const s = impact === "positive" ? "bg-up/15 text-up" : impact === "negative" ? "bg-down/15 text-down" : "bg-accent/15 text-accent";
  return <span className={`inline-block rounded px-1.5 text-[10px] font-medium uppercase ${s}`}>{impact}</span>;
}

export function ScoreBar({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div title={hint}>
      <div className="flex justify-between text-[10px] text-muted"><span>{label}</span><span className="num text-text">{value}</span></div>
      <div className="mt-0.5 h-1 rounded bg-line"><div className="h-1 rounded bg-accent" style={{ width: `${value}%` }} /></div>
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  New: "bg-sky-500/15 text-sky-300",
  Accelerating: "bg-up/15 text-up",
  Broadening: "bg-violet-500/15 text-violet-300",
  Crowding: "bg-down/15 text-down",
  Fading: "bg-zinc-500/15 text-zinc-400",
  Watch: "bg-zinc-500/15 text-zinc-300",
};

export function StatusBadge({ status, title }: { status: string; title?: string }) {
  return <span title={title} className={`inline-block whitespace-nowrap rounded px-1.5 text-[10px] font-semibold uppercase tracking-wide ${STATUS_STYLE[status] ?? ""}`}>{status}</span>;
}

export function LinkBadge({ link }: { link: "direct" | "inferred" }) {
  return link === "direct"
    ? <span title="Company is named in the evidence or is a patent applicant" className="rounded border border-up/40 px-1 text-[9px] uppercase text-up">direct</span>
    : <span title="Exposure inferred by the model from the company's business; not named in the evidence" className="rounded border border-line px-1 text-[9px] uppercase text-muted">inferred</span>;
}
