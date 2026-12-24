export const RESOURCE_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const MAX_RESOURCE_DOCUMENT_BYTES = 10 * 1024 * 1024;

export function validateResourceDocument(file: { type: string; size: number } | null | undefined): { ok: boolean; message?: string } {
  if (!file) return { ok: false, message: "Dokumen wajib dipilih." };
  if (!RESOURCE_DOCUMENT_MIME_TYPES.includes(file.type as typeof RESOURCE_DOCUMENT_MIME_TYPES[number])) return { ok: false, message: "Gunakan PDF atau dokumen Office yang didukung." };
  if (file.size < 1 || file.size > MAX_RESOURCE_DOCUMENT_BYTES) return { ok: false, message: "Ukuran dokumen maksimal 10 MB." };
  return { ok: true };
}

export function safeResourceFileName(name: string): string {
  return name.trim().replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 160) || "resource-document";
}

