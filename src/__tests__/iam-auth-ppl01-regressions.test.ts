import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { hasAnyRole } from "@/lib/auth/role-utils";

const profilePage = readFileSync("src/app/(app)/settings/profile/page.tsx", "utf8");
const resetPage = readFileSync("src/app/(auth)/reset-password/page.tsx", "utf8");
const peopleActions = readFileSync("src/modules/people/actions.ts", "utf8");

describe("IAM-01 and AUTH-01 password minimum", () => {
  it("rejects 8–9 character passwords in both client flows", () => {
    expect(profilePage).toContain("resolver: zodResolver(passwordFormSchema)");
    expect(profilePage).toContain("passwordForm.formState.errors.newPassword");
    expect(resetPage).toContain("password.length < 10");
    expect(profilePage).not.toContain("newPassword.length < 8");
    expect(resetPage).not.toContain("password.length < 8");
  });
});

describe("PPL-01 multi-role contact access", () => {
  it("recognizes a privileged secondary role when the primary role is santri", () => {
    expect(hasAnyRole({ role: "santri", roles: ["santri", "pengurus"] }, ["super_admin", "yayasan", "pengurus"])).toBe(true);
  });

  it("checks the complete session roles array for privileged access", () => {
    expect(peopleActions).toContain(
      'hasAnyRole(sessionUser, ["super_admin", "yayasan", "pengurus"])',
    );
    expect(peopleActions).not.toContain("[\"super_admin\", \"yayasan\", \"pengurus\"].includes(sessionUser.role)");
  });
});
