import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import ViolationsWorkspace, { type ViolationListItem } from "@/modules/violations/violations-workspace";

export const dynamic = "force-dynamic";

export default async function ViolationsPage() {
  await requireRole(["pengurus", "koordinator"]);
  const supabase = await createClient();
  const [{ data: students, error: studentsError }, { data: violations, error: violationsError }] = await Promise.all([
    supabase.from("students").select("id,nis,full_name,dorm_room,halaqah_group").eq("is_active", true).order("full_name"),
    supabase.from("student_violations").select("id,student_id,violation_type,severity,severity_points,description,occurred_at,status,follow_up,reported_by,evidence_file_id,students(full_name,nis)").order("occurred_at", { ascending: false }).limit(200),
  ]);
  if (studentsError) throw studentsError;
  if (violationsError) throw violationsError;
  const normalizedViolations = (violations ?? []).map((violation) => ({
    ...violation,
    students: Array.isArray(violation.students) ? violation.students[0] ?? null : violation.students,
  })) as unknown as ViolationListItem[];
  return <div className="app-page mx-auto w-full max-w-5xl space-y-6 p-4 pb-20 sm:p-6"><header><h1 className="text-2xl font-semibold tracking-tight">Pelanggaran & Pembinaan</h1><p className="mt-2 text-sm text-muted-foreground">Catatan privat, bukti tersimpan melalui Drive, dan tindak lanjut diaudit.</p></header><ViolationsWorkspace students={students ?? []} violations={normalizedViolations} /></div>;
}
