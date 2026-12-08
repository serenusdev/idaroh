import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { getReadOnlyDb } from "@/lib/db/reader";
import CreateTermForm from "@/modules/report-cards/create-term-form";
import StudentMasterPanel from "@/modules/students/student-master-panel";

export const dynamic = "force-dynamic";

export default async function ReportCardIndexPage() {
  const user = await requireRole(["pengurus", "koordinator", "yayasan"]);
  const canManageStudents = hasAnyRole(user, ["pengurus"]);
  const canOpenWorkspace = hasAnyRole(user, ["pengurus", "koordinator"]);
  const isYayasan = hasAnyRole(user, ["yayasan"]);
  const supabase = await createClient();
  const [{ data: terms }, { data: students }, { data: archives }] = await Promise.all([
    supabase.from("academic_terms").select("id,code,name,start_date,end_date,is_locked").order("start_date", { ascending: false }),
    canManageStudents
      ? supabase.from("students").select("id,nis,full_name,gender,dorm_room,halaqah_group").eq("is_active", true).order("full_name")
      : Promise.resolve({ data: null, error: null }),
    canOpenWorkspace || isYayasan
      ? supabase.from("batch_jobs").select("id,term_id,status,total_items,processed_items,failed_items,archive_file_id,created_at,completed_at").eq("job_type", "REPORT_CARD_BATCH_PDF").eq("status", "completed").not("archive_file_id", "is", null).order("completed_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: null, error: null }),
  ]);
  const [teams, assignments] = canManageStudents
    ? await Promise.all([
      getReadOnlyDb().selectFrom("teams").select(["id", "name"]).where("status", "=", "active").orderBy("name").execute(),
      getReadOnlyDb().selectFrom("student_team_assignments").select(["student_id", "team_id"]).where("unassigned_at", "is", null).execute(),
    ])
    : [[], []];

  return (
    <div className="app-page mx-auto w-full max-w-6xl space-y-8 p-4 pb-20 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-on-surface">Rapor Digital</h1>
        <p className="mt-2 text-sm text-muted-foreground">Pilih semester untuk melihat roster dan mengelola rapor dalam scope yang diizinkan.</p>
      </header>
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Tahun ajaran & semester</h2><p className="text-sm text-muted-foreground">Tanggal periode ditafsirkan sebagai tanggal kalender WIB.</p></div>
          {canManageStudents && <CreateTermForm />}
        </div>
        {terms?.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{terms.map((term) => {
          const card = <div className="rounded-xl border border-border p-4">
            <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs text-muted-foreground">{term.code}</p><h3 className="mt-1 font-semibold">{term.name}</h3></div><span className="rounded-full bg-muted px-2 py-1 text-xs">{term.is_locked ? "Terkunci" : "Aktif"}</span></div>
            <p className="mt-3 text-sm text-muted-foreground">{term.start_date} – {term.end_date} WIB</p>
          </div>;
          return canOpenWorkspace ? <Link key={term.id} href={`/rapor/${term.id}`} className="rounded-xl transition-colors hover:border-primary/40 hover:bg-muted/30">{card}</Link> : <div key={term.id}>{card}</div>;
        })}</div> : <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Belum ada semester. Pengurus dapat menambahkan periode baru.</p>}
      </section>
      {canManageStudents && <StudentMasterPanel students={students ?? []} teams={teams} assignments={assignments} />}
      {(canOpenWorkspace || isYayasan) && <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div><h2 className="text-lg font-semibold">Arsip rapor terpublikasi</h2><p className="text-sm text-muted-foreground">Yayasan hanya dapat mengunduh arsip siap cetak dari rapor yang sudah dipublikasikan.</p></div>
        {archives?.length ? <div className="divide-y divide-border">{archives.map((archive) => {
          const term = terms?.find((item) => item.id === archive.term_id);
          return <div key={archive.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{term?.name ?? "Arsip semester"}</p><p className="text-xs text-muted-foreground">{archive.processed_items}/{archive.total_items} rapor · selesai {archive.completed_at ?? "—"}</p></div><a href={`/api/files/${archive.archive_file_id}`} className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted">Unduh ZIP</a></div>;
        })}</div> : <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Belum ada arsip rapor terpublikasi yang siap diunduh.</p>}
      </section>}
    </div>
  );
}
