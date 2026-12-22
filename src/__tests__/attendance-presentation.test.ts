import { describe, expect, it } from "vitest";
import {
  getAttendanceStatusPresentation,
  normalizeAttendanceClassification,
} from "@/modules/attendance/labels";

describe("attendance status presentation", () => {
  it.each([
    ["late", "Terlambat"],
    ["grace", "Toleransi"],
    ["on_time", "Tepat Waktu"],
    ["no_checkin", "Belum Presensi"],
  ])("maps %s to its Indonesian label, never a success or leave fallback", (status, label) => {
    const presentation = getAttendanceStatusPresentation(status);
    expect(presentation.label).toBe(label);
    expect(presentation.label).not.toBe("Izin Resmi");
    if (status !== "on_time") expect(presentation.label).not.toBe("Tepat Waktu");
  });

  it.each([
    ["excused", "Izin Resmi"],
    ["approved_leave", "Izin Resmi"],
    ["sick", "Sakit"],
  ])("maps approved leave status %s distinctly", (status, label) => {
    expect(getAttendanceStatusPresentation(status).label).toBe(label);
  });

  it("normalizes the approved_leave alias into the excused summary class", () => {
    expect(normalizeAttendanceClassification("approved_leave")).toBe("excused");
    expect(normalizeAttendanceClassification("unknown_enum")).toBeNull();
  });

  it("uses a neutral label for unknown raw statuses", () => {
    expect(getAttendanceStatusPresentation("unknown_enum").label).toBe("Status Tidak Dikenal");
  });
});
