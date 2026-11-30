import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const state = vi.hoisted(() => ({ identity: null as unknown }));
vi.mock("@/lib/auth/session", () => ({ resolveIdentity: vi.fn(async () => state.identity) }));

import { isGuardianRouteAllowed, requireAuthUser, requireRole } from "@/lib/auth/guards";
import { getWaveModuleLinks } from "@/components/layout/wave-module-navigation";
import type { UserProfile } from "@/lib/auth/types";

const guardian: UserProfile = {
  id: "guardian-1", email: "wali@example.test", full_name: "Wali Santri", role: "wali_santri",
  roles: ["wali_santri"], status: "active", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  state.identity = { state: "active", profile: guardian };
});

describe("canonical wali_santri isolation", () => {
  it("requires explicit guardian opt-in for authenticated actions", async () => {
    await expect(requireAuthUser()).rejects.toThrow("hanya dapat mengakses Portal Wali");
    await expect(requireAuthUser({ allowGuardian: true })).resolves.toEqual(guardian);
  });

  it("allows the Wali role guard but rejects every operational role", async () => {
    await expect(requireRole(["wali_santri"])).resolves.toEqual(guardian);
    await expect(requireRole(["santri"])).rejects.toThrow("hanya dapat mengakses Portal Wali");
    await expect(requireRole(["pengurus"])).rejects.toThrow("hanya dapat mengakses Portal Wali");
  });

  it("keeps a mixed wali_santri + operational identity denied from operational actions", async () => {
    state.identity = { state: "active", profile: { ...guardian, roles: ["wali_santri", "santri"] } };
    await expect(requireRole(["santri"])).rejects.toThrow("hanya dapat mengakses Portal Wali");
  });

  it("only presents Portal Wali navigation and permits only the exact portal route", () => {
    expect(getWaveModuleLinks(guardian).map((item) => item.href)).toEqual(["/wali"]);
    expect(isGuardianRouteAllowed("/wali")).toBe(true);
    expect(isGuardianRouteAllowed("/")).toBe(false);
    expect(isGuardianRouteAllowed("/keuangan")).toBe(false);
    expect(isGuardianRouteAllowed("/waliy")).toBe(false);
  });

  it("keeps wali_santri in the explicit IAM assignment set and normalizes it before santri", () => {
    const iamActions = readFileSync(new URL("../modules/iam/actions.ts", import.meta.url), "utf8");
    const iamPage = readFileSync(new URL("../app/(app)/admin/users/page.tsx", import.meta.url), "utf8");
    const appLayout = readFileSync(new URL("../app/(app)/layout.tsx", import.meta.url), "utf8");
    const middleware = readFileSync(new URL("../../middleware.ts", import.meta.url), "utf8");
    expect(iamActions).toContain('"wali_santri"] as const');
    expect(iamActions.indexOf('normalized.includes("wali_santri")')).toBeLessThan(iamActions.indexOf('normalized.includes("santri")'));
    expect(iamActions).toContain('normalizedRoles.includes("wali_santri") && normalizedRoles.length > 1');
    expect(iamPage).toContain('{ value: "wali_santri", label: "Wali Santri" }');
    expect(appLayout).toContain('isGuardianRouteAllowed(pathname)');
    expect(middleware).toContain("x-idaroh-pathname");
  });
});