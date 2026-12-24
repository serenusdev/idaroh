export interface AttendanceBreakdown {
  required: number;
  checkedIn: number;
  onTime: number;
  grace: number;
  late: number;
  excused: number;
  missing: number;
  rate: number;
}

export interface AttendanceInput {
  rosterIds: string[];
  records: Array<{ userId: string; classification?: string | null; excused?: boolean }>;
}

/** Deduplicates a roster and one attendance record per person for a WIB period. */
export function calculateAttendanceBreakdown(input: AttendanceInput): AttendanceBreakdown {
  const roster = new Set(input.rosterIds.filter(Boolean));
  const records = new Map<string, AttendanceInput["records"][number]>();
  for (const record of input.records) {
    if (roster.has(record.userId) && !records.has(record.userId)) records.set(record.userId, record);
  }
  const values = Array.from(records.values());
  const onTime = values.filter((item) => item.classification === "on_time").length;
  const grace = values.filter((item) => item.classification === "grace").length;
  const late = values.filter((item) => item.classification === "late").length;
  const excused = values.filter((item) => item.excused || item.classification === "excused").length;
  const checkedIn = Math.min(roster.size, values.length);
  const missing = Math.max(0, roster.size - checkedIn - excused);
  return {
    required: roster.size,
    checkedIn,
    onTime: Math.min(onTime, checkedIn),
    grace: Math.min(grace, checkedIn),
    late: Math.min(late, checkedIn),
    excused: Math.min(excused, roster.size),
    missing,
    rate: roster.size === 0 ? 0 : Math.min(100, Math.round((checkedIn / roster.size) * 100)),
  };
}

export function clampRate(value: number, denominator: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / denominator) * 100)));
}

