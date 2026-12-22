import { describe, expect, it } from "vitest";
import { dueAttendanceNotificationStages } from "@/lib/attendance/notification-stages";

describe("attendance notification timing", () => {
  it("sends the approaching-limit stage before the grace cutoff and the late stage after it", () => {
    expect(dueAttendanceNotificationStages(8 * 60 + 4).map(({ stage }) => stage)).toEqual([
      "0730_morning",
    ]);

    const approaching = dueAttendanceNotificationStages(8 * 60 + 5);
    expect(approaching.map(({ stage }) => stage)).toEqual(["0730_morning", "0805_near_limit"]);
    expect(approaching[1].body).toContain("mendekat");

    expect(dueAttendanceNotificationStages(8 * 60 + 15).some(({ stage }) => stage === "0816_late_alert")).toBe(false);
    const late = dueAttendanceNotificationStages(8 * 60 + 16).find(({ stage }) => stage === "0816_late_alert");
    expect(late?.body).toContain("telah berakhir");
    expect(late?.body).toContain("tercatat terlambat");
  });
});
