import { describe, expect, it } from "vitest";
import { gatePassFlowIndex, isGatePassActionAllowed } from "@/modules/gate-pass/state";

describe("E-Tasrih state machine", () => {
  it("keeps overdue at the return checkpoint", () => {
    expect(gatePassFlowIndex("pending")).toBe(0);
    expect(gatePassFlowIndex("approved")).toBe(1);
    expect(gatePassFlowIndex("out")).toBe(2);
    expect(gatePassFlowIndex("overdue")).toBe(3);
    expect(gatePassFlowIndex("returned")).toBe(3);
  });

  it("only exposes the next valid transition", () => {
    expect(isGatePassActionAllowed("pending", "approve")).toBe(true);
    expect(isGatePassActionAllowed("approved", "scan-out")).toBe(true);
    expect(isGatePassActionAllowed("out", "scan-back")).toBe(true);
    expect(isGatePassActionAllowed("pending", "scan-out")).toBe(false);
    expect(isGatePassActionAllowed("returned", "scan-back")).toBe(false);
  });
});
