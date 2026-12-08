export const REPORT_CARD_FLOW = ["draft", "verified", "published"] as const;
export type ReportCardFlowStatus = typeof REPORT_CARD_FLOW[number];

export function reportCardStatusLabel(status: string): string {
  if (status === "verified") return "Terverifikasi";
  if (status === "published") return "Terpublikasi";
  return "Draft";
}

export function canAdvanceReportCard(status: string, action: "verify" | "publish"): boolean {
  return action === "verify" ? status === "draft" : status === "verified";
}
