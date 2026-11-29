import { createAdminClient } from "@/lib/supabase/admin";
import { getReadOnlyDb } from "@/lib/db/reader";
import { getJakartaTime } from "@/lib/auth/guards";
import { storageAdapter } from "@/lib/storage/gdrive";
import { renderReportCardPdf } from "@/modules/report-cards/pdf";
import type { ReportCardBatchItem } from "@/modules/report-cards/types";
import { chunk } from "./report-batch";
import { inngest, REPORT_CARD_BATCH_EVENT } from "./client";

type BatchEventData = { jobId: string; actorId: string };
type BatchPlan = {
  jobId: string;
  termId: string;
  termCode: string;
  termName: string;
  scopeTeamId: string | null;
  actorId: string;
  status: "queued" | "running" | "completed" | "failed";
  totalItems: number;
  processedItems: number;
  attemptCount: number;
  cardIds: string[];
};
type StoredOutput = { reportCardId: string; gdriveFileId: string };
type StoredMetadata = { metadataId: string; gdriveFileId: string; byteSize: number };

function safeSegment(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-|-$/g, "") || "tanpa-label";
}

async function updateBatchJob(jobId: string, values: Record<string, unknown>) {
  const admin = createAdminClient();
  const { error } = await admin.from("batch_jobs").update(values).eq("id", jobId);
  if (error) throw error;
}

async function findPrivateFile(actorId: string, fileName: string): Promise<StoredMetadata | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("stored_files")
    .select("id,gdrive_file_id,byte_size")
    .eq("folder_category", "rapor")
    .eq("owner_profile_id", actorId)
    .eq("original_name", fileName)
    .maybeSingle();
  if (error) throw error;
  return data ? { metadataId: data.id, gdriveFileId: data.gdrive_file_id, byteSize: data.byte_size } : null;
}

async function resolveBatchPlan({ jobId, actorId }: BatchEventData): Promise<BatchPlan> {
  const admin = createAdminClient();
  const [{ data: job, error: jobError }, { data: actor, error: actorError }, { data: roleLinks, error: roleLinkError }] = await Promise.all([
    admin.from("batch_jobs").select("id,term_id,scope_team_id,created_by,status,total_items,processed_items,attempt_count").eq("id", jobId).maybeSingle(),
    admin.from("profiles").select("id,status").eq("id", actorId).maybeSingle(),
    admin.from("user_roles").select("role_id").eq("user_id", actorId).is("revoked_at", null),
  ]);
  if (jobError) throw jobError;
  if (actorError) throw actorError;
  if (roleLinkError) throw roleLinkError;
  if (!job || !actor || job.created_by !== actorId) throw new Error("REPORT_BATCH_NOT_FOUND");
  if (!job.term_id) throw new Error("REPORT_BATCH_TERM_NOT_FOUND");
  if (actor.status !== "active") throw new Error("REPORT_BATCH_ACTOR_INACTIVE");

  const roleIds = ((roleLinks ?? []) as Array<{ role_id: string }>).map((link) => link.role_id);
  if (!roleIds.length) throw new Error("REPORT_BATCH_FORBIDDEN");
  const { data: roleRows, error: rolesError } = await admin.from("roles").select("key").in("id", roleIds);
  if (rolesError) throw rolesError;
  const roleKeys = new Set(((roleRows ?? []) as Array<{ key: string }>).map((role) => role.key));
  const isPengurus = roleKeys.has("pengurus");
  const isCoordinator = roleKeys.has("koordinator");
  if (!isPengurus && !isCoordinator) throw new Error("REPORT_BATCH_FORBIDDEN");
  if (job.status === "failed") throw new Error("REPORT_BATCH_FAILED");

  const teamId = job.scope_team_id;
  if (teamId) {
    const { data: team, error: teamError } = await admin.from("teams").select("id,status").eq("id", teamId).maybeSingle();
    if (teamError) throw teamError;
    if (!team || team.status !== "active") throw new Error("REPORT_BATCH_TEAM_INACTIVE");
    if (!isPengurus) {
      const { data: membership, error: membershipError } = await admin.from("team_members")
        .select("team_id")
        .eq("team_id", teamId)
        .eq("user_id", actorId)
        .eq("team_role", "coordinator")
        .lte("valid_from", getJakartaTime().dateStr)
        .is("valid_to", null)
        .maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) throw new Error("REPORT_BATCH_SCOPE_REVOKED");
    }
  } else if (!isPengurus) {
    throw new Error("REPORT_BATCH_TEAM_REQUIRED");
  }

  const [{ data: term, error: termError }, { data: assignmentRows, error: assignmentError }] = await Promise.all([
    admin.from("academic_terms").select("id,code,name,is_locked").eq("id", job.term_id).maybeSingle(),
    teamId
      ? admin.from("student_team_assignments").select("student_id").eq("team_id", teamId).is("unassigned_at", null)
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (termError) throw termError;
  if (assignmentError) throw assignmentError;
  if (!term || term.is_locked) throw new Error("REPORT_BATCH_TERM_LOCKED");

  const studentIds = assignmentRows
    ? [...new Set<string>(((assignmentRows ?? []) as Array<{ student_id: string }>).map((assignment) => assignment.student_id))]
    : null;
  const db = getReadOnlyDb();
  let cardsQuery = db.selectFrom("report_cards")
    .innerJoin("students", "students.id", "report_cards.student_id")
    .select("report_cards.id")
    .where("report_cards.term_id", "=", term.id)
    .where("report_cards.status", "=", "published")
    .where("students.is_active", "=", true);
  if (studentIds) {
    if (!studentIds.length) return {
      jobId: job.id, termId: term.id, termCode: term.code, termName: term.name, scopeTeamId: teamId,
      actorId, status: job.status, totalItems: 0, processedItems: 0,
      attemptCount: job.attempt_count, cardIds: [],
    };
    cardsQuery = cardsQuery.where("report_cards.student_id", "in", studentIds);
  }
  const cardRows = await cardsQuery.orderBy("report_cards.student_id").execute();
  return {
    jobId: job.id,
    termId: term.id,
    termCode: term.code,
    termName: term.name,
    scopeTeamId: teamId,
    actorId,
    status: job.status,
    totalItems: cardRows.length,
    processedItems: job.processed_items,
    attemptCount: job.attempt_count,
    cardIds: cardRows.map((row) => row.id),
  };
}

async function getBatchItem(cardId: string, termId: string): Promise<ReportCardBatchItem | null> {
  const row = await getReadOnlyDb().selectFrom("report_cards")
    .innerJoin("students", "students.id", "report_cards.student_id")
    .innerJoin("academic_terms", "academic_terms.id", "report_cards.term_id")
    .select([
      "report_cards.id", "report_cards.student_id", "report_cards.verification_hash",
      "report_cards.tahfidz_data", "report_cards.diniyah_scores", "report_cards.adab_scores", "report_cards.attendance_summary",
      "students.nis", "students.full_name", "students.dorm_room", "students.halaqah_group",
      "academic_terms.code as term_code", "academic_terms.name as term_name",
    ])
    .where("report_cards.id", "=", cardId)
    .where("report_cards.term_id", "=", termId)
    .where("report_cards.status", "=", "published")
    .where("students.is_active", "=", true)
    .executeTakeFirst();
  if (!row) return null;
  const asRecord = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return {
    id: row.id,
    studentId: row.student_id,
    nis: row.nis,
    fullName: row.full_name,
    termCode: row.term_code,
    termName: row.term_name,
    dormRoom: row.dorm_room,
    halaqahGroup: row.halaqah_group,
    verificationHash: row.verification_hash,
    tahfidzData: asRecord(row.tahfidz_data),
    diniyahScores: Array.isArray(row.diniyah_scores) ? row.diniyah_scores : [],
    adabScores: asRecord(row.adab_scores),
    attendanceSummary: asRecord(row.attendance_summary),
  };
}

async function insertPrivateFileMetadata(params: {
  actorId: string;
  fileName: string;
  stored: { id: string; byteSize: number };
  mimeType: string;
  studentId?: string;
  reportCardId?: string;
}) {
  const admin = createAdminClient();
  const { data: metadata, error: metadataError } = await admin.from("stored_files").insert({
    gdrive_file_id: params.stored.id,
    folder_category: "rapor",
    original_name: params.fileName,
    mime_type: params.mimeType,
    byte_size: params.stored.byteSize,
    visibility: "private_sensitive",
    owner_profile_id: params.actorId,
    related_student_id: params.studentId ?? null,
    related_report_card_id: params.reportCardId ?? null,
  }).select("id").single();
  if (metadataError || !metadata) {
    await storageAdapter.delete(params.stored.id).catch(() => undefined);
    throw metadataError ?? new Error("Metadata PDF tidak dapat disimpan");
  }
  return { metadataId: metadata.id, gdriveFileId: params.stored.id, byteSize: params.stored.byteSize };
}

async function storePrivateFile(params: {
  actorId: string;
  fileName: string;
  path: string;
  body: Uint8Array;
  mimeType: string;
  studentId?: string;
  reportCardId?: string;
}) {
  const existing = await findPrivateFile(params.actorId, params.fileName);
  if (existing) return existing;

  const stored = await storageAdapter.upload({ category: "rapor", path: params.path, body: params.body, mimeType: params.mimeType });
  return insertPrivateFileMetadata({ actorId: params.actorId, fileName: params.fileName, stored, mimeType: params.mimeType, studentId: params.studentId, reportCardId: params.reportCardId });
}

async function loadStoredPdf(output: StoredOutput, archivePath: string) {
  const response = await storageAdapter.download(output.gdriveFileId);
  if (!response.ok) throw new Error("REPORT_BATCH_SOURCE_FILE_UNAVAILABLE");
  return { name: archivePath, body: new Uint8Array(await response.arrayBuffer()) };
}

export const generateReportCardBatch = inngest.createFunction(
  {
    id: "generate-report-card-batch",
    triggers: { event: REPORT_CARD_BATCH_EVENT },
    retries: 3,
    idempotency: "event.data.jobId",
    concurrency: [{ key: "event.data.jobId", limit: 1 }],
    onFailure: async ({ event }) => {
      const payload = (event.data as { event?: { data?: BatchEventData } }).event?.data;
      if (!payload?.jobId) return;
      const admin = createAdminClient();
      const { error } = await admin.from("batch_jobs").update({
        status: "failed",
        failed_items: 1,
        error_summary: [{ code: "REPORT_BATCH_GENERATION_FAILED" }],
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", payload.jobId);
      if (error) throw error;
    },
  },
  async ({ event, step }) => {
    const eventData = event.data as BatchEventData;
    const plan = await step.run("authorize-batch-and-list-published-cards", () => resolveBatchPlan(eventData));
    if (plan.status === "completed") return { status: "completed", jobId: plan.jobId };

    await step.run("mark-batch-running", () => updateBatchJob(plan.jobId, {
      status: "running",
      total_items: plan.totalItems,
      attempt_count: plan.attemptCount + 1,
      updated_at: new Date().toISOString(),
    }));

    const outputs: StoredOutput[] = [];
    const groups = chunk(plan.cardIds);
    for (const [chunkIndex, cardIds] of groups.entries()) {
      const generated = await step.run(`render-pdf-chunk-${chunkIndex + 1}`, async () => {
        const currentPlan = await resolveBatchPlan(eventData);
        const currentIds = new Set(currentPlan.cardIds);
        if (cardIds.some((cardId) => !currentIds.has(cardId))) throw new Error("REPORT_BATCH_SCOPE_REVOKED");
        const files: StoredOutput[] = [];
        for (const cardId of cardIds) {
          const item = await getBatchItem(cardId, plan.termId);
          if (!item) throw new Error("REPORT_CARD_NOT_PUBLISHED");
          const fileName = `${plan.jobId}-${item.id}.pdf`;
          const room = safeSegment(item.dormRoom ?? "tanpa-kamar");
          const halaqah = safeSegment(item.halaqahGroup ?? "tanpa-halaqah");
          const path = `${safeSegment(plan.termCode)}/${room}/${halaqah}/${plan.jobId}/${fileName}`;
          const pdf = await renderReportCardPdf(item, process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
          const stored = await storePrivateFile({
            actorId: plan.actorId,
            fileName,
            path,
            body: pdf,
            mimeType: "application/pdf",
            studentId: item.studentId,
            reportCardId: item.id,
          });
          files.push({ reportCardId: item.id, gdriveFileId: stored.gdriveFileId });
        }
        const completedBefore = outputs.length;
        await updateBatchJob(plan.jobId, { processed_items: completedBefore + files.length, updated_at: new Date().toISOString() });
        return files;
      });
      outputs.push(...generated);
    }

    const archive = await step.run("create-private-zip-archive", async () => {
      const archiveFileName = `${plan.jobId}-rapor-${safeSegment(plan.termCode)}.zip`;
      const archivePath = `${safeSegment(plan.termCode)}/arsip/${plan.jobId}/${archiveFileName}`;
      const existing = await findPrivateFile(plan.actorId, archiveFileName);
      if (existing) return existing;

      const archiveFiles: Array<{ name: string; body: Uint8Array }> = [];
      for (const output of outputs) {
        const item = await getBatchItem(output.reportCardId, plan.termId);
        if (!item) throw new Error("REPORT_CARD_NOT_PUBLISHED");
        const room = safeSegment(item.dormRoom ?? "tanpa-kamar");
        const halaqah = safeSegment(item.halaqahGroup ?? "tanpa-halaqah");
        const fileName = `${item.nis}_${safeSegment(item.fullName)}.pdf`;
        archiveFiles.push(await loadStoredPdf(output, `${room}/${halaqah}/${fileName}`));
      }
      const stored = await storageAdapter.createArchive({ category: "rapor", path: archivePath, files: archiveFiles });
      return insertPrivateFileMetadata({ actorId: plan.actorId, fileName: archiveFileName, stored, mimeType: "application/zip" });
    });

    await step.run("mark-batch-completed", () => updateBatchJob(plan.jobId, {
      status: "completed",
      total_items: plan.cardIds.length,
      processed_items: outputs.length,
      failed_items: Math.max(0, plan.cardIds.length - outputs.length),
      zip_gdrive_file_id: archive.gdriveFileId,
      archive_file_id: archive.metadataId,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      error_summary: [],
    }));
    return { status: "completed", jobId: plan.jobId, processed: outputs.length, archiveFileId: archive.metadataId };
  },
);