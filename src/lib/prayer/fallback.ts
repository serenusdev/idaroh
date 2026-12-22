import { CalculationMethod, Coordinates, PrayerTimes } from "adhan";
import type { PrayerSchedule } from "./types";

export const DEFAULT_COORDINATES = { latitude: -6.732, longitude: 108.552 } as const;
export const DEFAULT_CITY_LABEL = "Cirebon";
const IKHTIYAT_MINUTES = 2;

function dateWib(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function formatWib(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

export function getFallbackPrayerTimes(
  date: Date = new Date(),
  coordinates: { latitude: number; longitude: number } = DEFAULT_COORDINATES,
): PrayerSchedule {
  const dateString = dateWib(date);
  const prayerDate = new Date(`${dateString}T12:00:00+07:00`);
  const params = CalculationMethod.Singapore();
  const prayerTimes = new PrayerTimes(new Coordinates(coordinates.latitude, coordinates.longitude), prayerDate, params);
  const adjusted = (value: Date) => formatWib(addMinutes(value, IKHTIYAT_MINUTES));
  return {
    dateWib: dateString,
    cityLabel: DEFAULT_CITY_LABEL,
    source: "adhan_fallback",
    fajr: adjusted(prayerTimes.fajr),
    sunrise: adjusted(prayerTimes.sunrise),
    dhuhr: adjusted(prayerTimes.dhuhr),
    asr: adjusted(prayerTimes.asr),
    maghrib: adjusted(prayerTimes.maghrib),
    isha: adjusted(prayerTimes.isha),
  };
}
