"use client";

import * as React from "react";
import type { AttendanceRecordItem } from "@/modules/attendance/types";
import { getAttendanceStatusPresentation } from "@/modules/attendance/labels";

const WEEKDAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;
function dateWib(date: Date) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date); }

export function AttendanceHistorySummary({ history, loading = false, error = false }: { history: AttendanceRecordItem[]; loading?: boolean; error?: boolean }) {
  const [expanded, setExpanded] = React.useState(false);
  const week = React.useMemo(() => {
    const today = new Date(`${dateWib(new Date())}T12:00:00+07:00`);
    const monday = new Date(today);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    return WEEKDAY_LABELS.map((label, index) => { const date = new Date(monday); date.setUTCDate(monday.getUTCDate() + index); return { label, date: dateWib(date) }; });
  }, []);
  const byDate = React.useMemo(() => new Map(history.map((item) => [item.dateStr, item])), [history]);
  return <section aria-label="Ringkasan Kehadiran" className="space-y-3">
    <div className="flex items-center justify-between gap-3"><h3 className="font-headline-sm text-headline-sm font-semibold text-on-surface">Ringkasan Kehadiran</h3><button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex items-center gap-1 rounded-lg border border-border/40 bg-surface-container-low px-2.5 py-1 text-on-surface transition-transform duration-150 hover:-translate-y-0.5"><span className="text-[12px] font-semibold">30 record terakhir</span><span className="material-symbols-outlined text-[16px]" aria-hidden="true">{expanded ? "expand_less" : "expand_more"}</span></button></div>
    <div><p className="mb-2 text-[12px] text-muted-foreground">Pekan Berjalan</p><div className="grid grid-cols-7 gap-1.5 text-center">{week.map(({ label, date }) => { const item = byDate.get(date); const status = item ? getAttendanceStatusPresentation(item.classification) : null; return <div key={label} title={item ? `${item.dateFormatted}: ${status?.label}` : `${label}: Belum ada record`} className={`flex flex-col items-center rounded-[14px] p-2 ${item ? "border border-primary/30 bg-primary/10" : "border border-border/30 bg-surface-container-low"}`}><span className="text-[11px] text-muted-foreground">{label}</span><span className="my-0.5 text-xs font-semibold text-on-surface">{item ? item.timeStr.replace(" WIB", "") : "-"}</span><span className="material-symbols-outlined text-[16px] text-muted-foreground">{status?.icon ?? "remove"}</span></div>; })}</div></div>
    {expanded && <div className="space-y-2 rounded-xl border border-border bg-surface-container-low p-3" aria-label="Riwayat 30 record terakhir">{loading ? <p className="text-sm text-muted-foreground">Memuat riwayat presensi…</p> : error ? <p role="alert" className="text-sm text-error">Riwayat presensi gagal dimuat.</p> : history.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada riwayat presensi tercatat.</p> : history.map((item) => { const status = getAttendanceStatusPresentation(item.classification); return <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-2 last:border-0"><div><p className="text-sm font-semibold text-on-surface">{item.dateFormatted}</p><p className="text-xs text-muted-foreground">{item.timeStr} · {item.sessionTitle}</p></div><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${status.badgeClass}`}>{status.label}</span></div>; })}</div>}
  </section>;
}
