"use server";

import { createClient } from "@/lib/supabase/server";
import { getJakartaTime, requireRole } from "@/lib/auth/guards";
import { errorToMessage } from "@/lib/action-error";
import { canDispatchInngestEvents, inngest, REPORT_CARD_BATCH_EVENT } from "@/lib/inngest/client";
import { getReadOnlyDb } from "@/lib/db/reader";
import { formatWib } from "@/lib/time/wib";
import { buildActivitySummaries } from "./activity-summary";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createAcademicTermAction(input: { code: string; name: string; startDate: string; endDate: string }) {
  await requireRole(["pengurus"]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(input.endDate) || input.endDate < input.startDate) return { success: false, message: "Tanggal mulai dan selesai tidak valid." };
  const { data, error } = await (await createClient()).rpc("create_academic_term", { p_code: input.code, p_name: input.name, p_start_date: input.startDate, p_end_date: input.endDate });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, term: data };
}

export async function syncReportCardActivityAction(termId: string) {
  await requireRole(["pengurus", "koordinator"]);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(termId)) {
    return { success: false, message: "Semester tidak valid." };
  }
  try {
    const supabase = await createClient();
    const [{ data: term, error: termError }, { data: students, error: studentsError }] = await Promise.all([
      supabase.from("academic_terms").select("id,start_date,end_date,is_locked").eq("id", termId).maybeSingle(),
      supabase.from("students").select("id,profile_id").eq("is_active", true),
    ]);
    if (termError) return { success: false, message: errorToMessage(termError) };
    if (studentsError) return { success: false, message: errorToMessage(studentsError) };
    if (!term) return { success: false, message: "Semester tidak ditemukan." };
    if (term.is_locked) return { success: false, message: "Semester terkunci dan tidak dapat disinkronkan." };

    const scopedStudents = (students ?? []).filter((student): student is typeof student & { profile_id: string } => Boolean(student.profile_id));
    const profileIds = [...new Set(scopedStudents.map((student) => student.profile_id))];
    if (!profileIds.length) return { success: true, rows: 0 };
    const studentIds = [...new Set(scopedStudents.map((student) => student.id))];
    const endExclusive = new Date(`${term.end_date}T00:00:00+07:00`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const startInstant = new Date(`${term.start_date}T00:00:00+07:00`).toISOString();
    const endInstant = endExclusive.toISOString();
    const reader = getReadOnlyDb();
    const [attendance, exceptions, tasks, reports, violations] = await Promise.all([
      reader.selectFrom("attendance_records").select(["user_id", "classification"]).where("user_id", "in", profileIds).where("attendance_date", ">=", term.start_date).where("attendance_date", "<=", term.end_date).execute(),
      reader.selectFrom("attendance_exceptions").select(["user_id"]).where("user_id", "in", profileIds).where("status", "=", "approved").where("date_from", "<=", term.end_date).where("date_to", ">=", term.start_date).execute(),
      reader.selectFrom("task_assignees").innerJoin("tasks", "tasks.id", "task_assignees.task_id").select(["task_assignees.user_id", "tasks.id as task_id"]).where("task_assignees.user_id", "in", profileIds).where("task_assignees.unassigned_at", "is", null).where("tasks.status", "=", "done").where("tasks.deleted_at", "is", null).where("tasks.completed_at", ">=", startInstant).where("tasks.completed_at", "<", endInstant).execute(),
      reader.selectFrom("daily_reports").select(["user_id"]).where("user_id", "in", profileIds).where("submission_status", "=", "submitted").where("report_date", ">=", term.start_date).where("report_date", "<=", term.end_date).execute(),
      reader.selectFrom("student_violations").innerJoin("students", "students.id", "student_violations.student_id").select(["students.profile_id as user_id", "student_violations.severity_points"]).where("student_violations.student_id", "in", studentIds).where("student_violations.occurred_at", ">=", startInstant).where("student_violations.occurred_at", "<", endInstant).where("student_violations.status", "!=", "dismissed").execute(),
    ]);
    const syncedAtWib = formatWib(getJakartaTime().now, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const linkedViolations = violations.flatMap((violation) => violation.user_id
      ? [{ user_id: violation.user_id, severity_points: violation.severity_points }]
      : []);
    const summaries = buildActivitySummaries(scopedStudents, { attendance, exceptions, tasks, reports, violations: linkedViolations }, syncedAtWib);
    let rows = 0;
    for (let offset = 0; offset < summaries.length; offset += 500) {
      const { data, error } = await supabase.rpc("save_report_card_activity_summaries", {
        p_term_id: termId,
        p_summaries: summaries.slice(offset, offset + 500),
      });
      if (error) return { success: false, message: errorToMessage(error) };
      rows += data ?? 0;
    }
    return { success: true, rows };
  } catch (error) {
    return { success: false, message: errorToMessage(error) };
  }
}

export async function updateAcademicTermRubricAction(termId: string, rubricSchema: Record<string, unknown>) {
  await requireRole(["pengurus"]);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(termId)) return { success: false, message: "Semester tidak valid." };
  if (!rubricSchema || typeof rubricSchema !== "object") return { success: false, message: "Rubrik tidak valid." };
  const diniyah = rubricSchema.diniyah as { subjects?: unknown } | undefined;
  const adab = rubricSchema.adab as { aspects?: unknown } | undefined;
  if (!Array.isArray(diniyah?.subjects) || !Array.isArray(adab?.aspects) || !rubricSchema.tahfidz || typeof rubricSchema.tahfidz !== "object") return { success: false, message: "Rubrik harus memiliki daftar mata pelajaran, aspek adab, dan struktur tahfidz." };
  if ([...diniyah.subjects, ...adab.aspects].some((item) => typeof item !== "string" || item.trim().length === 0 || item.length > 80)) return { success: false, message: "Nama mata pelajaran atau aspek adab tidak valid." };
  const { data, error } = await (await createClient()).rpc("update_academic_term_rubric", { p_term_id: termId, p_rubric_schema: rubricSchema });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, term: data };
}

export interface ConfirmedReportImportRow {
  studentId: string;
  tahfidzData?: unknown;
  diniyahScores?: unknown;
  adabScores?: unknown;
  attendanceSummary?: unknown;
}

interface ReportBatchJobResult {
  id: string;
  status: string;
  total_items: number;
  processed_items: number;
  failed_items: number;
  archive_file_id: string | null;
  error_summary: unknown;
}

export type QueueReportCardBatchResult =
  | { success: true; jobId: string; status: string; job: ReportBatchJobResult }
  | { success: false; message: string; code?: string; jobId?: string; status?: string; job?: ReportBatchJobResult };

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function jsonArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export async function confirmReportCardImportAction(termId: string, rows: ConfirmedReportImportRow[]) {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(termId) || !Array.isArray(rows) || rows.length > 250) return { success: false, imported: 0, errors: [{ message: "Semester atau jumlah baris tidak valid." }] };
  const seenStudentIds = new Set<string>();
  for (const row of rows) {
    if (!row || !UUID.test(row.studentId)) return { success: false, imported: 0, errors: [{ message: "Baris pratinjau memiliki santri yang tidak valid." }] };
    if (seenStudentIds.has(row.studentId)) {
      return { success: false, imported: 0, errors: [{ studentId: row.studentId, message: "Santri tercantum lebih dari sekali dalam impor." }] };
    }
    seenStudentIds.add(row.studentId);
  }
  const supabase = await createClient();
  const errors: Array<{ studentId: string; message: string }> = [];
  let imported = 0;
  for (const row of rows) {
    const studentId = row.studentId;
    const { error } = await supabase.rpc("upsert_wave5_report_card", {
      p_student_id: studentId,
      p_term_id: termId,
      p_tahfidz_data: jsonObject(row.tahfidzData),
      p_diniyah_scores: jsonArray(row.diniyahScores),
      p_adab_scores: jsonObject(row.adabScores),
      p_attendance_summary: jsonObject(row.attendanceSummary),
      p_status: "draft",
    });
    if (error) errors.push({ studentId, message: errorToMessage(error) });
    else imported += 1;
  }
  return { success: errors.length === 0, imported, errors };
}

export async function verifyReportCardAction(reportCardId: string) {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(reportCardId)) return { success: false, message: "Rapor tidak valid." };
  const { data, error } = await (await createClient()).rpc("verify_wave5_report_card", { p_report_card_id: reportCardId });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, reportCard: data };
}

export async function publishReportCardAction(reportCardId: string) {
  await requireRole(["pengurus"]);
  if (!UUID.test(reportCardId)) return { success: false, message: "Rapor tidak valid." };
  const { data, error } = await (await createClient()).rpc("publish_wave5_report_card", { p_report_card_id: reportCardId });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, reportCard: data };
}

export async function queueReportCardBatchAction(termId: string, scopeTeamId: string | null, idempotencyKey: string): Promise<QueueReportCardBatchResult> {
  const actor = await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(termId) || (scopeTeamId && !UUID.test(scopeTeamId)) || !UUID.test(idempotencyKey)) {
    return { success: false, message: "Semester, tim, atau kunci idempotensi tidak valid.", jobId: undefined, status: undefined, job: undefined };
  }
  if (!canDispatchInngestEvents()) {
    return { success: false, code: "INNGEST_NOT_CONFIGURED", message: "Generator massal belum dikonfigurasi untuk lingkungan ini. Atur INNGEST_EVENT_KEY atau gunakan Inngest Dev Server.", jobId: undefined, status: undefined, job: undefined };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_report_batch_job", {
    p_term_id: termId,
    p_scope_team_id: scopeTeamId,
    p_idempotency_key: idempotencyKey,
  });
  if (error || !data) return { success: false, message: error ? errorToMessage(error) : "Job batch gagal dibuat.", jobId: undefined, status: undefined, job: undefined };
  const job = data as ReportBatchJobResult;
  if (job.status === "completed") return { success: true, jobId: job.id, status: job.status, job };
  if (job.status === "failed") return { success: false, jobId: job.id, status: job.status, job, message: "Job ini sebelumnya gagal. Buat job baru setelah memperbaiki penyebabnya." };

  try {
    await inngest.send({ id: job.id, name: REPORT_CARD_BATCH_EVENT, data: { jobId: job.id, actorId: actor.id } });
  } catch (sendError) {
    return { success: false, jobId: job.id, status: job.status, job, message: `Pengiriman event belum terkonfirmasi; job tetap dapat dicoba ulang dengan ID yang sama. ${errorToMessage(sendError)}` };
  }
  return { success: true, jobId: job.id, status: job.status, job };
}

export async function getReportCardBatchStatusAction(jobId: string) {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(jobId)) return { success: false, message: "Job tidak valid." };
  const { data, error } = await (await createClient()).from("batch_jobs")
    .select("id,status,total_items,processed_items,failed_items,archive_file_id,error_summary,created_at,completed_at")
    .eq("id", jobId)
    .maybeSingle();
  if (error) return { success: false, message: errorToMessage(error) };
  if (!data) return { success: false, message: "Job tidak ditemukan atau tidak dalam scope tim Anda." };
  return { success: true, job: data };
}
