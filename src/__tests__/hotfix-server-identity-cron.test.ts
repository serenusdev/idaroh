import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("production identity and cron permission hotfix", () => {
  it("keeps the AppShell client boundary for useIdentity", () => {
    const shell = read("src/components/layout/app-shell.tsx");
    expect(shell.startsWith('"use client";')).toBe(true);
    expect(shell).toContain("const { user } = useIdentity()");
  });

  it("grants the service role access to the underlying attendance refresh function", () => {
    const migration = read("supabase/migrations/202612040014_grant_cron_attendance_refresh.sql");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION app.refresh_attendance_effective(date) TO service_role;");
    expect(migration).toContain("NOTIFY pgrst, 'reload schema';");
  });
});
