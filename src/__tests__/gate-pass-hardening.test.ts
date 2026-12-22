import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const migration = readFileSync(resolve(root, 'supabase/migrations/202612040008_wave6_2_violations_facilities_gatepass_scope.sql'), 'utf8');
const rollback = readFileSync(resolve(root, 'supabase/rollback/202612040008_wave6_2_violations_facilities_gatepass_scope_down.sql'), 'utf8');
const actions = readFileSync(resolve(root, 'src/modules/gate-pass/actions.ts'), 'utf8');
const page = readFileSync(resolve(root, 'src/app/(app)/tasrih/page.tsx'), 'utf8');

describe('E-Tasrih hardening contract', () => {
  it('removes direct authenticated INSERT and keeps the RPC path', () => {
    expect(migration).toContain('REVOKE INSERT, UPDATE, DELETE ON public.gate_passes FROM authenticated');
    expect(migration).toContain('DROP POLICY IF EXISTS gate_passes_request_scoped');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.request_gate_pass');
  });

  it('enforces lifecycle transitions and no self-review', () => {
    expect(migration).toContain('IF v_row.created_by = v_uid THEN RAISE EXCEPTION \'SELF_REVIEW_FORBIDDEN\'; END IF;');
    expect(migration).toContain("v_row.status NOT IN ('out', 'overdue') OR v_row.out_at IS NULL");
    expect(migration).toContain("status = 'cancelled'");
    expect(migration).toContain('returned_late');
    expect(migration).toContain('late_minutes');
  });

  it('ships operator-only resolve/cancel RPCs and structured action errors', () => {
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.resolve_gate_pass_token');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.cancel_gate_pass');
    expect(actions).toContain('resolve_gate_pass_token');
    expect(actions).toContain('errorToMessage');
  });

  it('guards the route and uses only pengurus/koordinator for operational controls', () => {
    expect(page).toContain('requireRole(["santri", "pengurus", "koordinator"])');
    expect(page).not.toContain('super_admin');
    expect(actions).toContain('requireRole(["pengurus", "koordinator"])');
    expect(actions).not.toContain('requireRole(["pengurus", "super_admin"])');
    expect(actions).toContain('import { ENABLE_TASRIH } from "@/lib/config/features"');
    expect(actions).toContain('if (!ENABLE_TASRIH) throw new Error("E_TASRIH_DISABLED")');
  });

  it('rollback retains scope hardening and does not restore super_admin or direct-write grants', () => {
    expect(rollback).toContain('Preserve the new tables, Drive metadata relationships, gate-pass scope policies');
    expect(rollback).not.toContain('GRANT SELECT, INSERT ON public.gate_passes TO authenticated');
    expect(rollback).not.toContain('GRANT EXECUTE');
    expect(rollback).not.toContain('DROP COLUMN');
    expect(migration.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
    expect(rollback.trimEnd().endsWith("NOTIFY pgrst, 'reload schema';")).toBe(true);
  });
});
