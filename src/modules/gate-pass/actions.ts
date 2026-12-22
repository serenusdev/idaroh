"use server";

import { createClient } from "@/lib/supabase/server";
import { getJakartaTime, requireRole } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { errorToMessage } from "@/lib/action-error";
import { parseWibLocal } from "@/lib/time/wib";
import { ENABLE_TASRIH } from "@/lib/config/features";

function assertTasrihEnabled() {
  if (!ENABLE_TASRIH) throw new Error("E_TASRIH_DISABLED");
}

export async function requestGatePassAction(studentId: string, reason: string, destination: string, dueBackAt: string) {
  assertTasrihEnabled();
  const user = await requireRole(["santri", "pengurus", "koordinator"]);
  if ((hasAnyRole(user, ["pengurus", "koordinator"]) && !studentId) || reason.trim().length < 3 || destination.trim().length < 2 || !dueBackAt) return { success: false, message: "Data izin keluar belum lengkap." };
  const supabase = await createClient();
  try {
    const operator = hasAnyRole(user, ["pengurus", "koordinator"]);
    const effectiveStudent = operator
      ? /^[0-9a-f-]{36}$/i.test(studentId)
        ? await supabase.from("students").select("id").eq("id", studentId).maybeSingle()
        : await supabase.from("students").select("id").eq("nis", studentId.trim()).maybeSingle()
      : await supabase.from("students").select("id").eq("profile_id", user.id).maybeSingle();
    if (effectiveStudent.error || !effectiveStudent.data) return { success: false, message: "Santri dengan NIS tersebut tidak ditemukan." };
    const parsedDueBackAt = parseWibLocal(dueBackAt).toISOString();
    const { data, error } = await supabase.rpc("request_gate_pass", { p_student_id: effectiveStudent.data.id, p_reason: reason.trim(), p_destination: destination.trim(), p_due_back_at: parsedDueBackAt });
    return error ? { success: false, message: errorToMessage(error) } : { success: true, gatePass: data };
  } catch (error) {
    return { success: false, message: errorToMessage(error) };
  }
}

export async function approveGatePassAction(id: string, approved: boolean, note?: string) {
  assertTasrihEnabled();
  await requireRole(["pengurus", "koordinator"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("approve_gate_pass_v2", { p_gate_pass_id: id, p_approved: approved, p_note: note ?? null });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, gatePass: data };
}

export async function scanGatePassAction(qrToken: string, direction: "out" | "back") {
  assertTasrihEnabled();
  await requireRole(["pengurus", "koordinator"]);
  const { data, error } = await (await createClient()).rpc("scan_gate_pass", { p_qr_token: qrToken, p_direction: direction });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, gatePass: data };
}

export async function getGatePassDashboardAction() {
  assertTasrihEnabled();
  const user = await requireRole(["santri", "pengurus", "koordinator"]);
  const supabase = await createClient();
  const operator = hasAnyRole(user, ["pengurus", "koordinator"]);
  if (operator) {
    const { error: refreshError } = await supabase.rpc("refresh_gate_pass_overdue");
    if (refreshError) return { rows: [], students: [], message: errorToMessage(refreshError), nowWib: getJakartaTime().timeFormatted, operator };
  }
  const [{ data, error }, { data: students, error: studentsError }] = await Promise.all([
    supabase.from("gate_passes").select("id,student_id,created_by,reason,destination,out_at,due_back_at,actual_back_at,status,qr_token,created_at,returned_late,late_minutes,students(full_name,nis,dorm_room,halaqah_group)").in("status", ["pending", "approved", "out", "overdue", "returned", "rejected", "cancelled"]).order("due_back_at", { ascending: true }),
    operator ? supabase.from("students").select("id,nis,full_name,dorm_room,halaqah_group").eq("is_active", true).order("full_name") : Promise.resolve({ data: [], error: null }),
  ]);
  return { rows: data ?? [], students: students ?? [], message: error || studentsError ? errorToMessage(error ?? studentsError) : undefined, nowWib: getJakartaTime().timeFormatted, operator };
}

export async function resolveGatePassTokenAction(qrToken: string) {
  assertTasrihEnabled();
  await requireRole(["pengurus", "koordinator"]);
  const { data, error } = await (await createClient()).rpc("resolve_gate_pass_token", { p_qr_token: qrToken.trim() });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, gatePass: data?.[0] ?? null };
}

export async function cancelGatePassAction(id: string) {
  assertTasrihEnabled();
  await requireRole(["santri", "pengurus", "koordinator"]);
  const { data, error } = await (await createClient()).rpc("cancel_gate_pass", { p_id: id });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, gatePass: data };
}
