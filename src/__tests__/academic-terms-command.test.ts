import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('academic term command contract', () => {
  const root = process.cwd();
  const migration = readFileSync(resolve(root, 'supabase/migrations/202612040007_wave5_7_student_team_scope_report_workflow.sql'), 'utf8');
  it('guards term creation and rejects overlaps under a transaction lock', () => {
    expect(migration).toContain("app.has_any_role('pengurus')");
    expect(migration).not.toContain("app.has_any_role('pengurus','super_admin')");
    expect(migration).toContain('pg_advisory_xact_lock');
    expect(migration).toContain('TERM_OVERLAP');
    expect(migration).toContain('TERM_CODE_EXISTS');
    expect(migration).toContain("actor_name");
  });
  it('keeps the database contract even when the retired UI is absent', () => {
    expect(migration.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
  });
});
