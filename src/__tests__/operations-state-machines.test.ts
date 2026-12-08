import { describe, expect, it } from "vitest";
import { canAdvanceFacilityTicket, canAdvanceHealthCare, canAdvanceViolation } from "@/modules/operations/state-machines";

describe("operational state machines", () => {
  it("keeps facility tickets sequential", () => {
    expect(canAdvanceFacilityTicket("open", "in_progress")).toBe(true);
    expect(canAdvanceFacilityTicket("in_progress", "resolved")).toBe(true);
    expect(canAdvanceFacilityTicket("open", "closed")).toBe(false);
  });
  it("keeps health care statuses moving toward recovery", () => {
    expect(canAdvanceHealthCare("recorded", "referred")).toBe(true);
    expect(canAdvanceHealthCare("referred", "recovered")).toBe(true);
    expect(canAdvanceHealthCare("recovered", "under_treatment")).toBe(false);
  });
  it("requires review before violation resolution", () => {
    expect(canAdvanceViolation("reported", "under_review")).toBe(true);
    expect(canAdvanceViolation("reported", "resolved")).toBe(false);
    expect(canAdvanceViolation("under_review", "resolved")).toBe(true);
  });
});
