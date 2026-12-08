export const GATE_PASS_FLOW = ["pending", "approved", "out", "returned"] as const;
export type GatePassFlowStatus = typeof GATE_PASS_FLOW[number] | "overdue" | "rejected" | "cancelled";

export function gatePassFlowIndex(status: string): number {
  if (status === "overdue") return GATE_PASS_FLOW.length - 1;
  const index = GATE_PASS_FLOW.indexOf(status as typeof GATE_PASS_FLOW[number]);
  return index < 0 ? 0 : index;
}

export function isGatePassActionAllowed(status: string, action: "approve" | "scan-out" | "scan-back"): boolean {
  if (action === "approve") return status === "pending";
  if (action === "scan-out") return status === "approved";
  return status === "out" || status === "overdue";
}
