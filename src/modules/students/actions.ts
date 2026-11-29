"use server";

import { errorToMessage } from "@/lib/action-error";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface StudentMasterInput {
  fullName: string;
  gender: "L" | "P" | null;
  dormRoom: string | null;
  halaqahGroup: string | null;
  teamId: string | null;
}

export async function createStudentMasterAction(input: StudentMasterInput) {
  await requireRole(["pengurus"]);
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) return { success: false, message: "Nama santri harus 2–120 karakter." };
  if (input.teamId && !UUID.test(input.teamId)) return { success: false, message: "Tim tidak valid." };

  const { data, error } = await (await createClient()).rpc("create_student_master", {
    p_full_name: fullName,
    p_gender: input.gender,
    p_dorm_room: input.dormRoom?.trim() || null,
    p_halaqah_group: input.halaqahGroup?.trim() || null,
    p_profile_id: null,
    p_team_id: input.teamId,
  });
  if (error) return { success: false, message: errorToMessage(error) };
  return { success: true, student: data };
}

export async function updateStudentMasterAction(studentId: string, input: Omit<StudentMasterInput, "teamId"> & { isActive: boolean }) {
  await requireRole(["pengurus"]);
  if (!UUID.test(studentId)) return { success: false, message: "Santri tidak valid." };
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) return { success: false, message: "Nama santri harus 2–120 karakter." };

  const { data, error } = await (await createClient()).rpc("update_student_master", {
    p_student_id: studentId,
    p_full_name: fullName,
    p_gender: input.gender,
    p_dorm_room: input.dormRoom?.trim() || null,
    p_halaqah_group: input.halaqahGroup?.trim() || null,
    p_is_active: input.isActive,
  });
  if (error) return { success: false, message: errorToMessage(error) };
  return { success: true, student: data };
}

export async function assignStudentToTeamAction(studentId: string, teamId: string, isAssigned = true) {
  await requireRole(["pengurus"]);
  if (!UUID.test(studentId) || !UUID.test(teamId)) return { success: false, message: "Santri atau tim tidak valid." };
  const { data, error } = await (await createClient()).rpc("assign_student_to_team", {
    p_student_id: studentId,
    p_team_id: teamId,
    p_is_assigned: isAssigned,
  });
  if (error) return { success: false, message: errorToMessage(error) };
  return { success: true, assignmentId: data };
}