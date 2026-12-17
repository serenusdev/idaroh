import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import MutabaahWorkspace from "@/modules/mutabaah/mutabaah-workspace";
import { todayWibDate } from "@/modules/mutabaah/actions";
import { hasAnyRole } from "@/lib/auth/role-utils";

export const dynamic = "force-dynamic";

export default async function MutabaahPage() {
  const user = await requireRole(["santri", "koordinator", "pengurus"]);
  const canRecordCollectively = hasAnyRole(user, ["pengurus", "koordinator"]);
  const supabase = await createClient();
  const today = await todayWibDate();
  const query = canRecordCollectively
    ? supabase.from("students").select("id,full_name,nis,dorm_room,halaqah_group").eq("is_active", true).order("full_name")
    : supabase.from("students").select("id,full_name,nis,dorm_room,halaqah_group").eq("profile_id", user.id).eq("is_active", true).limit(1);
  const [{ data: students, error: studentsError }, { data: dailyLogs, error: dailyLogsError }] = await Promise.all([
    query,
    supabase.from("mutabaah_logs").select("student_id").eq("log_date", today),
  ]);
  if (studentsError) throw studentsError;
  if (dailyLogsError) throw dailyLogsError;
  const loggedStudentIds = [...new Set((dailyLogs ?? []).map((log) => log.student_id))];
  return <div className="app-page w-full max-w-5xl mx-auto space-y-6 bg-slate-50 pb-20 text-slate-900"><header><h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">Mutaba&apos;ah &amp; halaqah</h1><p className="mt-2 text-base text-slate-600">Catatan harian terikat NIS untuk santri berakun maupun santri reguler non-gawai.</p></header><MutabaahWorkspace students={students ?? []} today={today} operator={canRecordCollectively} loggedStudentIds={loggedStudentIds} /></div>;
}
