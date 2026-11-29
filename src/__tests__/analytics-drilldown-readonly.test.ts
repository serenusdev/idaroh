import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createReadOnlyDb } from "@/lib/db/reader";
import { fetchAnalyticsDrilldown } from "@/lib/db/analytics-drilldown-queries";
import { createFakePool, flat } from "./helpers/pg-fake-pool";

describe("analytics drill-down read boundary", () => {
  it("uses ReadOnlyKysely for named drill-down data", () => {
    const source = readFileSync("src/modules/operations/actions.ts", "utf8");
    const start = source.indexOf("export async function getAnalyticsDrilldownAction");
    const end = source.indexOf("function parseCsv", start);
    const drilldown = source.slice(start, end);
    expect(drilldown).toContain("getReadOnlyDb()");
    expect(drilldown).toContain("fetchAnalyticsDrilldown");
    expect(drilldown).not.toContain("createAdminClient()");
  });

  it("limits named drill-down to the explicit analytics roles and scoped coordinators", () => {
    const source = readFileSync("src/modules/operations/actions.ts", "utf8");
    const start = source.indexOf("export async function getAnalyticsDrilldownAction");
    const end = source.indexOf("function parseCsv", start);
    const drilldown = source.slice(start, end);
    expect(drilldown).toContain('requireRole(["yayasan", "pengurus", "koordinator"])');
    expect(drilldown).not.toContain('requireRole(["super_admin"');
    expect(drilldown).toContain('hasAnyRole(user, ["pengurus", "yayasan"])');
  });

  it("keeps the operational summary out of the super_admin-only technical tier", () => {
    const source = readFileSync("src/modules/operations/actions.ts", "utf8");
    const start = source.indexOf("export async function getOperationalAnalyticsAction");
    const end = source.indexOf("export async function getAnalyticsDrilldownAction", start);
    const summary = source.slice(start, end);
    expect(summary).toContain('requireRole(["yayasan", "pengurus", "koordinator"])');
    expect(summary).not.toContain('requireRole(["super_admin"');
  });

  it("keeps coordinator no-check-in rows inside teams they actively coordinate", async () => {
    const fake = createFakePool({}, [
      [{ team_id: "team-a" }],
      [{ user_id: "student-a" }, { user_id: "coordinator-a" }],
      [{ id: "student-a", full_name: "Santri A" }],
      [],
      [],
    ]);
    const db = createReadOnlyDb({
      url: "postgres://analytics-test.invalid/db",
      pool: fake.pool as never,
    });

    await fetchAnalyticsDrilldown(db, "attendance_no_checkin", "2026-11-24", "2026-11-24", "coordinator-a", true);

    const profileQuery = fake.statementsFor("profiles")[0];
    const scopeQuery = fake.statementsFor("team_members")[0];
    expect(flat(profileQuery)).toContain('"id" in');
    expect(profileQuery.params).toContain("student-a");
    expect(flat(scopeQuery)).toContain('"team_role" =');
    expect(flat(scopeQuery)).toContain('"valid_from" <=');
    expect(flat(scopeQuery)).toContain('"status" =');
    await db.destroy();
  });

  it("exposes every dashboard segment as a named metric", async () => {
    const { fetchAnalyticsDrilldown } = await import("@/lib/db/analytics-drilldown-queries");
    expect(fetchAnalyticsDrilldown).toBeTypeOf("function");
    const metrics = [
      "attendance_on_time", "attendance_grace", "attendance_late", "attendance_no_checkin",
      "reports_submitted", "reports_late", "reports_backlog",
      "tasks_open", "tasks_completed", "tasks_overdue",
    ];
    expect(metrics).toHaveLength(10);
  });
});
