import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const migrationPath = "supabase/migrations/202612040007_wave5_7_student_team_scope_report_workflow.sql";
const rollbackPath = "supabase/rollback/202612040007_wave5_7_student_team_scope_report_workflow_down.sql";
const migration = readFileSync(resolve(root, migrationPath), "utf8");
const rollback = readFileSync(resolve(root, rollbackPath), "utf8");
const pgTap = readFileSync(resolve(root, "supabase/tests/wave5_7_student_team_scope_report_workflow.sql"), "utf8");

function functionBody(name: string) {
  const start = migration.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  const end = migration.indexOf("$$;", start);
  return start < 0 || end < 0 ? "" : migration.slice(start, end + 3);
}

describe("Wave 5.7 student team scope and report workflow migration", () => {
  it("creates explicit team assignments and does not infer a team from free-text student fields", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.student_team_assignments");
    expect(migration).toContain("app.is_active_team_coordinator(sta.team_id)");
    expect(migration).toContain("public.assign_student_to_team");
    expect(migration).not.toContain("students.halaqah_group = teams.slug");
  });

  it("removes super_admin operational grants while preserving student and guardian row relationships", () => {
    for (const name of ["create_academic_term", "upsert_wave5_report_card", "save_report_card_activity_summaries", "save_mutabaah_log_for_date", "save_halaqah_log"]) {
      expect(functionBody(name), name).not.toContain("super_admin");
    }
    expect(migration).toContain("profile_id = auth.uid()");
    expect(migration).toContain("guardian_profile_id = auth.uid()");
  });

  it("guards all mutating SECURITY DEFINER RPCs with session, active membership, scope and audit", () => {
    const mutators = [
      "assign_student_to_team", "create_academic_term", "update_academic_term_rubric",
      "create_student_master", "update_student_master",
      "upsert_wave5_report_card", "verify_wave5_report_card", "publish_wave5_report_card",
      "save_report_card_activity_summaries", "create_report_batch_job",
      "save_mutabaah_log_for_date", "save_halaqah_log",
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

  it("enforces self-review, scoped batch idempotency and WIB date limits", () => {
    expect(migration).toContain("SELF_REVIEW_FORBIDDEN");
    expect(migration).toContain("batch_jobs_created_idempotency_uidx");
    expect(migration).toContain("ON CONFLICT (created_by, idempotency_key)");
    expect(migration).toContain("now() AT TIME ZONE 'Asia/Jakarta'");
    expect(migration).toContain("halaqah_backdate_days");
    expect(migration).toContain("mutabaah_backdate_days");
  });

  it("reads auto-sync sources through ReadonlyKysely and persists only through the scoped summary RPC", () => {
    const actions = readFileSync(resolve(root, "src/modules/report-cards/actions.ts"), "utf8");
    expect(actions).toContain("getReadOnlyDb()");
    expect(actions).toContain('selectFrom("task_assignees")');
    expect(actions).toContain('selectFrom("attendance_records")');
    expect(actions).toContain('selectFrom("attendance_exceptions")');
    expect(actions).toContain('selectFrom("daily_reports")');
    expect(actions).toContain('selectFrom("student_violations")');
    expect(actions).toContain('rpc("save_report_card_activity_summaries"');
    expect(actions).not.toContain('rpc("sync_term_activity_to_report_cards"');
  });

  it("ships a forward-only migration, scoped pgTAP coverage, and a rollback that retains hardening", () => {
    expect(migration.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
    expect(rollback.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
    expect(pgTap).toContain("super_admin-only cannot read operational student PII");
    expect(pgTap).toContain("coordinator cannot read another team report card");
    expect(pgTap).toContain("SELF_REVIEW_FORBIDDEN");
    expect(rollback).toContain("Keep the scope/RLS hardening");
    expect(rollback).not.toContain("GRANT EXECUTE");
  });
});