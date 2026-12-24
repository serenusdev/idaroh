// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { calculateAttendanceBreakdown, clampRate } from "@/lib/analytics/attendance-ratio";
import { aggregatePeriod, getPeriodBounds } from "@/lib/analytics/period-aggregation";
import { createSummaryDocument, createSummarySvg } from "@/lib/analytics/summary-export";
import { validateResourceDocument } from "@/lib/resources/document";
import { Avatar } from "@/components/ui/avatar";

describe("Sprint F — analytics, resource documents, IAM avatars", () => {
  it("keeps attendance ratio within the active roster", () => {
    const result = calculateAttendanceBreakdown({
      rosterIds: ["a", "a", "b", "c"],
      records: [{ userId: "a", classification: "on_time" }, { userId: "a", classification: "late" }, { userId: "b", classification: "grace" }, { userId: "outside", classification: "late" }],
    });
    expect(result.required).toBe(3);
    expect(result.checkedIn).toBe(2);
    expect(result.rate).toBeLessThanOrEqual(100);
    expect(clampRate(4, 3)).toBe(100);
    expect(clampRate(1, 0)).toBe(0);
  });

  it("aggregates one month and semester deterministically", () => {
    const month = getPeriodBounds("2026-12-22", "month");
    const semester = getPeriodBounds("2026-12-22", "semester");
    expect(month.from).toBe("2026-11-23");
    expect(semester.from).toBe("2026-06-23");
    const summary = aggregatePeriod([{ date: month.from, checkedIn: 2, required: 3 }, { date: month.from, checkedIn: 99 }, { date: month.to, reports: 4 }], month);
    expect(summary).toEqual({ checkedIn: 2, required: 3, reports: 4, tasks: 0 });
  });

  it("produces stable SVG and document outputs", () => {
    const data = { period: { from: "2026-12-01", to: "2026-12-22" }, roster: 3, checkedIn: 4, reports: 2, tasks: 1 };
    expect(createSummarySvg(data)).toContain("Presensi 100%");
    expect(createSummaryDocument(data, "csv")).toBe("metrik,nilai,periode_dari,periode_sampai,roster\npresensi,3,2026-12-01,2026-12-22,3\nlaporan,2,2026-12-01,2026-12-22,3\ntugas,1,2026-12-01,2026-12-22,3");
  });

  it("validates PDF/document uploads before StorageAdapter", () => {
    expect(validateResourceDocument({ type: "application/pdf", size: 10 })).toEqual({ ok: true });
    expect(validateResourceDocument({ type: "image/png", size: 10 }).ok).toBe(false);
    expect(validateResourceDocument({ type: "application/pdf", size: 11 * 1024 * 1024 }).ok).toBe(false);
  });

  it("renders IAM avatar and safely falls back to initials on load failure", () => {
    render(<Avatar src="/api/files/avatar" fallback="Nadia Rahma" alt="Foto Nadia" />);
    const image = screen.getByAltText("Foto Nadia");
    fireEvent.error(image);
    expect(screen.getByText("NR")).toBeTruthy();
  });
});

