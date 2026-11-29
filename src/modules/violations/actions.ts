"use server";

import { errorToMessage } from "@/lib/action-error";
import { requireRole } from "@/lib/auth/guards";
import { cleanupPrivateEvidence, uploadPrivateEvidence } from "@/lib/storage/private-evidence";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createStudentViolationAction(input: {
  studentId: string;
  violationType: string;
  severity: "ringan" | "sedang" | "berat";
  description: string;
  evidence: File | null;
}) {
  const actor = await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(input.studentId) || input.violationType.trim().length < 2 || input.description.trim().length < 5) {
    return { success: false, message: "Santri, jenis, dan kronologi pelanggaran wajib diisi." };
  }
  let evidence: { metadataId: string; gdriveFileId: string } | null = null;
  try {
    if (input.evidence) evidence = await uploadPrivateEvidence({ file: input.evidence, category: "violations", ownerProfileId: actor.id, studentId: input.studentId });
    const { data, error } = await (await createClient()).rpc("create_student_violation", {
      p_student_id: input.studentId,
      p_violation_type: input.violationType.trim(),
      p_severity: input.severity,
      p_description: input.description.trim(),
      p_evidence_file_id: evidence?.metadataId ?? null,
    });
    if (error) {
      if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
      return { success: false, message: errorToMessage(error) };
    }
    return { success: true, violation: data };
  } catch (error) {
    if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
    return { success: false, message: errorToMessage(error) };
  }
}

export async function updateStudentViolationAction(violationId: string, status: "under_review" | "resolved" | "dismissed", followUp: string) {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(violationId) || followUp.trim().length < 3) return { success: false, message: "Tindak lanjut wajib diisi." };
  const { data, error } = await (await createClient()).rpc("update_student_violation", {
    p_violation_id: violationId,
    p_status: status,
    p_follow_up: followUp.trim(),
  });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, violation: data };
}