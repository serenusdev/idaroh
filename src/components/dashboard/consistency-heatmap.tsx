"use client";

import * as React from "react";

export interface ConsistencyCell { date: string; value: number; detail?: string; }

export function ConsistencyHeatmap({ cells, title = "Konsistensi 12 minggu" }: { cells: ConsistencyCell[]; title?: string }) {
  const [selected, setSelected] = React.useState<ConsistencyCell | null>(null);
  if (cells.length === 0) return <section className="rounded-xl border border-border bg-card p-4" aria-label={title}><p className="text-sm font-semibold text-on-surface">{title}</p><p role="status" className="mt-4 rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">Belum ada aktivitas untuk divisualisasikan.</p></section>;
  return <section className="rounded-xl border border-border bg-card p-4" aria-label={title}><div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-on-surface">{title}</p><p className="text-xs text-muted-foreground">Tap sel untuk detail</p></div><div className="mt-3 grid grid-cols-12 gap-1.5" role="grid" aria-label="Heatmap konsistensi">{cells.map((cell) => <button key={cell.date} type="button" role="gridcell" title={`${cell.date}: ${cell.detail ?? `${cell.value}/4`}`} aria-label={`${cell.date}: ${cell.detail ?? `${cell.value}/4`}`} onClick={() => setSelected(cell)} className={`aspect-square rounded-sm border border-transparent transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring ${cell.value <= 0 ? "bg-muted" : cell.value === 1 ? "bg-primary/20" : cell.value === 2 ? "bg-primary/40" : cell.value === 3 ? "bg-primary/65" : "bg-primary"}`} />)}</div>{selected && <p role="status" className="mt-3 text-xs text-muted-foreground">{selected.date}: {selected.detail ?? `${selected.value}/4`}</p>}</section>;
}
