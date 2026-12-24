"use client";

import { AgGridReact } from "ag-grid-react";
import { useMemo } from "react";
import type { ColDef } from "ag-grid-community";
import { SECTORS } from "@/config/sectors";
import type { Theme } from "@/lib/types";
import { gridTheme } from "./SignalsGrid";
import { ImpactBadge, LinkBadge, SectorTag } from "./bits";

type Row = { name: string; ticker: string; country: string; sector: string; links: { theme: Theme; impact: "positive" | "negative" | "mixed"; rationale: string; link: "direct" | "inferred" }[]; net: number };

export default function CompanyExposure({ themes, onTheme }: { themes: Theme[]; onTheme: (id: string) => void }) {
  const rows = useMemo(() => {
    const meta = new Map(SECTORS.flatMap((s) => s.companies.map((c) => [c.ticker.toUpperCase(), { ...c, sector: s.id }])));
    const by = new Map<string, Row>();
    for (const t of themes)
      for (const c of t.companies) {
        const key = String(c.ticker).toUpperCase();
        const m = meta.get(key);
        const r = by.get(key) ?? { name: m?.name ?? c.name, ticker: c.ticker, country: m?.country ?? "—", sector: m?.sector ?? t.sectors[0], links: [], net: 0 };
        r.links.push({ theme: t, impact: c.impact, rationale: c.rationale, link: c.link });
        r.net += c.impact === "positive" ? 1 : c.impact === "negative" ? -1 : 0;
        by.set(key, r);
      }
    return [...by.values()];
  }, [themes]);

  const cols = useMemo<ColDef<Row>[]>(() => [
    { headerName: "Company", field: "name", pinned: "left", width: 200, cellClass: "font-medium" },
    { headerName: "Ticker", field: "ticker", width: 110, cellClass: "text-muted-foreground" },
    { headerName: "Country", field: "country", width: 100, cellClass: "text-muted-foreground" },
    { headerName: "Sector", field: "sector", width: 190, cellRenderer: ({ value }: { value: string }) => <SectorTag id={value} /> },
    { headerName: "Themes", colId: "n", width: 84, type: "rightAligned", valueGetter: ({ data }) => data?.links.length, sort: "desc" },
    {
      headerName: "Net", field: "net", width: 70, type: "rightAligned", headerTooltip: "+1 per positive link, −1 per negative",
      cellStyle: ({ value }) => ({ color: value > 0 ? "var(--up)" : value < 0 ? "var(--down)" : "var(--muted)", fontWeight: 600 }),
      valueFormatter: ({ value }) => (value > 0 ? `+${value}` : String(value)),
    },
    {
      headerName: "Linked themes (click to open)", colId: "links", flex: 1, minWidth: 400, sortable: false, autoHeight: true, wrapText: true,
      cellRenderer: ({ data }: { data: Row }) => (
        <div className="space-y-1 py-1.5 leading-snug">
          {data.links.map((l) => (
            <div key={l.theme.id} className="flex items-start gap-2" title={l.rationale}>
              <ImpactBadge impact={l.impact} /><LinkBadge link={l.link} />
              <button onClick={() => onTheme(l.theme.id)} className="text-left hover:text-gold">{l.theme.name}</button>
            </div>
          ))}
        </div>
      ),
    },
  ], [onTheme]);

  return (
    <div className="h-full w-full">
      <AgGridReact<Row> theme={gridTheme} rowData={rows} columnDefs={cols} getRowId={({ data }) => data.ticker}
        defaultColDef={{ sortable: true, resizable: true, filter: true }} />
    </div>
  );
}
