import { getFallbackPrayerTimes } from "./fallback";
import type { PrayerSchedule } from "./types";

export function prayerCacheKey(dateWib: string): string {
  return `idaroh:prayer:v1:${dateWib}`;
}

export function getTodayWib(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function readPrayerSchedule(initial: PrayerSchedule | null, date: Date = new Date()): PrayerSchedule {
  const dateWib = getTodayWib(date);
  if (typeof window !== "undefined") {
    try {
      const cached = window.localStorage.getItem(prayerCacheKey(dateWib));
      if (cached) return JSON.parse(cached) as PrayerSchedule;
    } catch {
      // Storage is best-effort; SSR data or Adhan remains the immediate fallback.
    }
  }
  const schedule = initial?.dateWib === dateWib ? initial : getFallbackPrayerTimes(date);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(prayerCacheKey(dateWib), JSON.stringify(schedule));
    } catch {
      // Private browsing and storage quotas must not block the dashboard.
    }
  }
  return schedule;
}
