import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const schemaMigration = readFileSync(resolve(process.cwd(), "supabase/migrations/202612010001_wave6_1_gate_passes.sql"), "utf8");
const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/202612040008_wave6_2_violations_facilities_gatepass_scope.sql"), "utf8");
const actions = readFileSync(resolve(process.cwd(), "src/modules/gate-pass/actions.ts"), "utf8");
const page = readFileSync(resolve(process.cwd(), "src/app/(app)/tasrih/page.tsx"), "utf8");
const workspace = readFileSync(resolve(process.cwd(), "src/modules/gate-pass/tasrih-workspace.tsx"), "utf8");
const scanner = readFileSync(resolve(process.cwd(), "src/modules/gate-pass/gate-pass-scanner.tsx"), "utf8");

describe("Wave 6.1 E-Tasrih", () => {
  it("binds every pass to the dual-track student record and protects the QR token", () => {
    expect(schemaMigration).toContain("student_id uuid NOT NULL REFERENCES public.students");
    expect(schemaMigration).toContain("qr_token text UNIQUE NOT NULL");
    expect(schemaMigration).toContain("ALTER TABLE public.gate_passes ENABLE ROW LEVEL SECURITY");
  });
  it("keeps approval and scanning on server-side role checks", () => {
    expect(migration).toContain("app.has_any_role('pengurus')");
    expect(migration).toContain("app.has_any_role('koordinator')");
    expect(migration).not.toContain("app.has_any_role('pengurus','super_admin')");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.approve_gate_pass");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.scan_gate_pass");
    expect(actions).toContain('rpc("scan_gate_pass"');
    expect(actions).toContain('requireRole(["pengurus", "koordinator"])');
    expect(workspace).toContain("StudentCombobox");
    expect(scanner).toContain("BarcodeDetector");
    expect(scanner).toContain('import("jsqr")');
    expect(scanner).toContain("ref={videoRef}");
    expect(workspace).toContain('"Menunggu"');
  });
  it("marks overdue passes from the authoritative server clock", () => {
    expect(migration).toContain("due_back_at < now()");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.refresh_gate_pass_overdue");
    expect(migration).toContain("returned_late = v_now > due_back_at");
    expect(migration).toContain("late_minutes = GREATEST");
  });
});
