import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("finance aggregate guard contract", () => {
  it("uses the identity-free month summary RPC for the yayasan view", () => {
    const page = readFileSync("src/app/(app)/keuangan/page.tsx", "utf8");
    const query = readFileSync("src/modules/finance/queries.ts", "utf8");
    expect(page).toContain("FinanceAggregateWorkspace");
    expect(query).toContain('requireRole(["pengurus", "yayasan"])');
    const aggregateSection = query.slice(query.indexOf("getFinanceMonthSummaryAction"));
    expect(aggregateSection).toContain('rpc("get_finance_month_summary"');
    expect(aggregateSection).not.toContain("students(full_name,nis)");
  });
});
