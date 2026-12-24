export type AnalyticsPeriod = "month" | "semester";

export interface PeriodBounds { from: string; to: string; }

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Tanggal periode tidak valid");
  return date;
}

function formatWibDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);
}

export function getPeriodBounds(to: string, period: AnalyticsPeriod): PeriodBounds {
  const end = parseDate(to);
  const start = new Date(end);
  start.setMonth(start.getMonth() - (period === "month" ? 1 : 6));
  start.setDate(start.getDate() + 1);
  return { from: formatWibDate(start), to: formatWibDate(end) };
}

export interface AggregateRow { date: string; checkedIn?: number; required?: number; reports?: number; tasks?: number; }

export function aggregatePeriod(rows: AggregateRow[], bounds: PeriodBounds) {
  const deduped = new Map<string, AggregateRow>();
  for (const row of rows) {
    if (row.date >= bounds.from && row.date <= bounds.to && !deduped.has(row.date)) deduped.set(row.date, row);
  }
  return Array.from(deduped.values()).sort((a, b) => a.date.localeCompare(b.date)).reduce((total, row) => ({
    checkedIn: total.checkedIn + Math.max(0, row.checkedIn || 0),
    required: total.required + Math.max(0, row.required || 0),
    reports: total.reports + Math.max(0, row.reports || 0),
    tasks: total.tasks + Math.max(0, row.tasks || 0),
  }), { checkedIn: 0, required: 0, reports: 0, tasks: 0 });
}

