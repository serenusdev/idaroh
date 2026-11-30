"use server";

import { requireRole } from "@/lib/auth/guards";
import { errorToMessage } from "@/lib/action-error";
import { createClient } from "@/lib/supabase/server";

export type GuardianResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string };

export type GuardianDashboard = {
  children: Array<{ id: string; nis: string; full_name: string }>;
  selectedStudent: { id: string; nis: string; full_name: string } | null;
  summary: Record<string, unknown> | null;
  balance: number;
  ledger: unknown[];
  tuition: unknown[];
};

function failure(error: unknown, code = "GUARDIAN_UNAVAILABLE"): GuardianResult<never> {
  return { ok: false, code, message: errorToMessage(error) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getGuardianDashboardAction(selectedStudentId?: string): Promise<GuardianResult<GuardianDashboard>> {
  try {
    const actor = await requireRole(["wali_santri"]);
    if (selectedStudentId && !UUID.test(selectedStudentId)) return { ok: false, code: "INVALID_STUDENT", message: "Pilihan santri tidak valid." };
    const supabase = await createClient();
    const { data: children, error: childrenError } = await supabase.from("students")
      .select("id,nis,full_name").eq("guardian_profile_id", actor.id).eq("is_active", true).order("full_name");
    if (childrenError) return failure(childrenError);
    const linkedChildren = children ?? [];
    if (!linkedChildren.length) {
      return { ok: true, data: { children: [], selectedStudent: null, summary: null, balance: 0, ledger: [], tuition: [] } };
    }
    const student = selectedStudentId
      ? linkedChildren.find((child) => child.id === selectedStudentId)
      : linkedChildren[0];
    if (!student) return { ok: false, code: "STUDENT_NOT_LINKED", message: "Santri tersebut tidak terhubung ke akun wali ini." };

    const [summaryResult, balanceResult, ledgerResult, tuitionResult] = await Promise.all([
      supabase.rpc("get_guardian_portal_summary", { p_student_id: student.id }),
      supabase.rpc("get_pocket_balance", { p_student_id: student.id }),
      supabase.from("student_pocket_ledger").select("id,tx_type,amount,balance_after,note,proof_file_id,created_at").eq("student_id", student.id).order("created_at", { ascending: false }).limit(10),
      supabase.from("tuition_payments").select("id,billing_month,amount,proof_file_id,status,receipt_file_id,rejection_reason,created_at").eq("student_id", student.id).order("billing_month", { ascending: false }).limit(12),
    ]);
    const failed = summaryResult.error ?? balanceResult.error ?? ledgerResult.error ?? tuitionResult.error;
    if (failed) return failure(failed);
    return {
      ok: true,
      data: {
        children: linkedChildren,
        selectedStudent: student,
        summary: (summaryResult.data ?? {}) as Record<string, unknown>,
        balance: Number(balanceResult.data ?? 0),
        ledger: ledgerResult.data ?? [],
        tuition: tuitionResult.data ?? [],
      },
    };
  } catch (error) {
    return failure(error, "FORBIDDEN");
  }
}