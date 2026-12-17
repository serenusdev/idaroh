import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("report-card navigation scopes", () => {
  it("does not expose the retired report-card surface in navigation", () => {
    const desktop = readFileSync("src/components/layout/desktop-sidebar.tsx", "utf8");
    const moreSheet = readFileSync("src/components/layout/more-sheet.tsx", "utf8");
    expect(desktop).not.toContain('href: "/rapor"');
    expect(moreSheet).not.toContain('href="/rapor"');
  });

  it("keeps term editing and batch generation limited to pengurus/koordinator", () => {
    const actions = readFileSync("src/modules/report-cards/actions.ts", "utf8");
    expect(actions).toContain('requireRole(["pengurus", "koordinator"])');
    expect(actions).toContain('requireRole(["pengurus"])');
    expect(actions).not.toContain('requireRole(["super_admin"');
  });
});
