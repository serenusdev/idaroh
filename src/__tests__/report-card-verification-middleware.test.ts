import { describe, expect, it } from "vitest";
import { isPublicRoute } from "@/lib/supabase/middleware";

describe("public report-card verification route", () => {
  it("allows QR verification without making rapor workspaces public", () => {
    expect(isPublicRoute("/verify/rapor/0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isPublicRoute("/rapor")).toBe(false);
    expect(isPublicRoute("/rapor/term-id")).toBe(false);
    expect(isPublicRoute("/verify/other/0123456789abcdef0123456789abcdef")).toBe(false);
  });
});