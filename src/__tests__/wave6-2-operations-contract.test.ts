import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migrationPath = "supabase/migrations/202612040008_wave6_2_violations_facilities_gatepass_scope.sql";
const migration = readFileSync(migrationPath, "utf8");
const rollback = readFileSync("supabase/rollback/202612040008_wave6_2_violations_facilities_gatepass_scope_down.sql", "utf8");

function functionBody(name: string) {
  const start = migration.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  const end = migration.indexOf("$$;", start);
  return start < 0 || end < 0 ? "" : migration.slice(start, end + 3);
}

describe("Wave 6.2 violation, facility and gate-pass scope", () => {
  it("creates isolated operational tables and private Drive evidence categories", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.student_violations");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.facility_assets");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.facility_tickets");
    expect(migration).toContain("severity_points integer GENERATED ALWAYS");
    expect(migration).toContain("'violations', 'facilities'");
    expect(migration).toContain("related_team_id uuid REFERENCES public.teams(id)");
    expect(migration).toContain("visibility = 'private_sensitive'");
  });

  it("guards all mutating SECURITY DEFINER functions with scope, locked search_path and atomic audit", () => {
    const mutators = [
      "create_student_violation", "update_student_violation", "create_facility_asset", "update_facility_asset",
      "create_facility_ticket", "update_facility_ticket", "request_gate_pass", "approve_gate_pass_v2",
      "scan_gate_pass", "refresh_gate_pass_overdue", "cancel_gate_pass",
    ];
    for (const name of mutators) {
      const body = functionBody(name);
      expect(body, name).toContain("SECURITY DEFINER");
      expect(body, name).toContain("SET search_path = public, app, pg_temp");
      expect(body, name).toContain("auth.uid()");
      expect(body, name).toContain("app.is_active_member()");
      expect(body, name).toContain("INSERT INTO public.audit_logs");
      expect(body, name).toContain("actor_name");
      expect(body, name).not.toContain("super_admin");
    }
  });

  it("locks search_path and writes named audit records for each new domain command", () => {
    const mutators = [
      "create_student_violation", "update_student_violation", "create_facility_asset", "update_facility_asset",
      "create_facility_ticket", "update_facility_ticket", "request_gate_pass", "approve_gate_pass_v2",
      "scan_gate_pass", "refresh_gate_pass_overdue", "cancel_gate_pass",
    ];
    for (const name of mutators) {
      const body = functionBody(name);
      expect(body, name).toContain("SECURITY DEFINER");
      expect(body, name).toContain("SET search_path = public, app, pg_temp");
      expect(body, name).toContain("auth.uid()");
      expect(body, name).toContain("app.is_active_member()");
      expect(body, name).toContain("INSERT INTO public.audit_logs");
      expect(body, name).toContain("actor_name");
    }
  });

  it("requires explicit assignment for koordinator and blocks self-review in report workflows", () => {
    expect(migration).toContain("app.can_access_student_operational_data(p_student_id)");
    expect(migration).toContain("app.is_active_team_coordinator(p_team_id)");
    expect(migration).toContain("SELF_REVIEW_FORBIDDEN");
    expect(migration).toContain("'violations_points'");
    expect(migration).toContain("returned_late = v_now > due_back_at");
    expect(migration).toContain("late_minutes = GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_now - due_back_at)) / 60)::integer)");
  });

  it("limits evidence compensation and keeps rollback from restoring direct writes", () => {
    const evidence = readFileSync("src/lib/storage/private-evidence.ts", "utf8");
    const violationPage = readFileSync("src/app/(app)/pelanggaran/page.tsx", "utf8");
    const facilityPage = readFileSync("src/app/(app)/sarpras/page.tsx", "utf8");
    const tasrihPage = readFileSync("src/app/(app)/tasrih/page.tsx", "utf8");
    expect(evidence).toContain("storageAdapter.upload");
    expect(evidence).toContain("storageAdapter.delete");
    expect(evidence).not.toContain("supabase.storage");
    expect(violationPage).toContain('requireRole(["pengurus", "koordinator"])');
    expect(facilityPage).toContain('requireRole(["pengurus", "koordinator"])');
    expect(tasrihPage).toContain('requireRole(["santri", "pengurus", "koordinator"])');
    expect(rollback).toContain("Preserve the new tables, Drive metadata relationships, gate-pass scope policies");
    expect(rollback.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
    expect(migration.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
  });

  it("feeds database-derived severity points into the report summary and official PDF", () => {
    const reportAction = readFileSync("src/modules/report-cards/actions.ts", "utf8");
    const activitySummary = readFileSync("src/modules/report-cards/activity-summary.ts", "utf8");
    const grid = readFileSync("src/modules/report-cards/report-card-grid.tsx", "utf8");
    const pdf = readFileSync("src/modules/report-cards/pdf.ts", "utf8");
    expect(reportAction).toContain('selectFrom("student_violations")');
    expect(activitySummary).toContain("violations_points");
    expect(grid).toContain('summaryValue(summary, "violations_points")');
    expect(pdf).toContain("Poin pelanggaran");
  });
});