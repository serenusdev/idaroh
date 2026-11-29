export interface ActivityStudent {
  id: string;
  profile_id: string | null;
}

export interface ActivitySummarySources {
  attendance: Array<{ user_id: string; classification: string }>;
  exceptions: Array<{ user_id: string }>;
  tasks: Array<{ user_id: string; task_id: string }>;
  reports: Array<{ user_id: string }>;
  violations: Array<{ user_id: string; severity_points: number }>;
}

export interface ReportCardActivitySummary {
  student_id: string;
  attendance_summary: {
    source: "auto_idaroh";
    present: number;
    late: number;
    excused: number;
    tasks_completed: number;
    reports_submitted: number;
    violations_count: number;
    violations_points: number;
    synced_at_wib: string;
  };
}

export function buildActivitySummaries(
  students: ActivityStudent[],
  sources: ActivitySummarySources,
  syncedAtWib: string,
): ReportCardActivitySummary[] {
  const summaryByProfile = new Map<string, ReportCardActivitySummary["attendance_summary"]>();
  for (const student of students) {
    if (!student.profile_id) continue;
    summaryByProfile.set(student.profile_id, {
      source: "auto_idaroh",
      present: 0,
      late: 0,
      excused: 0,
      tasks_completed: 0,
      reports_submitted: 0,
      violations_count: 0,
      violations_points: 0,
      synced_at_wib: syncedAtWib,
    });
  }

  for (const row of sources.attendance) {
    const summary = summaryByProfile.get(row.user_id);
    if (!summary) continue;
    if (row.classification === "on_time" || row.classification === "grace") summary.present += 1;
    if (row.classification === "late") summary.late += 1;
  }
  for (const row of sources.exceptions) {
    const summary = summaryByProfile.get(row.user_id);
    if (summary) summary.excused += 1;
  }

  const completedTasks = new Map<string, Set<string>>();
  for (const row of sources.tasks) {
    const set = completedTasks.get(row.user_id) ?? new Set<string>();
    set.add(row.task_id);
    completedTasks.set(row.user_id, set);
  }
  for (const [userId, taskIds] of completedTasks) {
    const summary = summaryByProfile.get(userId);
    if (summary) summary.tasks_completed = taskIds.size;
  }
  for (const row of sources.reports) {
    const summary = summaryByProfile.get(row.user_id);
    if (summary) summary.reports_submitted += 1;
  }
  for (const row of sources.violations) {
    const summary = summaryByProfile.get(row.user_id);
    if (!summary) continue;
    summary.violations_count += 1;
    summary.violations_points += row.severity_points;
  }

  return students.flatMap((student) => {
    if (!student.profile_id) return [];
    const attendanceSummary = summaryByProfile.get(student.profile_id);
    return attendanceSummary ? [{ student_id: student.id, attendance_summary: attendanceSummary }] : [];
  });
}