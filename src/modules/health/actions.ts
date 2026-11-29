"use server";

import { errorToMessage } from "@/lib/action-error";
import { requireRole } from "@/lib/auth/guards";
import { suggestHealthTriage, type HealthTriage } from "@/lib/ai/gemini";
import { cleanupPrivateEvidence, uploadPrivateEvidence } from "@/lib/storage/private-evidence";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type HealthTriageActionResult =
  | { success: true; suggestion: HealthTriage }
  | { success: false; code: string; message: string };

export async function requestHealthTriageAction(studentId: string, symptoms: string, temperatureC: number | null): Promise<HealthTriageActionResult> {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(studentId) || symptoms.trim().length < 5 || symptoms.length > 2000) return { success: false, code: "INVALID_INPUT", message: "Santri dan ringkasan keluhan wajib diisi." };
  if (!process.env.GEMINI_API_KEY?.trim()) return { success: false, code: "AI_UNAVAILABLE", message: "Gemini belum dikonfigurasi; catatan manual tetap dapat disimpan." };
  const supabase = await createClient();
  const { data: quota, error: quotaError } = await supabase.rpc("consume_gemini_daily_quota", { p_purpose: "health", p_student_id: studentId });
  if (quotaError) return { success: false, code: "AI_UNAVAILABLE", message: "AI tidak tersedia; catatan manual tetap dapat disimpan." };
  if (!quota) return { success: false, code: "AI_QUOTA", message: "Kuota AI hari ini habis; catatan manual tetap dapat disimpan." };
  const result = await suggestHealthTriage(symptoms, temperatureC);
  if (!result.ok) return { success: false, code: result.code, message: "Saran AI tidak tersedia; catatan manual tetap dapat disimpan." };
  return { success: true, suggestion: result.data };
}

export async function createStudentHealthLogAction(input: {
  studentId: string;
  symptoms: string;
  temperatureC: number | null;
  absenceDays: number;
  severity: "routine" | "urgent" | "emergency";
  triage: HealthTriage | null;
  evidence: File | null;
}) {
  const actor = await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(input.studentId) || input.symptoms.trim().length < 5 || input.symptoms.length > 3000) return { success: false, message: "Santri dan keluhan wajib diisi." };
  if (input.temperatureC !== null && (!Number.isFinite(input.temperatureC) || input.temperatureC < 30 || input.temperatureC > 45)) return { success: false, message: "Suhu harus antara 30°C dan 45°C." };
  if (!Number.isInteger(input.absenceDays) || input.absenceDays < 0 || input.absenceDays > 30) return { success: false, message: "Jumlah hari izin sakit tidak valid." };

  let evidence: { metadataId: string; gdriveFileId: string } | null = null;
  try {
    if (input.evidence) evidence = await uploadPrivateEvidence({ file: input.evidence, category: "health", ownerProfileId: actor.id, studentId: input.studentId });
    const { data, error } = await (await createClient()).rpc("create_student_health_log", {
      p_student_id: input.studentId,
      p_symptoms: input.symptoms.trim(),
      p_temperature_c: input.temperatureC,
      p_absence_days: input.absenceDays,
      p_severity: input.severity,
      p_ai_triage: input.triage ?? {},
      p_evidence_file_id: evidence?.metadataId ?? null,
    });
    if (error) {
      if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
      return { success: false, message: errorToMessage(error) };
    }
    return { success: true, healthLog: data };
  } catch (error) {
    if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
    return { success: false, message: errorToMessage(error) };
  }
}

export async function updateStudentHealthStatusAction(logId: string, careStatus: "recorded" | "under_treatment" | "referred" | "recovered") {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(logId)) return { success: false, message: "Catatan kesehatan tidak valid." };
  const { data, error } = await (await createClient()).rpc("update_student_health_log_status", { p_log_id: logId, p_care_status: careStatus });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, healthLog: data };
}