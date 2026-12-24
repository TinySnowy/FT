"use client";

import type { SourceType } from "@/config/sectors";
import { SECTORS, SOURCE_TYPES } from "@/config/sectors";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Dark popover-style tooltip around any inline element.
export function Tip({ content, children }: { content?: React.ReactNode; children: React.ReactElement }) {
  if (!content) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent className="max-w-xs border border-border bg-popover text-[11.5px] leading-snug text-popover-foreground [&>svg]:hidden">
        {content}
      </TooltipContent>
    </Tooltip>
  );
}

export function Panel({ title, right, children, className = "" }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("flex min-h-0 flex-col gap-0 overflow-hidden py-0", className)}>
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <h2 className="truncate text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {right}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </Card>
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
  return <Badge variant="outline" className={cn("h-5 rounded-md px-1.5 text-[10px] font-normal", TYPE_STYLE[type])}>{SOURCE_TYPES[type]}</Badge>;
}

export const sectorName = (id: string) => SECTORS.find((s) => s.id === id)?.name ?? id;

export function SectorTag({ id }: { id: string }) {
  return <Badge variant="secondary" className="h-5 rounded-md px-1.5 text-[10px] font-normal text-muted-foreground">{sectorName(id)}</Badge>;
}

export function ImpactBadge({ impact }: { impact: "positive" | "negative" | "mixed" }) {
  const s = impact === "positive" ? "bg-up/15 text-up" : impact === "negative" ? "bg-down/15 text-down" : "bg-gold/15 text-gold";
  return <Badge className={cn("h-5 rounded-md px-1.5 text-[10px] font-medium uppercase", s)}>{impact}</Badge>;
}

export function ScoreBar({ label, value, hint }: { label: string; value: number | null; hint?: string }) {
  return (
    <Tip content={hint}>
      <div className="cursor-help">
        <div className="flex justify-between text-[11px] text-muted-foreground"><span>{label}</span><span className="num text-foreground">{value ?? "n/a"}</span></div>
        <div className="mt-1 h-1.5 rounded-full bg-secondary"><div className="h-1.5 rounded-full bg-gold" style={{ width: `${value ?? 0}%` }} /></div>
      </div>
    </Tip>
  );
}

const STATUS_STYLE: Record<string, string> = {
  New: "bg-sky-500/15 text-sky-300",
  Accelerating: "bg-up/15 text-up",
  Broadening: "bg-violet-500/15 text-violet-300",
  Crowding: "bg-down/15 text-down",
  Fading: "bg-zinc-500/15 text-zinc-400",
  Emerging: "bg-teal-500/15 text-teal-300",
  Watch: "bg-zinc-500/15 text-zinc-300",
};

const STATUS_MEANING: Record<string, string> = {
  Accelerating: "Research rate at least 1.8× the prior year, with 5+ recent papers.",
  New: "Recent research with almost none in the prior year.",
  Emerging: "Seen in several non-research sources; no research footprint or major coverage yet.",
  Broadening: "Spreading across 3+ independent source types.",
  Crowding: "Already widely covered by mainstream outlets.",
  Fading: "Research rate falling against an established base.",
  Watch: "Not enough measurable evidence to classify yet.",
};

export function StatusBadge({ status, title }: { status: string; title?: string }) {
  return (
    <Tip content={<><b>{status}</b>: {STATUS_MEANING[status]}{title && <><br /><span className="text-muted-foreground">This theme: {title}</span></>}</>}>
      <Badge className={cn("h-5 cursor-help rounded-md px-1.5 text-[10px] font-semibold uppercase tracking-wide", STATUS_STYLE[status])}>{status}</Badge>
    </Tip>
  );
}

export function LinkBadge({ link }: { link: "direct" | "inferred" }) {
  return link === "direct" ? (
    <Tip content="Company is named in the evidence or is a patent applicant.">
      <Badge variant="outline" className="h-4 cursor-help rounded px-1 text-[9px] uppercase text-up border-up/40">direct</Badge>
    </Tip>
  ) : (
    <Tip content="Exposure inferred by the model from the company's business; not named in the evidence.">
      <Badge variant="outline" className="h-4 cursor-help rounded px-1 text-[9px] uppercase text-muted-foreground">inferred</Badge>
    </Tip>
  );
}
