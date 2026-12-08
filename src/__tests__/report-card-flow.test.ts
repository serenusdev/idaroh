import { describe, expect, it } from "vitest";
import { canAdvanceReportCard, reportCardStatusLabel } from "@/modules/report-cards/state";

describe("digital report-card state machine", () => {
  it("allows only the next workflow transition", () => {
    expect(canAdvanceReportCard("draft", "verify")).toBe(true);
    expect(canAdvanceReportCard("draft", "publish")).toBe(false);
    expect(canAdvanceReportCard("verified", "verify")).toBe(false);
    expect(canAdvanceReportCard("verified", "publish")).toBe(true);
    expect(canAdvanceReportCard("published", "publish")).toBe(false);
  });

  it("keeps labels human-readable", () => {
    expect(reportCardStatusLabel("draft")).toBe("Draft");
    expect(reportCardStatusLabel("verified")).toBe("Terverifikasi");
    expect(reportCardStatusLabel("published")).toBe("Terpublikasi");
  });
});
