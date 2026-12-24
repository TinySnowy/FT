"use client";

import { AllCommunityModule, ModuleRegistry, colorSchemeDark, themeQuartz, type ColDef } from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useMemo } from "react";
import { fmtDate } from "@/lib/format";
import type { Signal, Theme } from "@/lib/types";
import { SectorTag, TypeBadge } from "./bits";

ModuleRegistry.registerModules([AllCommunityModule]);

export const gridTheme = themeQuartz.withPart(colorSchemeDark).withParams({
  backgroundColor: "#11151c", headerBackgroundColor: "#161b24", oddRowBackgroundColor: "#0f131a",
  borderColor: "#222a36", foregroundColor: "#d7dde6", headerTextColor: "#7d8898", accentColor: "#f0b429",
  fontSize: 12, headerFontSize: 11, rowHeight: 34, headerHeight: 32, spacing: 5, wrapperBorderRadius: 0,
  fontFamily: "var(--font-inter)",
});

export default function SignalsGrid({ signals, themes, onTheme }: { signals: Signal[]; themes: Theme[]; onTheme: (id: string) => void }) {
  const themeName = useMemo(() => new Map(themes.map((t) => [t.id, t.name])), [themes]);
  const cols = useMemo<ColDef<Signal>[]>(() => [
    { headerName: "Date", field: "date", width: 84, sort: "desc", valueFormatter: ({ value }) => fmtDate(value) },
    { headerName: "Type", field: "sourceType", width: 170, cellRenderer: ({ data }: { data: Signal }) => <TypeBadge type={data.sourceType} /> },
    { headerName: "Source", field: "source", width: 150, cellClass: "text-muted-foreground" },
    {
      headerName: "Development", field: "headline", flex: 2, minWidth: 280, tooltipField: "whatIsNew",
      cellRenderer: ({ data }: { data: Signal }) => <a href={data.url} target="_blank" className="hover:text-gold">{data.headline}</a>,
    },
    {
      headerName: "Sectors", field: "sectors", width: 200, valueFormatter: ({ value }) => (value as string[]).join(", "),
      cellRenderer: ({ data }: { data: Signal }) => <span className="flex gap-1">{data.sectors.map((s) => <SectorTag key={s} id={s} />)}</span>,
    },
    { headerName: "Nov.", field: "novelty", width: 66, type: "rightAligned", headerTooltip: "Novelty 1-5" },
    { headerName: "Rel.", field: "relevance", width: 62, type: "rightAligned", headerTooltip: "Investment relevance 1-5" },
    { headerName: "Signal", field: "metric", width: 130, cellClass: "text-muted-foreground", valueFormatter: ({ value }) => value ?? "" },
    {
      headerName: "Theme", colId: "theme", flex: 1, minWidth: 180,
      valueGetter: ({ data }) => (data?.themeId ? themeName.get(data.themeId) : "") ?? "",
      cellRenderer: ({ data, value }: { data: Signal; value: string }) =>
        value ? <button onClick={() => onTheme(data.themeId!)} className="truncate text-left text-muted-foreground hover:text-gold">{value}</button> : <span className="text-muted-foreground">—</span>,
    },
  ], [themeName, onTheme]);

  return (
    <div className="h-full w-full">
      <AgGridReact<Signal> theme={gridTheme} rowData={signals} columnDefs={cols} getRowId={({ data }) => data.id}
        defaultColDef={{ sortable: true, resizable: true, filter: true }} tooltipShowDelay={300} />
    </div>
  );
}
