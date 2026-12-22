import type { NextPrayer, PrayerName, PrayerSchedule } from "./types";

export type TimePhase = "fajr" | "day" | "dusk" | "night";

export interface SolarArcPosition {
  progress: number;
  theta: number;
  x: number;
  y: number;
}

const PHASE_LABELS: Record<TimePhase, string> = {
  fajr: "Selamat pagi / Fajar",
  day: "Semangat beraktivitas",
  dusk: "Menjelang petang",
  night: "Selamat malam / Istirahat",
};

const PRAYER_LABELS: Record<PrayerName, string> = {
  fajr: "Subuh",
  dhuhr: "Dzuhur",
  asr: "Ashar",
  maghrib: "Maghrib",
  isha: "Isya",
};

function jakartaParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hours: Number(get("hour")) % 24,
    minutes: Number(get("minute")),
  };
}

export function getJakartaMinutes(date: Date): number {
  const { hours, minutes } = jakartaParts(date);
  return hours * 60 + minutes;
}

export function getTimePhase(date: Date): TimePhase {
  const minutes = getJakartaMinutes(date);
  if (minutes >= 240 && minutes < 360) return "fajr";
  if (minutes >= 360 && minutes < 900) return "day";
  if (minutes >= 900 && minutes < 1095) return "dusk";
  return "night";
}

export function getTimePhaseLabel(phase: TimePhase): string {
  return PHASE_LABELS[phase];
}

export function parsePrayerTime(dateWib: string, time: string): Date {
  return new Date(`${dateWib}T${time}:00+07:00`);
}

export function getSolarArcPosition(
  now: Date,
  fajr: Date,
  isha: Date,
  cx = 140,
  cy = 105,
  radius = 85,
): SolarArcPosition {
  const denominator = isha.getTime() - fajr.getTime();
  const rawProgress = denominator > 0 ? (now.getTime() - fajr.getTime()) / denominator : 0;
  const progress = Math.min(1, Math.max(0, rawProgress));
  const theta = Math.PI * (1 - progress);
  return {
    progress,
    theta,
    x: cx + radius * Math.cos(theta),
    y: cy - radius * Math.sin(theta),
  };
}

export function getNextPrayer(now: Date, schedule: PrayerSchedule): NextPrayer | null {
  const prayers: Array<{ name: PrayerName; time: string }> = [
    { name: "fajr", time: schedule.fajr },
    { name: "dhuhr", time: schedule.dhuhr },
    { name: "asr", time: schedule.asr },
    { name: "maghrib", time: schedule.maghrib },
    { name: "isha", time: schedule.isha },
  ];
  const next = prayers
    .map((prayer) => ({ ...prayer, at: parsePrayerTime(schedule.dateWib, prayer.time) }))
    .find((prayer) => prayer.at.getTime() > now.getTime());
  if (!next) return null;
  return {
    name: next.name,
    label: PRAYER_LABELS[next.name],
    time: next.time,
    countdownMs: next.at.getTime() - now.getTime(),
  };
}

export function getPrayerLabel(name: PrayerName): string {
  return PRAYER_LABELS[name];
}
