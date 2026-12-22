import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  "supabase/migrations/202612040013_db01_attendance_policy_api01.sql",
  "utf8",
);

describe("DB-01 and Wave 5.3 remediation contract", () => {
  it("validates assigned roles against the roles catalog and preserves guardian exclusivity", () => {
    expect(migration).toContain("FROM public.roles r WHERE r.key = requested.key");
    expect(migration).toContain("'wali_santri' = ANY(v_keys) AND cardinality(v_keys) > 1");
    expect(migration).toContain("Peran wali_santri harus berdiri sendiri.");
    expect(migration).not.toContain("requested.key NOT IN ('super_admin'");
  });

  it("reads the active attendance policy and persists its version", () => {
    expect(migration).toContain("CREATE OR REPLACE FUNCTION app.classify_checkin_time(p_time time)");
    expect(migration).toContain("policy.status = 'active'");
    expect(migration).toContain("policy_version_id text");
    expect(migration).toContain("v_policy_version_id");
    expect(migration).not.toContain("'wave5.3-08:15-wib'");
  });
});
