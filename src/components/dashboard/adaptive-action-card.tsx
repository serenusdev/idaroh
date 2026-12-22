"use client";

import * as React from "react";
import { getJakartaMinutes } from "@/lib/prayer/solar-math";

interface AdaptiveActionCardProps {
  checkedIn: boolean;
  graceCutoffTime?: string;
  now?: Date;
  isProcessing?: boolean;
  onCheckIn: () => void;
  onOpenLeave: () => void;
  mutabaahDone?: boolean;
  reportDone?: boolean;
}

function parseMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function AdaptiveActionCard({
  checkedIn,
  graceCutoffTime = "08:15",
  now: nowOverride,
  isProcessing = false,
  onCheckIn,
  onOpenLeave,
  mutabaahDone = false,
  reportDone = false,
}: AdaptiveActionCardProps) {
  const [now, setNow] = React.useState(nowOverride ?? new Date());
  React.useEffect(() => {
    if (nowOverride) {
      setNow(nowOverride);
      return;
    }
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, [nowOverride]);

  const isLate = getJakartaMinutes(now) > parseMinutes(graceCutoffTime);
  const progress = checkedIn ? (100 + (mutabaahDone ? 100 : 0) + (reportDone ? 100 : 0)) / 3 : 0;
  const remainingMinutes = Math.max(0, parseMinutes(graceCutoffTime) - getJakartaMinutes(now));

  if (checkedIn) {
    return (
      <section className="rounded-xl border border-success/25 bg-success/5 p-4" aria-label="Progres harian santri">
        <div className="flex items-center gap-3">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center">
            <svg viewBox="0 0 42 42" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="21" cy="21" r="17" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="3" pathLength="100" />
              <circle cx="21" cy="21" r="17" fill="none" stroke="currentColor" strokeWidth="3" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - progress} strokeLinecap="round" className="text-success" />
            </svg>
            <span className="text-xs font-bold text-success">{Math.round(progress)}%</span>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-success">Progres Harian Santri</p>
            <h3 className="mt-0.5 text-base font-bold text-on-surface">Presensi sudah tercatat</h3>
            <p className="mt-1 text-xs text-muted-foreground">{mutabaahDone ? "Mutaba'ah selesai" : "Mutaba'ah belum diisi"} · {reportDone ? "Laporan terkirim" : "Laporan sebelum 21:00 WIB"}</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`rounded-xl border p-4 ${isLate ? "border-error/30 bg-error-container/20" : "border-primary/25 bg-primary/5"}`} aria-label={isLate ? "Presensi terlambat" : "Presensi tepat waktu"}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className={`text-[11px] font-semibold uppercase tracking-wide ${isLate ? "text-error" : "text-primary"}`}>{isLate ? "Presensi terlambat" : "Presensi tepat waktu"}</p>
          <h3 className="mt-0.5 text-base font-bold text-on-surface">{isLate ? "Catat kondisi hari ini" : "Mulai hari dengan presensi"}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{isLate ? "Batas toleransi sudah lewat." : `${remainingMinutes} menit tersisa sampai ${graceCutoffTime} WIB`}</p>
        </div>
        <span className={`material-symbols-outlined text-3xl ${isLate ? "text-error" : "text-primary"}`} aria-hidden="true">{isLate ? "alarm" : "how_to_reg"}</span>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onCheckIn} disabled={isProcessing} className={`h-11 flex-1 rounded-lg text-sm font-semibold text-on-primary transition-transform duration-150 ease-out active:scale-[0.99] disabled:opacity-60 ${isLate ? "bg-error" : "bg-primary"}`}>
          {isProcessing ? "Mencatat…" : isLate ? "Presensi Terlambat" : "Presensi Tepat Waktu"}
        </button>
        {isLate && <button type="button" onClick={onOpenLeave} className="h-11 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-on-surface">Ajukan Izin / Sakit</button>}
      </div>
    </section>
  );
}
