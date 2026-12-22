export type PrayerSource = "myquran_kemenag" | "adhan_fallback";

export type PrayerName = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

export interface PrayerSchedule {
  dateWib: string;
  cityLabel: string;
  source: PrayerSource;
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface NextPrayer {
  name: PrayerName;
  label: string;
  time: string;
  countdownMs: number;
}
