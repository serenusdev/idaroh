export function canAdvanceFacilityTicket(status: string, next: string): boolean {
  if (next === "in_progress") return status === "open";
  if (next === "resolved") return status === "open" || status === "in_progress";
  if (next === "closed") return status === "resolved";
  return next === "rejected" && status === "open";
}

export function canAdvanceHealthCare(status: string, next: string): boolean {
  if (status === next) return true;
  if (status === "recorded") return ["under_treatment", "referred", "recovered"].includes(next);
  if (status === "under_treatment") return ["referred", "recovered"].includes(next);
  return status === "referred" && next === "recovered";
}

export function canAdvanceViolation(status: string, next: string): boolean {
  if (status === "reported") return ["under_review", "dismissed"].includes(next);
  return status === "under_review" && ["resolved", "dismissed"].includes(next);
}
