"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import MutabaahForm from "./mutabaah-form";
import { getStudentMutabaahHistoryAction } from "./actions";
import { DataTable } from "@/components/ui/data-table";
import { ResponsiveDrawer } from "@/components/ui/responsive-drawer";
import type { ColumnDef } from "@tanstack/react-table";

type Student = { id: string; full_name: string; nis: string; dorm_room: string | null; halaqah_group: string | null };
type MutabaahHistory = { id: string; log_date: string; checklist: unknown };
type HalaqahHistory = { id: string; session_date: string; entry_type: string; surah_name: string; ayah_from: number; ayah_to: number; quality_grade: string };

export default function MutabaahWorkspace({
  students,
  today,
  operator,
  loggedStudentIds,
}: {
  students: Student[];
  today: string;
  operator: boolean;
  loggedStudentIds: string[];
}) {
  const router = useRouter();
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [halaqahFilter, setHalaqahFilter] = useState("");
  const [history, setHistory] = useState<{ mutabaahLogs: MutabaahHistory[]; halaqahLogs: HalaqahHistory[] } | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const rooms = useMemo(() => [...new Set(students.map((student) => student.dorm_room).filter((value): value is string => Boolean(value)))].sort(), [students]);
  const halaqahs = useMemo(() => [...new Set(students.map((student) => student.halaqah_group).filter((value): value is string => Boolean(value)))].sort(), [students]);
  const visibleStudents = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("id-ID");
    return students.filter((student) => {
      const matchesSearch = !normalized || student.full_name.toLocaleLowerCase("id-ID").includes(normalized) || student.nis.toLocaleLowerCase("id-ID").includes(normalized);
      return matchesSearch && (!roomFilter || student.dorm_room === roomFilter) && (!halaqahFilter || student.halaqah_group === halaqahFilter);
    });
  }, [students, search, roomFilter, halaqahFilter]);
  const student = visibleStudents.find((item) => item.id === studentId) ?? visibleStudents[0];
  const activeStudentId = student?.id;
  const studentColumns: ColumnDef<Student>[] = [
    { accessorKey: "full_name", header: "Santri" },
    { accessorKey: "nis", header: "NIS" },
    { accessorKey: "dorm_room", header: "Kamar", cell: ({ row }) => row.original.dorm_room ?? "—" },
    { accessorKey: "halaqah_group", header: "Halaqah", cell: ({ row }) => row.original.halaqah_group ?? "—" },
  ];

  useEffect(() => {
    if (!visibleStudents.some((item) => item.id === studentId) && visibleStudents[0]) setStudentId(visibleStudents[0].id);
  }, [visibleStudents, studentId]);

  useEffect(() => {
    if (!activeStudentId) {
      setHistory(null);
      return;
    }
    let active = true;
    setHistory(null);
    setHistoryLoading(true);
    setHistoryError("");
    getStudentMutabaahHistoryAction(activeStudentId)
      .then((result) => { if (active) setHistory(result); })
      .catch((error: unknown) => { if (active) setHistoryError(error instanceof Error ? error.message : "Riwayat gagal dimuat."); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [activeStudentId]);

  if (!students.length) return <section className="rounded-xl border border-border bg-card p-5 text-base text-muted-foreground">{operator ? "Belum ada santri dalam scope tim Anda. Pengurus dapat menyiapkan roster dan assignment tim." : "Belum ada santri yang terhubung ke akun ini."}</section>;
  if (!visibleStudents.length) return <section className="space-y-3 rounded-xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Tidak ada santri yang cocok dengan pencarian atau filter.</p><button type="button" onClick={() => { setSearch(""); setRoomFilter(""); setHalaqahFilter(""); }} className="rounded-lg border border-border px-3 py-2 text-sm">Hapus filter</button></section>;

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
        <div className="space-y-4">
          {operator && <section className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-1">
            <label className="text-sm">Cari nama atau NIS<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ketik nama atau NIS…" className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
            <label className="text-sm">Filter kamar<select value={roomFilter} onChange={(event) => setRoomFilter(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="">Semua kamar</option>{rooms.map((room) => <option key={room}>{room}</option>)}</select></label>
            <label className="text-sm sm:col-span-2 lg:col-span-1">Filter halaqah<select value={halaqahFilter} onChange={(event) => setHalaqahFilter(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="">Semua halaqah</option>{halaqahs.map((halaqah) => <option key={halaqah}>{halaqah}</option>)}</select></label>
          </section>}
          {operator && <DataTable columns={studentColumns} data={visibleStudents} searchPlaceholder="Cari roster santri..." emptyMessage="Roster santri kosong." />}
          <label className="block text-sm text-muted-foreground">Pilih santri<select value={student?.id ?? ""} onChange={(event) => setStudentId(event.target.value)} className="mt-1 block h-11 w-full rounded-lg border border-input bg-white px-3 text-base text-slate-900">{visibleStudents.map((item) => <option key={item.id} value={item.id}>{item.full_name} — {item.nis}{operator ? ` · ${loggedStudentIds.includes(item.id) ? "Sudah dicatat hari ini" : "Belum dicatat hari ini"}` : ""}</option>)}</select></label>
          {student && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <span className="min-w-0">{student.full_name} · NIS <span className="font-mono">{student.nis}</span> · {student.dorm_room ?? "Kamar belum diisi"} · {student.halaqah_group ?? "Halaqah belum diisi"}</span>
            <span className={`rounded-full px-3 py-1 text-xs ${loggedStudentIds.includes(student.id) ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground"}`}>{loggedStudentIds.includes(student.id) ? "Sudah dicatat hari ini" : "Belum dicatat hari ini"}</span>
          </div>}
        </div>
        {student && <div className="space-y-3">
          <button type="button" onClick={() => setIsFormOpen(true)} className="min-h-11 w-full rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">Catat mutaba&apos;ah atau setoran</button>
          <ResponsiveDrawer open={isFormOpen} onOpenChange={setIsFormOpen} title="Catatan santri" description={`${student.full_name} · NIS ${student.nis}`}>
            <MutabaahForm key={student.id} studentId={student.id} studentName={`${student.full_name} · NIS ${student.nis}`} today={today} operator={operator} onSaved={() => { setIsFormOpen(false); router.refresh(); }} />
          </ResponsiveDrawer>
        </div>}
      </div>
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Riwayat pencatatan</h2><p className="text-sm text-muted-foreground">30 log terakhir untuk santri yang dipilih.</p></div>{historyLoading && <span className="text-xs text-muted-foreground">Memuat…</span>}</div>
        {historyError && <p role="alert" className="mt-3 text-sm text-error">{historyError}</p>}
        {history && <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div><h3 className="font-medium">Mutaba’ah yaumiyah</h3><div className="mt-2 divide-y divide-border">{history.mutabaahLogs.map((log) => {
            const checklist = log.checklist && typeof log.checklist === "object" ? Object.values(log.checklist as Record<string, unknown>) : [];
            const completed = checklist.filter(Boolean).length;
            return <div key={log.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{log.log_date}</span><span>{completed}/{checklist.length} indikator</span></div>;
          })}{!history.mutabaahLogs.length && <p className="py-3 text-sm text-muted-foreground">Belum ada riwayat mutaba’ah.</p>}</div></div>
          <div><h3 className="font-medium">Setoran halaqah</h3><div className="mt-2 divide-y divide-border">{history.halaqahLogs.map((log) => <div key={log.id} className="py-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><span>{log.session_date} · {log.entry_type === "ziyadah" ? "Ziyadah" : "Muroja’ah"}</span><span>{log.quality_grade}</span></div><p className="text-muted-foreground">{log.surah_name} · ayat {log.ayah_from}–{log.ayah_to}</p></div>)}{!history.halaqahLogs.length && <p className="py-3 text-sm text-muted-foreground">Belum ada riwayat halaqah.</p>}</div></div>
        </div>}
      </section>
    </div>
  );
}
