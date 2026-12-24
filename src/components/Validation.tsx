"use client";

import dynamic from "next/dynamic";
import type { Dataset } from "@/lib/types";

const TimelineChart = dynamic(() => import("./charts").then((m) => m.TimelineChart), { ssr: false });

const fmtMonth = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

// Did research lead mainstream coverage for developments we already know about?
export default function Validation({ data }: { data: Dataset }) {
  const bt = data.backtest ?? [];
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-5">
      <div className="max-w-4xl">
        <h2 className="text-base font-semibold">Validation: does research lead the mainstream?</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          The radar assumes research and specialist activity rise before mainstream coverage. These are five known developments over 24 months:
          monthly arXiv papers (blue bars, adjusted by the share of sampled titles an LLM judged on-topic) against monthly mainstream articles (amber) and major-outlet
          articles (red). &ldquo;Lead&rdquo; is the gap between research reaching half its peak and the first major-outlet article. Five hand-picked topics illustrate the
          method; they do not prove it. The roadmap backtest replays dozens of themes, including ones that faded.
        </p>
      </div>
      {!bt.length && <p className="text-muted-foreground">Backtest not computed in this run.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {bt.map((b) => {
          const t = b.timeline;
          return (
            <section key={b.name} className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-semibold">{b.name}</h3>
                <span className="text-[11px] text-muted-foreground">
                  {t.leadMonths != null
                    ? <><span className={t.leadMonths > 0 ? "text-up" : "text-down"}>{t.leadMonths > 0 ? `research led by ${t.leadMonths} mo` : t.leadMonths === 0 ? "same month" : `mainstream led by ${-t.leadMonths} mo`}</span> · </>
                    : "lead n/a · "}
                  first major article {t.firstMajor ? fmtMonth(t.firstMajor) : "none in window"}
                </span>
              </div>
              <TimelineChart t={t} height={200} />
              <p className="text-[10px] text-muted-foreground">
                phrases: {b.phrases.map((p) => `“${p}”`).join(", ")} · on-topic share: research {t.precision.research != null ? `${Math.round(t.precision.research * 100)}%` : "n/a"},
                news {t.precision.mainstream != null ? `${Math.round(t.precision.mainstream * 100)}%` : "n/a"}
              </p>
            </section>
          );
        })}
      </div>
    </div>
  );
}
