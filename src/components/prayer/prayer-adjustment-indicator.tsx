"use client";

import * as React from "react";
import { getHijriDate, getSunnahDayBadge } from "@/lib/prayer/hijri";
import type { PrayerSource } from "@/lib/prayer/types";

export function PrayerAdjustmentIndicator({ source, offsetMinutes = 2, date = new Date(), sunnahBadge }: { source: PrayerSource; offsetMinutes?: number; date?: Date; sunnahBadge?: string | null }) {
  const hijri = getHijriDate(date);
  const badge = sunnahBadge ?? getSunnahDayBadge(date, hijri.day, hijri.month)?.label ?? null;
  return <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground" aria-label="Penyesuaian jadwal Kemenag"><span className="rounded-full bg-primary/10 px-2 py-1 font-medium text-primary">{source === "myquran_kemenag" ? "Jadwal cached" : "Estimasi Adhan lokal"}</span><span>{offsetMinutes > 0 ? `Penyesuaian Kemenag +${offsetMinutes} menit` : "Tanpa penyesuaian tambahan"}</span>{badge && <span className="rounded-full bg-tertiary-container px-2 py-1 font-medium text-on-tertiary-container">{badge}</span>}</div>;
}
