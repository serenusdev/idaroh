"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type RosterStudent = { id: string; nis: string; full_name: string; dorm_room: string | null; halaqah_group: string | null };
type ExistingCard = { student_id: string; status: string };

export default function ReportCardRoster({ termId, students, cards, termLocked }: { termId: string; students: RosterStudent[]; cards: ExistingCard[]; termLocked: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState(cards);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { setRows(cards); }, [cards]);
  async function generate(student: RosterStudent) {
    setBusy(student.id);
    setMessage("");
    try {
      const response = await fetch("/api/report-cards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ termId, studentId: student.id, tahfidzData: {}, diniyahScores: [], adabScores: {}, attendanceSummary: { source: "manual" }, status: "draft" }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Rapor gagal disiapkan.");
      setRows((current) => current.some((card) => card.student_id === student.id) ? current : [...current, { student_id: student.id, status: "draft" }]);
      setMessage(`Draft rapor ${student.nis} siap dikoreksi.`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Rapor gagal disiapkan.");
    } finally {
      setBusy(null);
    }
  }
  const query = search.trim().toLocaleLowerCase("id-ID");
  const visibleStudents = query ? students.filter((student) => [student.full_name, student.nis, student.dorm_room, student.halaqah_group].some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(query))) : students;
  return <section className="mb-6 rounded-xl border border-border bg-card p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h2 className="font-semibold">Roster santri</h2><p className="mt-1 text-sm text-muted-foreground">Santri aktif dalam scope semester ini; NIS tidak dapat diubah setelah diterbitkan.</p><p className="mt-1 text-xs text-muted-foreground">{visibleStudents.length} dari {students.length} santri</p></div>
      <label className="w-full text-xs text-muted-foreground sm:max-w-xs">Cari santri<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nama, NIS, kamar, halaqah" className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" /></label>
    </div>
    {message && <p role="status" aria-live="polite" className="mt-2 text-sm text-muted-foreground">{message}</p>}
    <div className="mt-3 grid md:grid-cols-2 md:gap-x-6">{visibleStudents.map((student) => { const card = rows.find((item) => item.student_id === student.id); return <div key={student.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3"><div><p className="font-medium">{student.full_name} <span className="text-sm text-muted-foreground">— {student.nis}</span></p><p className="text-xs text-muted-foreground">{student.dorm_room ?? "Kamar belum diisi"} · {student.halaqah_group ?? "Kelompok belum diisi"}</p></div><div className="flex items-center gap-3 text-sm"><span>{card ? (card.status === "published" ? "Terbit" : card.status === "draft" ? "Draf" : card.status === "verified" ? "Terverifikasi" : card.status) : "Belum dibuat"}</span>{!card && <button type="button" disabled={busy === student.id || termLocked} onClick={() => void generate(student)} className="rounded bg-primary px-3 py-1 text-primary-foreground disabled:opacity-50">{busy === student.id ? "Membuat…" : "Buat draft"}</button>}</div></div>; })}</div>
    {students.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Tidak ada santri dalam scope tim ini.</p>}
    {students.length > 0 && visibleStudents.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Tidak ada santri yang cocok dengan pencarian.</p>}
  </section>;
}
