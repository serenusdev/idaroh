"use server";

import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { errorToMessage } from "@/lib/action-error";

export type FinanceResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string };

function failure(error: unknown, code = "FINANCE_UNAVAILABLE"): FinanceResult<never> {
  return { ok: false, code, message: errorToMessage(error) };
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getFinanceDashboardAction(month: string): Promise<FinanceResult<{ students: unknown[]; payments: unknown[]; month: string }>> {
  try {
    await requireRole(["pengurus"]);
    if (!MONTH.test(month)) return { ok: false, code: "INVALID_MONTH", message: "Bulan tagihan tidak valid." };
    const [year, monthNumber] = month.split("-").map(Number);
    const nextMonth = monthNumber === 12 ? `${year + 1}-01-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}-01`;
    const from = `${month}-01`;
    const supabase = await createClient();
    const [studentsResult, paymentsResult] = await Promise.all([
      supabase.from("students").select("id,nis,full_name,dorm_room,halaqah_group").eq("is_active", true).order("full_name"),
      supabase.from("tuition_payments").select("id,student_id,billing_month,amount,proof_file_id,status,verified_by,verified_at,receipt_file_id,rejection_reason,submitted_by,created_at,students(full_name,nis)").gte("billing_month", from).lt("billing_month", nextMonth).order("created_at", { ascending: false }),
    ]);
    if (studentsResult.error) return failure(studentsResult.error);
    if (paymentsResult.error) return failure(paymentsResult.error);
    return { ok: true, data: { students: studentsResult.data ?? [], payments: paymentsResult.data ?? [], month } };
  } catch (error) {
    return failure(error, "FORBIDDEN");
  }
}

export async function getFinanceStudentLedgerAction(studentId: string): Promise<FinanceResult<{ balance: number; rows: unknown[] }>> {
  try {
    await requireRole(["pengurus"]);
    if (!UUID.test(studentId)) return { ok: false, code: "INVALID_STUDENT", message: "Santri tidak valid." };
    const supabase = await createClient();
    const [balanceResult, ledgerResult] = await Promise.all([
      supabase.rpc("get_pocket_balance", { p_student_id: studentId }),
      supabase.from("student_pocket_ledger").select("id,student_id,tx_type,amount,balance_after,note,proof_file_id,recorded_by,created_at").eq("student_id", studentId).order("created_at", { ascending: false }).limit(50),
    ]);
    if (balanceResult.error) return failure(balanceResult.error);
    if (ledgerResult.error) return failure(ledgerResult.error);
    return { ok: true, data: { balance: Number(balanceResult.data ?? 0), rows: ledgerResult.data ?? [] } };
  } catch (error) {
    return failure(error, "FORBIDDEN");
  }
}
