import { describe, expect, it } from "vitest";
import {
  auditedExportSchema,
  cronScheduleSchema,
  devicePlatformSchema,
  deviceTokenSchema,
  memberImportSchema,
  notificationPreferenceSchema,
  peopleReviewerAssignmentSchema,
  personalBioSchema,
  policySettingsSchema,
  resourceAdminInputSchema,
  resourceImportSchema,
  taskCommentSchema,
  teamMemberSchema,
} from "@/lib/validations";

const validResource = {
  name: "Panduan Supabase",
  slug: "panduan-supabase",
  description: "Dokumentasi internal",
  visibility: "internal" as const,
  status: "published" as const,
  tags: ["database"],
};

describe("validasi server AUD-05 Batch 2", () => {
  it("menolak resource kosong, tipe salah, enum invalid, dan batas panjang", () => {
    expect(resourceAdminInputSchema.safeParse({ ...validResource, name: " " }).success).toBe(false);
    expect(resourceAdminInputSchema.safeParse({ ...validResource, tags: "database" }).success).toBe(false);
    expect(resourceAdminInputSchema.safeParse({ ...validResource, status: "online" }).success).toBe(false);
    expect(resourceAdminInputSchema.safeParse({ ...validResource, description: "x".repeat(5001) }).success).toBe(false);
    expect(resourceImportSchema.safeParse({ fileName: "resources.csv", csv: "x".repeat(5_000_001) }).success).toBe(false);
  });

  it("menolak people dan operations dengan string kosong, tipe salah, enum invalid, dan batas panjang", () => {
    expect(teamMemberSchema.safeParse({ teamId: "", userId: "u-1", teamRole: "member" }).success).toBe(false);
    expect(teamMemberSchema.safeParse({ teamId: "t-1", userId: "u-1", teamRole: "owner" }).success).toBe(false);
    expect(peopleReviewerAssignmentSchema.safeParse({ revieweeId: "u-1", reviewerId: "u-2", kind: "unknown" }).success).toBe(false);
    expect(personalBioSchema.safeParse({ userId: "u-1", bio: "x".repeat(501) }).success).toBe(false);
    expect(memberImportSchema.safeParse({ fileName: "members.csv", csv: 123 }).success).toBe(false);
    expect(taskCommentSchema.safeParse({ taskId: "t-1", body: " ", mentionedUserIds: [] }).success).toBe(false);
    expect(taskCommentSchema.safeParse({ taskId: "t-1", body: "Komentar", mentionedUserIds: "u-2" }).success).toBe(false);
  });

  it("menolak analytics, notifications, dan cron dengan tipe atau enum invalid", () => {
    expect(auditedExportSchema.safeParse({ exportType: "xlsx", category: "presensi" }).success).toBe(false);
    expect(policySettingsSchema.safeParse({ name: "Kebijakan", attendanceCutoffTime: "25:00", attendanceGraceCutoffTime: "08:15", reportDeadlineTime: "21:00" }).success).toBe(false);
    expect(notificationPreferenceSchema.safeParse("true").success).toBe(false);
    expect(deviceTokenSchema.safeParse(123).success).toBe(false);
    expect(devicePlatformSchema.safeParse("desktop").success).toBe(false);
    expect(cronScheduleSchema.safeParse({ jobKey: "drop_database", timeWib: "07:30", daysOfWeek: [1], enabled: true }).success).toBe(false);
    expect(cronScheduleSchema.safeParse({ jobKey: "attendance_reminder", timeWib: "07:30", daysOfWeek: [7], enabled: true }).success).toBe(false);
  });
});
