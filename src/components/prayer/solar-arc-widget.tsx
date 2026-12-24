"use client";

import * as React from "react";
import { getNextPrayer, getSolarArcPosition, getTimePhase, getTimePhaseLabel, parsePrayerTime } from "@/lib/prayer/solar-math";
import type { PrayerSchedule } from "@/lib/prayer/types";
import { PrayerAdjustmentIndicator } from "./prayer-adjustment-indicator";

interface SolarArcWidgetProps {
  schedule: PrayerSchedule;
  now?: Date;
  compact?: boolean;
}

const phaseColors = {
  fajr: "#8b5cf6",
  day: "#0f9f6e",
  dusk: "#d97706",
  night: "#64748b",
} as const;

const prayerItems = [
  ["fajr", "Subuh"],
  ["sunrise", "Terbit"],
  ["dhuhr", "Dzuhur"],
  ["asr", "Ashar"],
  ["maghrib", "Maghrib"],
  ["isha", "Isya"],
] as const;

function countdownLabel(countdownMs: number): string {
  const minutes = Math.max(0, Math.floor(countdownMs / 60_000));
  if (minutes < 60) return `${minutes}m lagi`;
  return `${Math.floor(minutes / 60)}j ${minutes % 60}m lagi`;
}

export function SolarArcWidget({ schedule, now: nowOverride, compact = false }: SolarArcWidgetProps) {
  const [now, setNow] = React.useState(nowOverride ?? new Date());

  React.useEffect(() => {
    if (nowOverride) {
      setNow(nowOverride);
      return;
    }
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, [nowOverride]);

  const phase = getTimePhase(now);
  const fajr = parsePrayerTime(schedule.dateWib, schedule.fajr);
  const isha = parsePrayerTime(schedule.dateWib, schedule.isha);
  const position = getSolarArcPosition(now, fajr, isha);
  const nextPrayer = getNextPrayer(now, schedule);
  const activeTime = nextPrayer?.name ?? (now.getTime() >= isha.getTime() ? "isha" : "fajr");
  const color = phaseColors[phase];
  const sourceLabel = schedule.source === "myquran_kemenag" ? "Sumber: Kemenag RI (cache)" : "Estimasi lokal (Adhan)";

  return (
    <section className={`rounded-xl border border-border bg-card ${compact ? "p-3" : "p-4"}`} aria-label="Jadwal sholat hari ini">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Jam matahari · {schedule.cityLabel}</p>
          <p className="mt-0.5 text-sm font-semibold text-on-surface">{getTimePhaseLabel(phase)}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-medium text-muted-foreground">Berikutnya</p>
          <p className="text-sm font-bold text-on-surface">{nextPrayer ? `${nextPrayer.label} ${nextPrayer.time}` : "Jadwal selesai"}</p>
          <p className="text-[11px] text-muted-foreground">{nextPrayer ? countdownLabel(nextPrayer.countdownMs) : "Kembali besok"}</p>
        </div>
      </div>

      <svg viewBox="0 0 280 120" className="h-auto w-full" role="img" aria-label="Progres lintasan matahari">
        <path d="M55 105 A85 85 0 0 1 225 105" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="2" strokeDasharray="4 5" />
        <path d="M55 105 A85 85 0 0 1 225 105" fill="none" stroke={color} strokeWidth="3" pathLength="100" strokeDasharray={`${position.progress * 100} 100`} strokeLinecap="round" />
        <circle cx="0" cy="0" r="5" fill={color} style={{ transform: `translate3d(${position.x}px, ${position.y}px, 0)` }} />
        <text x="140" y="103" textAnchor="middle" className="fill-current text-[10px] text-muted-foreground">
          {nextPrayer ? countdownLabel(nextPrayer.countdownMs) : "Selesai"}
        </text>
      </svg>

      <div className="grid grid-cols-6 gap-1 border-t border-border/70 pt-2">
        {prayerItems.map(([key, label]) => {
          const active = key === activeTime;
          const time = schedule[key];
          return (
            <div key={key} className={`rounded-md px-1 py-1 text-center ${active ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}>
              <p className="truncate text-[9px] font-semibold">{label}</p>
              <p className="text-[10px] tabular-nums">{time}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-right text-[9px] text-muted-foreground">{sourceLabel}</p>
      <PrayerAdjustmentIndicator source={schedule.source} offsetMinutes={schedule.source === "myquran_kemenag" ? 2 : 0} />
    </section>
  );
}
