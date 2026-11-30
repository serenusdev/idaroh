import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requireAuthUser: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  uploadEvidence: vi.fn(),
  cleanupEvidence: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({ requireRole: mocks.requireRole, requireAuthUser: mocks.requireAuthUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/storage/private-evidence", () => ({ uploadPrivateEvidence: mocks.uploadEvidence, cleanupPrivateEvidence: mocks.cleanupEvidence }));
vi.mock("@/lib/storage/gdrive", () => ({ storageAdapter: { upload: vi.fn(), delete: vi.fn() } }));

import { recordPocketTransactionAction, submitTuitionPaymentAction, verifyTuitionPaymentAction } from "@/modules/finance/actions";
import { getGuardianDashboardAction } from "@/modules/guardian/queries";

const child = { id: "00000000-0000-4000-8000-000000000831", nis: "W8-831", full_name: "Santri A" };

function makeChain(table: string) {
  const filters: Array<[string, unknown]> = [];
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn((column: string, value: unknown) => { filters.push([column, value]); return chain; }),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    then: (resolve: (value: { data: unknown; error: null }) => unknown) => Promise.resolve({
      data: table === "students" ? [child] : [], error: null,
    }).then(resolve),
  };
  return { chain, filters };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireRole.mockResolvedValue({ id: "pengurus", roles: ["pengurus"] });
  mocks.requireAuthUser.mockResolvedValue({ id: "guardian", roles: ["santri"] });
  mocks.uploadEvidence.mockResolvedValue({ metadataId: "00000000-0000-4000-8000-000000000901", gdriveFileId: "drive-file" });
  mocks.rpc.mockImplementation(async (name: string) => {
    if (name === "get_guardian_portal_summary") return { data: { mutabaah: [], halaqah: [], gate_passes: [], health: [], report_cards: [] }, error: null };
    if (name === "get_pocket_balance") return { data: 0, error: null };
    return { data: { id: "payment-or-transaction" }, error: null };
  });
  mocks.from.mockImplementation((table: string) => makeChain(table).chain);
  mocks.createClient.mockResolvedValue({ rpc: mocks.rpc, from: mocks.from });
});

afterEach(() => vi.restoreAllMocks());

describe("Wave 8 finance actions", () => {
  it("requires pengurus for ledger writes and passes the amount to the database RPC", async () => {
    const result = await recordPocketTransactionAction({ studentId: child.id, txType: "deposit", amount: 125000, note: "Titipan", proof: null });
    expect(mocks.requireRole).toHaveBeenCalledWith(["pengurus"]);
    expect(mocks.rpc).toHaveBeenCalledWith("record_pocket_transaction", expect.objectContaining({
      p_student_id: child.id, p_tx_type: "deposit", p_amount: 125000, p_note: "Titipan", p_proof_file_id: null,
    }));
    expect(result.ok).toBe(true);
  });

  it("submits a month-first tuition payment only through the pengurus action", async () => {
    const proof = new File(["proof"], "transfer.pdf", { type: "application/pdf" });
    const result = await submitTuitionPaymentAction({ studentId: child.id, billingMonth: "2026-11", amount: 250000, proof });
    expect(mocks.requireRole).toHaveBeenCalledWith(["pengurus"]);
    expect(mocks.uploadEvidence).toHaveBeenCalledWith(expect.objectContaining({
      category: "finance", ownerProfileId: "pengurus", studentId: child.id, file: proof,
    }));
    expect(mocks.rpc).toHaveBeenCalledWith("submit_tuition_payment", expect.objectContaining({
      p_student_id: child.id, p_billing_month: "2026-11-01", p_amount: 250000,
      p_proof_file_id: "00000000-0000-4000-8000-000000000901",
    }));
    expect(result.ok).toBe(true);
  });

  it("requires a reason before submitting a rejection decision", async () => {
    const result = await verifyTuitionPaymentAction({ paymentId: child.id, decision: "rejected", rejectionReason: "  " });
    expect(result).toMatchObject({ ok: false, code: "REASON_REQUIRED" });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("Wave 8 guardian scope", () => {
  it("requires wali_santri and filters children using that authenticated profile id", async () => {
    const studentQuery = makeChain("students");
    mocks.requireRole.mockResolvedValue({ id: "guardian", role: "wali_santri", roles: ["wali_santri"] });
    mocks.from.mockImplementation((table: string) => table === "students" ? studentQuery.chain : makeChain(table).chain);
    const result = await getGuardianDashboardAction();
    expect(studentQuery.filters).toContainEqual(["guardian_profile_id", "guardian"]);
    expect(mocks.requireRole).toHaveBeenCalledWith(["wali_santri"]);
    expect(result).toMatchObject({ ok: true, data: { selectedStudent: child } });
  });

  it("rejects a selected child that is not in the relationship-filtered roster", async () => {
    const result = await getGuardianDashboardAction("00000000-0000-4000-8000-000000000832");
    expect(result).toMatchObject({ ok: false, code: "STUDENT_NOT_LINKED" });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("Wave 8 migration and Tasrih cleanup contracts", () => {
  const migration = readFileSync(new URL("../../supabase/migrations/202612040010_wave8_finance_and_guardian_portal.sql", import.meta.url), "utf8");
  const guardianMigration = readFileSync(new URL("../../supabase/migrations/202612040011_guardian_role_scoped_access.sql", import.meta.url), "utf8");

  it("locks pocket transactions, rejects negative balances, and binds guardian reads to the relationship", () => {
    expect(migration).toMatch(/FROM public\.students WHERE id = p_student_id AND is_active FOR UPDATE/i);
    expect(migration).toContain("INSUFFICIENT_POCKET_BALANCE");
    expect(migration).toContain("guardian_profile_id = v_uid");
    expect(migration).toContain("status = 'published'");
    expect(migration).toContain("app.has_any_role('pengurus')");
    expect(guardianMigration).toContain("('wali_santri', 'Wali Santri'");
    expect(guardianMigration).toContain("app.is_active_guardian()");
    expect(guardianMigration).toContain("WALI_ROLE_MUST_BE_STANDALONE");
    expect(guardianMigration).toContain("tuition submission requires pengurus");
  });

  it("removes the obsolete Tasrih page implementation while preserving the active workspace", () => {
    const page = readFileSync(new URL("../app/(app)/tasrih/page.tsx", import.meta.url), "utf8");
    expect(page).toContain("TasrihWorkspace");
    expect(page).not.toContain("LegacyTasrihPage");
  });
});