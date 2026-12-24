import type { OperationalAnalytics } from "@/modules/operations/actions";

export function normalizeOperationalAnalytics(input: Partial<OperationalAnalytics> | null | undefined, period: { from: string; to: string }): OperationalAnalytics {
  const raw = input || {};
  const attendance = raw.attendance || { population: 0, checkedIn: 0, onTime: 0, grace: 0, late: 0 };
  const population = Math.max(0, Number(attendance.population) || 0);
  const checkedIn = Math.min(population, Math.max(0, Number(attendance.checkedIn) || 0));
  return {
    period: { from: raw.period?.from || period.from, to: raw.period?.to || period.to },
    attendance: { population, checkedIn, onTime: Math.min(checkedIn, Math.max(0, Number(attendance.onTime) || 0)), grace: Math.min(checkedIn, Math.max(0, Number(attendance.grace) || 0)), late: Math.min(checkedIn, Math.max(0, Number(attendance.late) || 0)) },
    reports: { total: Math.max(0, Number(raw.reports?.total) || 0), submitted: Math.max(0, Number(raw.reports?.submitted) || 0), late: Math.max(0, Number(raw.reports?.late) || 0), reviewBacklog: Math.max(0, Number(raw.reports?.reviewBacklog) || 0) },
    tasks: { open: Math.max(0, Number(raw.tasks?.open) || 0), completed: Math.max(0, Number(raw.tasks?.completed) || 0), overdue: Math.max(0, Number(raw.tasks?.overdue) || 0) },
  };
}

