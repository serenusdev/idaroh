"use client";

import * as React from "react";
import { getTodayWib } from "@/lib/prayer/client-cache";
import { getHijriDate, getSunnahDayBadge } from "@/lib/prayer/hijri";
import { getNextPrayer } from "@/lib/prayer/solar-math";
import type { PrayerSchedule } from "@/lib/prayer/types";

interface MorningBriefModalProps {
  userId: string;
  userName: string;
  prayerSchedule: PrayerSchedule;
  checkedIn: boolean;
  pendingItems?: number;
}

export function morningBriefKey(userId: string, dateWib = getTodayWib()): string {
  return `idaroh:morning-brief:${userId}:${dateWib}`;
}

export function MorningBriefModal({ userId, userName, prayerSchedule, checkedIn, pendingItems = 0 }: MorningBriefModalProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [now] = React.useState(() => new Date());
  const dateWib = getTodayWib(now);

  const close = React.useCallback(() => {
    try { window.localStorage.setItem(morningBriefKey(userId, dateWib), "seen"); } catch { /* best effort */ }
    setIsOpen(false);
  }, [dateWib, userId]);

  React.useEffect(() => {
    try {
      if (!window.localStorage.getItem(morningBriefKey(userId, dateWib))) setIsOpen(true);
    } catch {
      setIsOpen(true);
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, dateWib, userId]);

  if (!isOpen) return null;
  const hijri = getHijriDate(now);
  const badge = getSunnahDayBadge(now, hijri.day, hijri.month);
  const nextPrayer = getNextPrayer(now, prayerSchedule);
  const dateLabel = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full" }).format(now);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-3 sm:items-center" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="morning-brief-title" className="view-enter w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-floating">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Morning brief · IDAROH</p>
            <h2 id="morning-brief-title" className="mt-1 text-xl font-bold text-on-surface">Assalamu&apos;alaikum, {userName}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{dateLabel} · {hijri.label}</p>
          </div>
          <button type="button" onClick={close} aria-label="Tutup morning brief" className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground">×</button>
        </div>
        {badge && <span className="mt-3 inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">{badge.label}</span>}
        <div className="mt-4 space-y-2 border-y border-border py-3 text-sm">
          <p><span className="mr-2 text-success">●</span>Presensi: {checkedIn ? "sudah tercatat" : "belum tercatat"}</p>
          <p><span className="mr-2 text-tertiary">●</span>Tugas / laporan: {pendingItems > 0 ? `${pendingItems} hal perlu ditinjau` : "tidak ada antrean baru"}</p>
          <p><span className="mr-2 text-primary">●</span>Sholat berikutnya: {nextPrayer ? `${nextPrayer.label} pukul ${nextPrayer.time}` : "jadwal hari ini selesai"}</p>
        </div>
        <button type="button" onClick={close} className="mt-4 h-11 w-full rounded-lg bg-primary text-sm font-semibold text-on-primary">Mulai Hari Ini</button>
      </section>
    </div>
  );
}
