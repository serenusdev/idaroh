import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/202612040009_wave7_health_anonymous_feedback.sql", "utf8");
const healthActions = readFileSync("src/modules/health/actions.ts", "utf8");
const feedbackActions = readFileSync("src/modules/feedback/actions.ts", "utf8");
const gemini = readFileSync("src/lib/ai/gemini.ts", "utf8");

function functionBody(name: string) {
  const start = migration.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  const end = migration.indexOf("$$;", start);
  return start < 0 || end < 0 ? "" : migration.slice(start, end + 3);
}

describe("Wave 7.1 health and anonymous feedback contracts", () => {
  it("keeps health writes scoped, audited and synchronized to a WIB sick exception", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.student_health_logs");
    expect(migration).toContain("attendance_exceptions(user_id, date_from, date_to, type, reason, status, decided_by, decided_at)");
    expect(migration).toContain("'Sakit; lihat catatan kesehatan ber-scope.'");
    expect(migration).toContain("(now() AT TIME ZONE 'Asia/Jakarta')::date");
    expect(migration).toContain("v_effective_severity := 'emergency'");
    expect(healthActions).toContain("manual tetap dapat disimpan");
    expect(healthActions).toContain("uploadPrivateEvidence");
  });

  it("guards all mutating health and feedback SECURITY DEFINER functions", () => {
    for (const name of ["consume_gemini_daily_quota", "create_student_health_log", "update_student_health_log_status", "submit_anonymous_feedback", "update_anonymous_feedback"]) {
      const body = functionBody(name);
      expect(body, name).toContain("SECURITY DEFINER");
      expect(body, name).toContain("SET search_path = public, app, pg_temp");
      expect(body, name).toContain("INSERT INTO public.audit_logs");
      expect(body, name).toContain("actor_name");
    }
  });

  it("keeps anonymous records free of sender identifiers and logs actorless submissions with a static name", () => {
    const start = migration.indexOf("CREATE TABLE IF NOT EXISTS public.anonymous_feedback (");
    const end = migration.indexOf("\n);", start);
    const table = migration.slice(start, end);
    expect(table).not.toContain("user_id");
    expect(table).not.toContain("ip_address");
    expect(migration).toContain("VALUES ('feedback.anonymous_submitted', NULL, 'Anonim'");
    expect(migration).toContain("tracking_code_hash");
    expect(feedbackActions).not.toContain("requireRole([\"santri\"])");
  });

  it("uses structured server-only Gemini requests without blocking manual health workflow", () => {
    expect(gemini).toContain('import "server-only"');
    expect(gemini).toContain("AbortSignal.timeout(12000)");
    expect(gemini).toContain("responseMimeType: \"application/json\"");
    expect(gemini).toContain("HEALTH_DISCLAIMER");
    expect(gemini).not.toContain("console.log");
  });
});