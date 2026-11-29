import { describe, expect, it } from "vitest";
import { buildActivitySummaries } from "@/modules/report-cards/activity-summary";

describe("ReadOnlyKysely report-card activity aggregation", () => {
  it("aggregates attendance, approved exceptions, distinct completed tasks and submitted reports per linked profile", () => {
    const summaries = buildActivitySummaries([
      { id: "student-a", profile_id: "profile-a" },
      { id: "student-b", profile_id: "profile-b" },
      { id: "student-offline", profile_id: null },
    ], {
      attendance: [
        { user_id: "profile-a", classification: "on_time" },
        { user_id: "profile-a", classification: "grace" },
        { user_id: "profile-a", classification: "late" },
        { user_id: "profile-b", classification: "sick" },
        { user_id: "outside-scope", classification: "on_time" },
      ],
      exceptions: [{ user_id: "profile-a" }, { user_id: "profile-b" }, { user_id: "outside-scope" }],
      tasks: [
        { user_id: "profile-a", task_id: "task-1" },
        { user_id: "profile-a", task_id: "task-1" },
        { user_id: "profile-b", task_id: "task-2" },
      ],
      reports: [{ user_id: "profile-a" }, { user_id: "profile-a" }, { user_id: "profile-b" }],
      violations: [
        { user_id: "profile-a", severity_points: 3 },
        { user_id: "profile-a", severity_points: 5 },
        { user_id: "outside-scope", severity_points: 5 },
      ],
    }, "2026-11-29 12:00:00 WIB");

    expect(summaries).toEqual([
      { student_id: "student-a", attendance_summary: { source: "auto_idaroh", present: 2, late: 1, excused: 1, tasks_completed: 1, reports_submitted: 2, violations_count: 2, violations_points: 8, synced_at_wib: "2026-11-29 12:00:00 WIB" } },
      { student_id: "student-b", attendance_summary: { source: "auto_idaroh", present: 0, late: 0, excused: 1, tasks_completed: 1, reports_submitted: 1, violations_count: 0, violations_points: 0, synced_at_wib: "2026-11-29 12:00:00 WIB" } },
    ]);
  });
});