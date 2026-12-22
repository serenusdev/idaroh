import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

describe("instant profile sync", () => {
  it("refreshes identity and the server shell after a successful profile save", () => {
    const page = read("src/app/(app)/settings/profile/page.tsx");
    const shell = read("src/components/layout/app-shell.tsx");
    const action = read("src/modules/iam/actions.ts");

    expect(action).toContain('revalidatePath("/", "layout")');
    expect(page).toContain("refresh: refreshIdentity");
    expect(page).toContain("await refreshIdentity()");
    expect(page).toContain("router.refresh()");
    expect(shell).toContain("const { user } = useIdentity()");
    expect(shell).toContain("<DesktopHeader key={user.id} user={user} />");
    expect(shell).toContain("<DesktopSidebar user={user} />");
  });

  it("adds a version key to avatar URLs so updated images bypass browser cache", () => {
    const avatar = read("src/components/ui/avatar.tsx");
    expect(avatar).toContain('cacheKey?: string');
    expect(avatar).toContain('v=${encodeURIComponent(cacheKey || src)}');
  });
});
