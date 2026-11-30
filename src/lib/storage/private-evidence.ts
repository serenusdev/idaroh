import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { storageAdapter } from "@/lib/storage/gdrive";
import type { StorageCategory } from "@/lib/storage/adapter";

const MAX_EVIDENCE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function safeFileName(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-100) || "evidence";
}

export async function uploadPrivateEvidence(params: {
  file: File;
  category: Extract<StorageCategory, "violations" | "facilities" | "health" | "finance">;
  ownerProfileId: string;
  studentId?: string | null;
  teamId?: string | null;
}) {
  if (!(params.file instanceof File) || params.file.size <= 0 || params.file.size > MAX_EVIDENCE_BYTES) {
    throw new Error("Ukuran bukti harus antara 1 byte dan 8 MB.");
  }
  if (!ALLOWED_MIME.has(params.file.type)) throw new Error("Format bukti harus JPG, PNG, WEBP, atau PDF.");
  const fileName = safeFileName(params.file.name);
  const path = `${params.category}/${params.studentId ?? params.teamId ?? "umum"}/${randomUUID()}-${fileName}`;
  const stored = await storageAdapter.upload({
    category: params.category,
    path,
    body: new Uint8Array(await params.file.arrayBuffer()),
    mimeType: params.file.type,
  });
  const supabase = await createClient();
  const { data, error } = await supabase.from("stored_files").insert({
    gdrive_file_id: stored.id,
    folder_category: params.category,
    original_name: fileName,
    mime_type: params.file.type,
    byte_size: stored.byteSize,
    visibility: "private_sensitive",
    owner_profile_id: params.ownerProfileId,
    related_student_id: params.studentId ?? null,
    related_team_id: params.teamId ?? null,
  }).select("id").single();
  if (error || !data) {
    await storageAdapter.delete(stored.id).catch(() => undefined);
    throw error ?? new Error("Metadata bukti tidak dapat disimpan.");
  }
  return { metadataId: data.id, gdriveFileId: stored.id };
}

export async function cleanupPrivateEvidence(metadataId: string, ownerProfileId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("stored_files").select("id,gdrive_file_id").eq("id", metadataId).eq("owner_profile_id", ownerProfileId).maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: metadataError } = await admin.from("stored_files").delete().eq("id", metadataId).eq("owner_profile_id", ownerProfileId);
  if (metadataError) throw metadataError;
  await storageAdapter.delete(data.gdrive_file_id);
}