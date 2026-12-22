import { createAdminClient } from "@/lib/supabase/admin";
import { getFallbackPrayerTimes } from "./fallback";
import type { PrayerSchedule } from "./types";

const DEFAULT_CITY_ID = "9872ed9fc22fc182d371c3e9ed316094";
const API_BASE = "https://api.myquran.com/v3/sholat/jadwal";

function monthKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}`;
}

function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

interface MyQuranRow {
  subuh?: string;
  terbit?: string;
  dzuhur?: string;
  ashar?: string;
  maghrib?: string;
  isya?: string;
}

interface MyQuranResponse {
  status?: boolean;
  data?: { kabko?: string; jadwal?: Record<string, MyQuranRow> };
}

function normalizeRow(dateWib: string, row: MyQuranRow, cityLabel: string): PrayerSchedule | null {
  if (!row.subuh || !row.terbit || !row.dzuhur || !row.ashar || !row.maghrib || !row.isya) return null;
  return {
    dateWib,
    cityLabel,
    source: "myquran_kemenag",
    fajr: row.subuh,
    sunrise: row.terbit,
    dhuhr: row.dzuhur,
    asr: row.ashar,
    maghrib: row.maghrib,
    isha: row.isya,
  };
}

function fallbackMonth(month: string): PrayerSchedule[] {
  return Array.from({ length: daysInMonth(month) }, (_, index) => {
    const dateWib = `${month}-${String(index + 1).padStart(2, "0")}`;
    return getFallbackPrayerTimes(new Date(`${dateWib}T12:00:00+07:00`));
  });
}

export async function syncPrayerTimesMonth(date: Date = new Date()): Promise<{ source: PrayerSchedule["source"]; count: number }> {
  const month = monthKey(date);
  const cityId = process.env.PRAYER_CITY_ID || DEFAULT_CITY_ID;
  const cityLabel = process.env.PRAYER_CITY_LABEL || "Cirebon";
  let rows: PrayerSchedule[];
  try {
    const response = await fetch(`${API_BASE}/${cityId}/${month}?tz=Asia%2FJakarta`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`MyQuran returned ${response.status}`);
    const body = (await response.json()) as MyQuranResponse;
    const remoteRows = Object.entries(body.data?.jadwal ?? {})
      .map(([dateWib, row]) => normalizeRow(dateWib, row, body.data?.kabko || cityLabel))
      .filter((row): row is PrayerSchedule => row !== null);
    if (remoteRows.length === 0) throw new Error("MyQuran returned no usable prayer rows");
    rows = remoteRows;
  } catch (error) {
    console.warn("Prayer schedule sync fell back to Adhan:", error instanceof Error ? error.message : error);
    rows = fallbackMonth(month);
  }

  const supabase = createAdminClient();
  const cacheRows = rows.map((row) => ({
    date: row.dateWib,
    city_label: row.cityLabel,
    source: row.source,
    fajr: row.fajr,
    sunrise: row.sunrise,
    dhuhr: row.dhuhr,
    asr: row.asr,
    maghrib: row.maghrib,
    isha: row.isha,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await supabase.from("prayer_times_cache").upsert(cacheRows, { onConflict: "date" });
  if (error) throw error;
  return { source: rows[0]?.source ?? "adhan_fallback", count: rows.length };
}

export async function getPrayerTimesForDate(date: Date = new Date()): Promise<PrayerSchedule> {
  const dateWib = date.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const fallback = getFallbackPrayerTimes(date);
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.from("prayer_times_cache").select("*").eq("date", dateWib).maybeSingle();
    if (error || !data) return fallback;
    return {
      dateWib,
      cityLabel: data.city_label,
      source: data.source,
      fajr: data.fajr,
      sunrise: data.sunrise,
      dhuhr: data.dhuhr,
      asr: data.asr,
      maghrib: data.maghrib,
      isha: data.isha,
    } as PrayerSchedule;
  } catch {
    return fallback;
  }
}
