export interface HijriDateParts {
  day: number;
  month: number;
  year: number;
  label: string;
}

export type SunnahDayKind = "monday-thursday" | "ayyamul-bidh" | "persiapan-jumat";

function shiftedDate(date: Date, offsetDays: -1 | 0 | 1): Date {
  return new Date(date.getTime() + offsetDays * 86_400_000);
}

export function getHijriDate(date: Date = new Date(), offsetDays: -1 | 0 | 1 = 0): HijriDateParts {
  const shifted = shiftedDate(date, offsetDays);
  const locale = "id-ID-u-ca-islamic-umalqura";
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
  const parts = formatter.formatToParts(shifted);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const label = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(shifted);
  return { day: get("day"), month: get("month"), year: get("year"), label };
}

function jakartaWeekday(date: Date): number {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", weekday: "short" }).format(date);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
}

export function getSunnahDayBadge(
  date: Date,
  hijriDay: number,
  hijriMonth: number,
): { kind: SunnahDayKind; label: string } | null {
  const isRamadan = hijriMonth === 9;
  const isEidFitri = hijriMonth === 10 && hijriDay === 1;
  const isEidAdhaOrTasyrik = hijriMonth === 12 && hijriDay >= 10 && hijriDay <= 13;
  if (isRamadan || isEidFitri || isEidAdhaOrTasyrik) return null;
  if ([13, 14, 15].includes(hijriDay)) return { kind: "ayyamul-bidh", label: "Ayyamul Bidh" };
  if (jakartaWeekday(date) === 4) return { kind: "persiapan-jumat", label: "Persiapan Jumat" };
  if ([1, 4].includes(jakartaWeekday(date))) return { kind: "monday-thursday", label: "Puasa Senin–Kamis" };
  return null;
}
