import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPublicRoute } from "@/lib/supabase/middleware";

const migration = readFileSync("supabase/migrations/202612040009_wave7_health_anonymous_feedback.sql", "utf8");
const publicForm = readFileSync("src/modules/feedback/anonymous-feedback-form.tsx", "utf8");
const actions = readFileSync("src/modules/feedback/actions.ts", "utf8");

describe("anonymous feedback privacy contract", () => {
  it("stores no sender identity or network address and audits using the static anonymous actor name", () => {
    const table = migration.slice(migration.indexOf("CREATE TABLE IF NOT EXISTS public.anonymous_feedback ("), migration.indexOf(");", migration.indexOf("CREATE TABLE IF NOT EXISTS public.anonymous_feedback (")));
    expect(table).not.toContain("user_id");
    expect(table).not.toContain("ip_address");
    expect(migration).toContain("actor_id, actor_name");
    expect(migration).toContain("NULL, 'Anonim'");
    expect(migration).not.toContain("jsonb_build_object('message'");
  });

  it("uses a random tracking code, exposes status only by code, and keeps submission independent of login", () => {
    expect(migration).toContain("encode(gen_random_bytes(16), 'hex')");
    expect(migration).toContain("tracking_code_hash");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.get_anonymous_feedback_status");
    expect(actions).toContain("submit_anonymous_feedback");
    expect(actions).not.toContain("requireRole([\"santri\"])");
    expect(publicForm).toContain("Kode pelacakan pribadi");
    expect(publicForm).toContain("tanpa nama, akun pengirim, atau alamat IP");
    expect(isPublicRoute("/aspirasi")).toBe(true);
    expect(isPublicRoute("/aspirasi/review")).toBe(false);
  });
});