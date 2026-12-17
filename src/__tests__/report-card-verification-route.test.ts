import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("public report-card verification surface", () => {
  it("removes the public verification route with the retired module", () => {
    expect(existsSync("src/app/verify/rapor/[hash]/page.tsx")).toBe(false);
  });
});
