"use server";

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as fontkit from "@pdf-lib/fontkit";
import { requireRole } from "@/lib/auth/guards";
import { errorToMessage } from "@/lib/action-error";
import { cleanupPrivateEvidence, uploadPrivateEvidence } from "@/lib/storage/private-evidence";
import { storageAdapter } from "@/lib/storage/gdrive";
import { createClient } from "@/lib/supabase/server";
import type { FinanceResult } from "./queries";
import {
  pocketTransactionInputSchema,
  tuitionDecisionInputSchema,
  tuitionPaymentInputSchema,
  validationErrorMessage,
} from "@/lib/validations";

type PocketTransaction = "deposit" | "withdrawal" | "adjustment";
type TuitionDecision = "verified" | "rejected";

function failure(error: unknown, code = "FINANCE_FAILED"): FinanceResult<never> {
  return { ok: false, code, message: errorToMessage(error) };
}

async function createReceiptFile(input: {
  ownerProfileId: string;
  studentId: string;
  studentName: string;
  nis: string;
  billingMonth: string;
  amount: number;
  paymentId: string;
}): Promise<string> {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const page = document.addPage([595, 842]);
  const fontPath = path.join(process.cwd(), "node_modules", "@fontsource", "noto-sans", "files", "noto-sans-latin-ext-400-normal.woff2");
  const font = await document.embedFont(await readFile(fontPath), { subset: true });
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.33, 0.24);
  const monthDate = new Date(`${input.billingMonth}T00:00:00+07:00`);
  const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(monthDate);
  page.drawText("BUKTI PEMBAYARAN SYAHRIYAH", { x: 54, y: 765, size: 18, font: bold, color: ink });
  page.drawText("Pondok OS", { x: 54, y: 735, size: 11, font, color: ink });
  page.drawText(`Santri: ${input.studentName}`, { x: 54, y: 675, size: 12, font });
  page.drawText(`NIS: ${input.nis}`, { x: 54, y: 650, size: 12, font });
  page.drawText(`Bulan tagihan: ${monthLabel}`, { x: 54, y: 625, size: 12, font });
  page.drawText(`Jumlah dibayar: Rp ${new Intl.NumberFormat("id-ID").format(input.amount)}`, { x: 54, y: 600, size: 12, font });
  page.drawText(`Referensi: ${input.paymentId.slice(0, 8).toUpperCase()}`, { x: 54, y: 575, size: 10, font });
  page.drawText("Status: TERVERIFIKASI", { x: 54, y: 530, size: 12, font: bold, color: ink });

  const stored = await storageAdapter.upload({
    category: "finance",
    path: `receipts/${input.studentId}/${input.paymentId}-${randomUUID()}.pdf`,
    body: new Uint8Array(await document.save()),
    mimeType: "application/pdf",
  });
  const supabase = await createClient();
  const { data, error } = await supabase.from("stored_files").insert({
    gdrive_file_id: stored.id,
    folder_category: "finance",
    original_name: `kuitansi-syahriyah-${input.paymentId.slice(0, 8)}.pdf`,
    mime_type: "application/pdf",
    byte_size: stored.byteSize,
    visibility: "private_sensitive",
    owner_profile_id: input.ownerProfileId,
    related_student_id: input.studentId,
  }).select("id").single();
  if (error || !data) {
    await storageAdapter.delete(stored.id).catch(() => undefined);
    throw error ?? new Error("Metadata kuitansi tidak dapat disimpan.");
  }
  return data.id;
}

export async function recordPocketTransactionAction(input: {
  studentId: string;
  txType: PocketTransaction;
  amount: number;
  note: string;
  proof: File | null;
}): Promise<FinanceResult<unknown>> {
  let evidence: { metadataId: string } | null = null;
  let actorId: string | null = null;
  try {
    const actor = await requireRole(["pengurus"]);
    actorId = actor.id;
    const validation = pocketTransactionInputSchema.safeParse(input);
    if (!validation.success) {
      return { ok: false, code: "INVALID_INPUT", message: validationErrorMessage(validation.error, "Data mutasi uang saku tidak valid.") };
    }
    if (input.proof) evidence = await uploadPrivateEvidence({ file: input.proof, category: "finance", ownerProfileId: actor.id, studentId: input.studentId });
    const { data, error } = await (await createClient()).rpc("record_pocket_transaction", {
      p_student_id: input.studentId,
      p_tx_type: input.txType,
      p_amount: input.amount,
      p_note: input.note.trim(),
      p_proof_file_id: evidence?.metadataId ?? null,
    });
    if (error) {
      if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
      return failure(error);
    }
    return { ok: true, data };
  } catch (error) {
    if (evidence && actorId) await cleanupPrivateEvidence(evidence.metadataId, actorId).catch(() => undefined);
    return failure(error, "FORBIDDEN");
  }
}

export async function submitTuitionPaymentAction(input: {
  studentId: string;
  billingMonth: string;
  amount: number;
  proof: File | null;
}): Promise<FinanceResult<unknown>> {
  let evidence: { metadataId: string } | null = null;
  let actorId: string | null = null;
  try {
    const actor = await requireRole(["pengurus"]);
    actorId = actor.id;
    const validation = tuitionPaymentInputSchema.safeParse(input);
    if (!validation.success) {
      return { ok: false, code: "INVALID_INPUT", message: validationErrorMessage(validation.error, "Data pembayaran syahriyah tidak valid.") };
    }
    if (input.proof) evidence = await uploadPrivateEvidence({ file: input.proof, category: "finance", ownerProfileId: actor.id, studentId: input.studentId });
    const { data, error } = await (await createClient()).rpc("submit_tuition_payment", {
      p_student_id: input.studentId,
      p_billing_month: `${input.billingMonth}-01`,
      p_amount: input.amount,
      p_proof_file_id: evidence?.metadataId ?? null,
    });
    if (error) {
      if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
      return failure(error);
    }
    return { ok: true, data };
  } catch (error) {
    if (evidence && actorId) await cleanupPrivateEvidence(evidence.metadataId, actorId).catch(() => undefined);
    return failure(error, "FORBIDDEN");
  }
}

export async function verifyTuitionPaymentAction(input: {
  paymentId: string;
  decision: TuitionDecision;
  rejectionReason?: string;
}): Promise<FinanceResult<unknown>> {
  let receiptFileId: string | null = null;
  let actorId: string | null = null;
  try {
    const actor = await requireRole(["pengurus"]);
    actorId = actor.id;
    const validation = tuitionDecisionInputSchema.safeParse(input);
    if (!validation.success) {
      if (input?.decision === "rejected" && validation.error.issues.some((issue) => issue.path[0] === "rejectionReason")) {
        return { ok: false, code: "REASON_REQUIRED", message: "Alasan penolakan minimal 3 karakter." };
      }
      return { ok: false, code: "INVALID_INPUT", message: validationErrorMessage(validation.error, "Data verifikasi pembayaran tidak valid.") };
    }
    const supabase = await createClient();
    const { data: payment, error: paymentError } = await supabase.from("tuition_payments")
      .select("id,student_id,billing_month,amount,status,students(full_name,nis)").eq("id", input.paymentId).maybeSingle();
    if (paymentError) return failure(paymentError);
    if (!payment || payment.status === "verified") return { ok: false, code: "PAYMENT_UNAVAILABLE", message: "Pembayaran tidak ditemukan atau sudah diverifikasi." };
    if (input.decision === "verified") {
      const student = Array.isArray(payment.students) ? payment.students[0] : payment.students;
      if (!student?.full_name || !student?.nis) return { ok: false, code: "STUDENT_UNAVAILABLE", message: "Data santri untuk kuitansi tidak tersedia." };
      receiptFileId = await createReceiptFile({
        ownerProfileId: actor.id,
        studentId: payment.student_id,
        studentName: student.full_name,
        nis: student.nis,
        billingMonth: payment.billing_month,
        amount: Number(payment.amount),
        paymentId: payment.id,
      });
    }
    const { data, error } = await supabase.rpc("verify_tuition_payment", {
      p_payment_id: input.paymentId,
      p_decision: input.decision,
      p_rejection_reason: input.decision === "rejected" ? input.rejectionReason?.trim() ?? null : null,
      p_receipt_file_id: receiptFileId,
    });
    if (error) {
      if (receiptFileId) await cleanupPrivateEvidence(receiptFileId, actor.id).catch(() => undefined);
      return failure(error);
    }
    return { ok: true, data };
  } catch (error) {
    if (receiptFileId && actorId) await cleanupPrivateEvidence(receiptFileId, actorId).catch(() => undefined);
    return failure(error, "FORBIDDEN");
  }
}