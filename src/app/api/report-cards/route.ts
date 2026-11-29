import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    await requireRole(["pengurus", "koordinator"]);
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 512 * 1024) return NextResponse.json({ error: "Payload rapor terlalu besar." }, { status: 413 });
    const payload = await request.json() as Record<string, unknown>;
    if (!UUID.test(String(payload.studentId ?? "")) || !UUID.test(String(payload.termId ?? ""))) {
      return NextResponse.json({ error: "Santri atau semester tidak valid." }, { status: 400 });
    }
    const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
    if ((payload.status ?? "draft") !== "draft" || !isRecord(payload.tahfidzData ?? {}) || !Array.isArray(payload.diniyahScores ?? []) || !isRecord(payload.adabScores ?? {}) || !isRecord(payload.attendanceSummary ?? {})) {
      return NextResponse.json({ error: "Blok nilai atau status rapor tidak valid." }, { status: 400 });
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("upsert_wave5_report_card", {
      p_student_id: payload.studentId as string, p_term_id: payload.termId as string, p_tahfidz_data: payload.tahfidzData ?? {},
      p_diniyah_scores: payload.diniyahScores ?? [], p_adab_scores: payload.adabScores ?? {},
      p_attendance_summary: payload.attendanceSummary ?? {}, p_status: "draft",
    });
    if (error) {
      const message = error.message || "Gagal menyimpan rapor.";
      const status = message.startsWith("FORBIDDEN") ? 403 : message.startsWith("UNAUTHORIZED") ? 401 : 400;
      return NextResponse.json({ error: message }, { status });
    }
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal menyimpan rapor.";
    const status = message.startsWith("FORBIDDEN") ? 403 : message.startsWith("UNAUTHORIZED") ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
