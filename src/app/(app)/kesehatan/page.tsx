import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import HealthWorkspace, { type HealthLogListItem } from "@/modules/health/health-workspace";

export const dynamic = "force-dynamic";

export default async function HealthPage() {
  await requireRole(["pengurus", "koordinator"]);
  const supabase = await createClient();
  const [{ data: students, error: studentsError }, { data: logs, error: logsError }] = await Promise.all([
    supabase.from("students").select("id,nis,full_name,dorm_room,halaqah_group").eq("is_active", true).order("full_name"),
    supabase.from("student_health_logs").select("id,student_id,symptoms,temperature_c,severity,care_status,ai_triage,evidence_file_id,created_at,students(full_name,nis)").order("created_at", { ascending: false }).limit(200),
  ]);
  if (studentsError) throw studentsError;
  if (logsError) throw logsError;
  const normalizedLogs = (logs ?? []).map((log) => ({
    ...log,
    students: Array.isArray(log.students) ? log.students[0] ?? null : log.students,
  })) as unknown as HealthLogListItem[];
  return <div className="app-page mx-auto w-full max-w-5xl space-y-6 p-4 pb-20 sm:p-6"><header><h1 className="text-2xl font-semibold tracking-tight">Kesehatan Santri</h1><p className="mt-2 text-sm text-muted-foreground">Catat manual kapan saja; saran Gemini bersifat opsional dan bukan diagnosis.</p></header><HealthWorkspace students={students ?? []} logs={normalizedLogs} /></div>;
}
