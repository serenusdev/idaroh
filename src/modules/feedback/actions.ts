"use server";

import { errorToMessage } from "@/lib/action-error";
import { getJakartaTime, requireRole } from "@/lib/auth/guards";
import { summarizeAnonymousFeedback, type FeedbackModeration } from "@/lib/ai/gemini";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TRACKING_CODE = /^[a-f0-9]{32}$/i;
const CATEGORIES = ["akademik", "kegiatan", "fasilitas", "kesehatan", "lainnya"] as const;
export type AnonymousFeedbackSubmissionResult = { success: true; trackingCode: string } | { success: false; message: string };

export async function submitAnonymousFeedbackAction(input: { category: string; teamId: string | null; message: string }): Promise<AnonymousFeedbackSubmissionResult> {
  if (!CATEGORIES.includes(input.category as typeof CATEGORIES[number])) return { success: false, message: "Kategori aspirasi tidak valid." };
  if (input.teamId && !UUID.test(input.teamId)) return { success: false, message: "Tim tidak valid." };
  if (input.message.trim().length < 10 || input.message.length > 5000) return { success: false, message: "Pesan harus 10–5.000 karakter." };
  try {
    const { data, error } = await (await createClient()).rpc("submit_anonymous_feedback", {
      p_category: input.category,
      p_target_team_id: input.teamId,
      p_message: input.message.trim(),
    });
    if (error) return { success: false, message: errorToMessage(error) };
    if (typeof data !== "string" || !TRACKING_CODE.test(data)) return { success: false, message: "Aspirasi tersimpan, tetapi kode pelacakan gagal dibuat." };
    return { success: true, trackingCode: data };
  } catch (error) {
    return { success: false, message: errorToMessage(error) };
  }
}

export async function getAnonymousFeedbackStatusAction(trackingCode: string) {
  if (!TRACKING_CODE.test(trackingCode)) return { success: false, message: "Kode pelacakan tidak valid." };
  const { data, error } = await (await createClient()).rpc("get_anonymous_feedback_status", { p_tracking_code: trackingCode });
  if (error) return { success: false, message: errorToMessage(error) };
  const status = Array.isArray(data) ? data[0] : null;
  return status?.is_found
    ? { success: true, status: status.status, responseText: status.response_text, respondedAt: status.responded_at }
    : { success: false, message: "Kode tidak ditemukan." };
}

export async function getAnonymousFeedbackQueueAction() {
  await requireRole(["pengurus", "koordinator"]);
  const { data, error } = await (await createClient()).from("anonymous_feedback")
    .select("id,category,target_team_id,message,status,moderation_status,moderation_note,response_text,responded_at,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data ?? [];
}

export async function updateAnonymousFeedbackAction(input: { id: string; status: "under_review" | "responded" | "closed"; moderationStatus: "unreviewed" | "reviewed" | "redacted"; moderationNote: string; responseText: string }) {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(input.id)) return { success: false, message: "Aspirasi tidak valid." };
  const { data, error } = await (await createClient()).rpc("update_anonymous_feedback", {
    p_feedback_id: input.id,
    p_status: input.status,
    p_moderation_status: input.moderationStatus,
    p_moderation_note: input.moderationNote.trim() || null,
    p_response_text: input.responseText.trim() || null,
  });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, feedback: data };
}

export type FeedbackSummaryActionResult = { success: true; month: string; summary: FeedbackModeration } | { success: false; message: string };

export async function summarizeAnonymousFeedbackAction(): Promise<FeedbackSummaryActionResult> {
  await requireRole(["pengurus"]);
  if (!process.env.GEMINI_API_KEY?.trim()) return { success: false, message: "Gemini belum dikonfigurasi; tinjau aspirasi secara manual." };
  const today = getJakartaTime().dateStr;
  const [year, month] = today.split("-").map(Number);
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01T00:00:00+07:00`;
  const nextMonthDate = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const nextMonthStart = `${nextMonthDate}T00:00:00+07:00`;
  const supabase = await createClient();
  const { data: quota, error: quotaError } = await supabase.rpc("consume_gemini_daily_quota", { p_purpose: "feedback", p_student_id: null });
  if (quotaError || !quota) return { success: false, message: "Gemini tidak tersedia atau kuota moderasi hari ini habis." };
  const { data, error } = await supabase.from("anonymous_feedback").select("message").gte("created_at", monthStart).lt("created_at", nextMonthStart).order("created_at", { ascending: false }).limit(30);
  if (error) return { success: false, message: errorToMessage(error) };
  if (!data?.length) return { success: false, message: "Belum ada aspirasi pada bulan ini untuk diringkas." };
  const result = await summarizeAnonymousFeedback((data ?? []).map((item) => item.message));
  return result.ok ? { success: true, month: today.slice(0, 7), summary: result.data } : { success: false, message: "Ringkasan AI tidak tersedia; tinjau pesan secara manual." };
}