import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("report-card navigation scopes", () => {
  it("offers the report index to operational roles and yayasan oversight, not super_admin-only", () => {
    const desktop = readFileSync("src/components/layout/desktop-sidebar.tsx", "utf8");
    const moreSheet = readFileSync("src/components/layout/more-sheet.tsx", "utf8");
    const indexPage = readFileSync("src/app/(app)/rapor/page.tsx", "utf8");
    expect(desktop).toContain('hasAnyRole(user, ["pengurus", "koordinator", "yayasan"])');
    expect(moreSheet).toContain('hasAnyRole(user, ["pengurus", "koordinator", "yayasan"])');
    expect(indexPage).toContain('requireRole(["pengurus", "koordinator", "yayasan"])');
    expect(indexPage).toContain('eq("status", "completed")');
    expect(desktop).not.toContain('hasAnyRole(user, ["pengurus", "super_admin"])');
    expect(moreSheet).not.toContain('hasAnyRole(user, ["pengurus", "super_admin"])');
  });

  it("keeps term editing and batch generation limited to pengurus/koordinator", () => {
    const termPage = readFileSync("src/app/(app)/rapor/[termId]/page.tsx", "utf8");
    const actions = readFileSync("src/modules/report-cards/actions.ts", "utf8");
    expect(termPage).toContain('requireRole(["pengurus", "koordinator"])');
    expect(actions).toContain('requireRole(["pengurus", "koordinator"])');
    expect(actions).toContain('requireRole(["pengurus"])');
    expect(actions).not.toContain('requireRole(["super_admin"');
  });
});