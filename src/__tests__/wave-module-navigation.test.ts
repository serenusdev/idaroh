import { describe, expect, it } from "vitest";
import { getWaveModuleLinks } from "@/components/layout/wave-module-navigation";
import type { UserRole } from "@/lib/auth/types";

function links(role: UserRole, roles: UserRole[] = [role]) {
  return getWaveModuleLinks({ id: "profile-1", role, roles }).map((item) => item.href);
}

describe("Wave 5–8 module navigation scopes", () => {
  it("keeps private operational links away from santri, yayasan, and technical-only super_admin", () => {
    for (const role of ["santri", "yayasan", "super_admin"] as const) {
      const visible = links(role);
      expect(visible).not.toContain("/pelanggaran");
      expect(visible).not.toContain("/sarpras");
      expect(visible).not.toContain("/kesehatan");
      expect(visible).not.toContain("/keuangan");
    }
  });

  it("shows team-scoped operational links to koordinator and finance only to pengurus", () => {
    const coordinator = links("koordinator");
    expect(coordinator).toEqual(expect.arrayContaining(["/pelanggaran", "/sarpras", "/kesehatan"]));
    expect(coordinator).not.toContain("/keuangan");

    expect(links("pengurus")).toEqual(expect.arrayContaining([
      "/pelanggaran", "/sarpras", "/kesehatan", "/keuangan",
    ]));
  });

  it("evaluates all roles without exposing the wali portal to operational users", () => {
    const multiRole = links("super_admin", ["super_admin", "koordinator"]);
    expect(multiRole).toContain("/pelanggaran");
    expect(multiRole).not.toContain("/keuangan");
    expect(multiRole).toContain("/aspirasi");
    expect(multiRole).not.toContain("/wali");
  });
});