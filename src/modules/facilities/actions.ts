"use server";

import { errorToMessage } from "@/lib/action-error";
import { requireRole } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { cleanupPrivateEvidence, uploadPrivateEvidence } from "@/lib/storage/private-evidence";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createFacilityAssetAction(input: { name: string; category: string; location: string; teamId: string | null; quantity: number }) {
  await requireRole(["pengurus"]);
  if (input.teamId && !UUID.test(input.teamId)) return { success: false, message: "Tim tidak valid." };
  if (input.name.trim().length < 2 || input.category.trim().length < 2 || input.location.trim().length < 2 || !Number.isInteger(input.quantity) || input.quantity < 0) {
    return { success: false, message: "Nama, kategori, lokasi, dan jumlah aset harus valid." };
  }
  const { data, error } = await (await createClient()).rpc("create_facility_asset", {
    p_asset_name: input.name.trim(),
    p_asset_category: input.category.trim(),
    p_location: input.location.trim(),
    p_team_id: input.teamId,
    p_quantity: input.quantity,
  });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, asset: data };
}

export async function updateFacilityAssetAction(assetId: string, condition: "baik" | "perlu_perbaikan" | "rusak", status: "active" | "maintenance" | "retired", quantity: number) {
  await requireRole(["pengurus"]);
  if (!UUID.test(assetId) || !Number.isInteger(quantity) || quantity < 0) return { success: false, message: "Data aset tidak valid." };
  const { data, error } = await (await createClient()).rpc("update_facility_asset", {
    p_asset_id: assetId,
    p_condition: condition,
    p_status: status,
    p_quantity: quantity,
  });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, asset: data };
}

export async function createFacilityTicketAction(input: {
  title: string;
  description: string;
  location: string;
  classification: "repair" | "procurement";
  urgency: "low" | "normal" | "high" | "urgent";
  teamId: string | null;
  assetId: string | null;
  evidence: File | null;
}) {
  const actor = await requireRole(["pengurus", "koordinator"]);
  if (input.teamId && !UUID.test(input.teamId)) return { success: false, message: "Tim tidak valid." };
  if (hasAnyRole(actor, ["koordinator"]) && !hasAnyRole(actor, ["pengurus"]) && !input.teamId) return { success: false, message: "Koordinator harus memilih tim yang ditugaskan." };
  if (input.assetId && !UUID.test(input.assetId)) return { success: false, message: "Aset tidak valid." };
  if (input.title.trim().length < 3 || input.description.trim().length < 5 || input.location.trim().length < 2) return { success: false, message: "Judul, deskripsi, dan lokasi wajib diisi." };
  let evidence: { metadataId: string; gdriveFileId: string } | null = null;
  try {
    if (input.evidence) evidence = await uploadPrivateEvidence({ file: input.evidence, category: "facilities", ownerProfileId: actor.id, teamId: input.teamId });
    const { data, error } = await (await createClient()).rpc("create_facility_ticket", {
      p_title: input.title.trim(),
      p_description: input.description.trim(),
      p_location: input.location.trim(),
      p_classification: input.classification,
      p_urgency: input.urgency,
      p_team_id: input.teamId,
      p_asset_id: input.assetId,
      p_evidence_file_id: evidence?.metadataId ?? null,
    });
    if (error) {
      if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
      return { success: false, message: errorToMessage(error) };
    }
    return { success: true, ticket: data };
  } catch (error) {
    if (evidence) await cleanupPrivateEvidence(evidence.metadataId, actor.id).catch(() => undefined);
    return { success: false, message: errorToMessage(error) };
  }
}

export async function updateFacilityTicketAction(ticketId: string, status: "in_progress" | "resolved" | "closed" | "rejected", resolution: string) {
  await requireRole(["pengurus", "koordinator"]);
  if (!UUID.test(ticketId) || resolution.trim().length < 3) return { success: false, message: "Tindak lanjut wajib diisi." };
  const { data, error } = await (await createClient()).rpc("update_facility_ticket", {
    p_ticket_id: ticketId,
    p_status: status,
    p_resolution: resolution.trim(),
  });
  return error ? { success: false, message: errorToMessage(error) } : { success: true, ticket: data };
}