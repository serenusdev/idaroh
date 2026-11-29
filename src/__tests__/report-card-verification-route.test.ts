import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("public report-card verification surface", () => {
  it("uses the minimal public verification RPC and does not query raw report-card content", () => {
    const page = readFileSync("src/app/verify/rapor/[hash]/page.tsx", "utf8");
    expect(page).toContain('supabase.rpc("verify_report_card_public"');
    expect(page).toContain("masked_student_name");
    expect(page).toContain("nis_suffix");
    expect(page).not.toContain('from("report_cards")');
    expect(page).not.toContain("tahfidz_data");
    expect(page).not.toContain("diniyah_scores");
  });
});