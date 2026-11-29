import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { matchStudent, parseCsv, parseXlsx } from "@/modules/report-cards/parser";
import { storageAdapter } from "@/lib/storage/gdrive";
import { extractReportRowsFromImage } from "@/modules/report-cards/smart-scan";
import type { ParsedReportRow } from "@/modules/report-cards/types";

export const runtime = "nodejs";
const MAX_FILE_BYTES = 12 * 1024 * 1024;
const MAX_PREVIEW_ROWS = 250;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["pengurus", "koordinator"]);
    const form = await request.formData();
    const file = form.get("file");
    const termId = String(form.get("term_id") ?? "");
    if (!(file instanceof File) || !UUID.test(termId)) return NextResponse.json({ error: "File dan semester yang valid wajib diisi." }, { status: 400 });
    if (file.size === 0 || file.size > MAX_FILE_BYTES) return NextResponse.json({ error: "Ukuran file harus antara 1 byte dan 12 MB." }, { status: 413 });

    const lowerName = file.name.toLowerCase();
    const isCsv = lowerName.endsWith(".csv");
    const isXlsx = lowerName.endsWith(".xlsx");
    const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|webp|heic)$/i.test(lowerName);
    if (!isCsv && !isXlsx && !isImage) return NextResponse.json({ error: "Format yang didukung: CSV, XLSX, PNG, JPG, WEBP, atau HEIC." }, { status: 415 });

    const body = new Uint8Array(await file.arrayBuffer());
    const supabase = await createClient();
    const { data: students, error } = await supabase.from("students").select("id,nis,full_name").eq("is_active", true);
    if (error) throw error;
    let rows: ParsedReportRow[] = [];
    let parser = "manual-review-required";
    if (isCsv) {
      rows = parseCsv(new TextDecoder("utf-8", { fatal: true }).decode(body));
      parser = "csv";
    } else if (isXlsx) {
      rows = parseXlsx(body);
      parser = "xlsx";
    } else {
      const extension = /\.(png|jpe?g|webp|heic)$/i.exec(lowerName)?.[1]?.toLowerCase();
      const imageMime = file.type || (extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : extension === "heic" ? "image/heic" : "image/jpeg");
      try {
        const scan = await extractReportRowsFromImage(body, imageMime);
        rows = scan.rows;
        parser = scan.mode;
      } catch {
        parser = "manual-review-required";
      }
    }
    if (rows.length > MAX_PREVIEW_ROWS) return NextResponse.json({ error: `File berisi lebih dari ${MAX_PREVIEW_ROWS} baris; pecah file sebelum mengimpor.` }, { status: 413 });

    const previewRows = rows.map((row) => {
      const match = matchStudent(row, students ?? []);
      return {
        sourceRow: row.sourceRow,
        row,
        studentId: match.student?.id ?? null,
        studentName: match.student?.full_name ?? null,
        studentNis: match.student?.nis ?? null,
        confidence: match.confidence,
        selected: Boolean(match.student && match.confidence >= 0.85),
      };
    });

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-100) || "import-file";
    const raw = await storageAdapter.upload({ category: "raw-imports", path: `${termId}/${randomUUID()}-${safeName}`, body, mimeType: file.type || "application/octet-stream" });
    const { error: metadataError } = await supabase.from("stored_files").insert({
      gdrive_file_id: raw.id,
      folder_category: "raw-imports",
      original_name: safeName,
      mime_type: file.type || "application/octet-stream",
      byte_size: body.byteLength,
      visibility: "private_sensitive",
      owner_profile_id: actor.id,
    });
    if (metadataError) {
      await storageAdapter.delete(raw.id).catch(() => undefined);
      throw metadataError;
    }

    return NextResponse.json({ previewRows, students: students ?? [], parser, sourceStored: true }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal memproses unggahan";
    const status = message.startsWith("FORBIDDEN") ? 403 : message.startsWith("UNAUTHORIZED") ? 401 : message.startsWith("INVALID_") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
