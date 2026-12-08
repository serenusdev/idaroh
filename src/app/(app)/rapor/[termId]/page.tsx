import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { getReadOnlyDb } from "@/lib/db/reader";
import { getJakartaTime } from "@/lib/auth/guards";
import ReportCardGrid from "@/modules/report-cards/report-card-grid";
import type { ReportCardGridRow, ReportCardRubric } from "@/modules/report-cards/report-card-grid";
import ReportCardRoster from "@/modules/report-cards/report-card-roster";
import ReportCardWorkspaceActions from "@/modules/report-cards/report-card-workspace-actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export default async function ReportCardPage({ params }: { params: Promise<{ termId: string }> }) {
  const user = await requireRole(["pengurus", "koordinator"]);
  const canManageRubric = hasAnyRole(user, ["pengurus"]);
  const requireTeamScope = hasAnyRole(user, ["koordinator"]) && !canManageRubric;
  const { termId } = await params;
  if (!UUID.test(termId)) notFound();
  const supabase = await createClient();
  const [{ data: term }, { data }, { data: students }] = await Promise.all([
    supabase.from("academic_terms").select("id,code,name,start_date,end_date,is_locked,rubric_schema").eq("id", termId).maybeSingle(),
    supabase.from("report_cards").select("id,student_id,status,tahfidz_data,diniyah_scores,adab_scores,attendance_summary,verification_hash,updated_by,verified_by,students(nis,full_name)").eq("term_id", termId).order("updated_at"),
    supabase.from("students").select("id,nis,full_name,dorm_room,halaqah_group").eq("is_active", true).order("full_name"),
  ]);
  if (!term) notFound();
  const batchTeams = canManageRubric
    ? await getReadOnlyDb().selectFrom("teams").select(["id", "name"]).where("status", "=", "active").orderBy("name").execute()
    : requireTeamScope
      ? await getReadOnlyDb().selectFrom("team_members")
        .innerJoin("teams", "teams.id", "team_members.team_id")
        .select(["teams.id", "teams.name"])
        .where("team_members.user_id", "=", user.id)
        .where("team_members.team_role", "=", "coordinator")
        .where("team_members.valid_from", "<=", getJakartaTime().dateStr)
        .where("team_members.valid_to", "is", null)
        .where("teams.status", "=", "active")
        .orderBy("teams.name")
        .execute()
      : [];
  const studentIds = (data ?? []).map((row) => row.student_id);
  const { data: halaqahLogs } = studentIds.length ? await supabase.from("halaqah_logs").select("id,student_id,session_date,entry_type,surah_name,ayah_from,ayah_to,quality_grade,tajwid_errors,notes").in("student_id", studentIds).order("session_date", { ascending: false }) : { data: [] };
  const initialRows = (data ?? []).map((row) => {
    const logs = (halaqahLogs ?? []).filter((log) => log.student_id === row.student_id);
    return {
      ...row,
      updated_by: row.updated_by,
      students: Array.isArray(row.students) ? row.students[0] ?? null : row.students,
      tahfidz_data: { ...record(row.tahfidz_data), halaqah_logs: logs, halaqah_summary: { total_entries: logs.length } },
      diniyah_scores: Array.isArray(row.diniyah_scores) ? row.diniyah_scores : [],
      adab_scores: record(row.adab_scores),
      attendance_summary: record(row.attendance_summary),
    } as unknown as ReportCardGridRow;
  });
  const rubricRecord = record(term.rubric_schema);
  const diniyahRecord = record(rubricRecord.diniyah);
  const adabRecord = record(rubricRecord.adab);
  const rubric: ReportCardRubric = {
    tahfidz: record(rubricRecord.tahfidz),
    diniyah: { subjects: Array.isArray(diniyahRecord.subjects) ? diniyahRecord.subjects.filter((item): item is string => typeof item === "string") : [] },
    adab: { aspects: Array.isArray(adabRecord.aspects) ? adabRecord.aspects.filter((item): item is string => typeof item === "string") : ["Kemandirian", "Kebersihan", "Interaksi Sosial", "Kedisiplinan Ibadah"] },
  };
  const rosterStudents = (students ?? []).map(({ id, nis, full_name, dorm_room, halaqah_group }) => ({ id, nis, full_name, dorm_room, halaqah_group }));

  return (
    <div className="app-page mx-auto w-full max-w-[1600px] space-y-6 p-4 pb-20 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><Link href="/rapor" className="text-sm text-primary hover:underline">← Semua semester</Link><h1 className="mt-2 text-2xl font-semibold tracking-tight text-on-surface">{term.name}</h1><p className="mt-1 text-sm text-muted-foreground">{term.code} · {term.start_date} – {term.end_date} WIB</p></div>
        <span className="rounded-full bg-muted px-3 py-1.5 text-sm">{term.is_locked ? "Semester terkunci" : "Semester aktif"}</span>
      </header>
      <ReportCardWorkspaceActions termId={termId} rubric={rubric} students={rosterStudents.map(({ id, nis, full_name }) => ({ id, nis, full_name }))} batchTeams={batchTeams} canManageRubric={canManageRubric} canQueueBatch={!term.is_locked} requireTeamScope={requireTeamScope} defaultTeamId={batchTeams.length === 1 ? batchTeams[0].id : null} termLocked={term.is_locked} />
      <ReportCardRoster termId={termId} students={rosterStudents} cards={(data ?? []).map((row) => ({ student_id: row.student_id, status: row.status }))} termLocked={term.is_locked} />
      <section className="space-y-3">
        <div><h2 className="text-lg font-semibold">Workspace nilai empat blok</h2><p className="text-sm text-muted-foreground">Edit draft untuk Tahfidz, Diniyah/Kitab, Adab, dan rekap kedisiplinan. Verifikasi dan publikasi dicatat terpisah.</p></div>
      <section className="app-surface grid gap-4 p-4 sm:grid-cols-3" aria-label="Alur status rapor">
        {[{ label: "Draft", detail: "Nilai disusun dan dapat diperbaiki." }, { label: "Verifikasi", detail: "Pemeriksa lain memastikan isi rapor." }, { label: "Publish", detail: "Rapor tersedia untuk wali dan verifikasi publik." }].map((step, index) => <div key={step.label} className="flex gap-3"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${index === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{index + 1}</span><div><p className="font-semibold">{step.label}</p><p className="text-xs text-muted-foreground">{step.detail}</p></div></div>)}
      </section>
      <ReportCardGrid termId={termId} initialRows={initialRows} rubric={rubric} canVerify={true} canPublish={canManageRubric} canEdit={!term.is_locked} actorId={user.id} />
      </section>
    </div>
  );
}
