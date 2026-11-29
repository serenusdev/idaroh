"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { assignStudentToTeamAction, createStudentMasterAction, updateStudentMasterAction } from "./actions";

type Student = { id: string; nis: string; full_name: string; gender: "L" | "P" | null; dorm_room: string | null; halaqah_group: string | null };
type Team = { id: string; name: string };
type Assignment = { student_id: string; team_id: string };

export default function StudentMasterPanel({
  students,
  teams,
  assignments,
}: {
  students: Student[];
  teams: Team[];
  assignments: Assignment[];
}) {
  const router = useRouter();
  const [form, setForm] = React.useState({ fullName: "", gender: "" as "" | "L" | "P", dormRoom: "", halaqahGroup: "", teamId: "" });
  const [teamChoice, setTeamChoice] = React.useState<Record<string, string>>({});
  const [editingStudent, setEditingStudent] = React.useState<Student | null>(null);
  const [editForm, setEditForm] = React.useState({ fullName: "", gender: "" as "" | "L" | "P", dormRoom: "", halaqahGroup: "" });
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");

  async function createStudent(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const result = await createStudentMasterAction({
      fullName: form.fullName,
      gender: form.gender || null,
      dormRoom: form.dormRoom || null,
      halaqahGroup: form.halaqahGroup || null,
      teamId: form.teamId || null,
    });
    setBusy(false);
    setMessage(result.success ? `Santri berhasil dibuat dengan NIS ${result.student?.nis ?? "baru"}.` : result.message ?? "Santri gagal dibuat.");
    if (result.success) {
      setForm({ fullName: "", gender: "", dormRoom: "", halaqahGroup: "", teamId: "" });
      router.refresh();
    }
  }

  async function assign(studentId: string) {
    const teamId = teamChoice[studentId];
    if (!teamId) return;
    setBusy(true);
    const result = await assignStudentToTeamAction(studentId, teamId);
    setBusy(false);
    setMessage(result.success ? "Santri berhasil ditetapkan ke tim." : result.message ?? "Penetapan tim gagal.");
    if (result.success) router.refresh();
  }

  function beginEdit(student: Student) {
    setEditingStudent(student);
    setEditForm({ fullName: student.full_name, gender: student.gender ?? "", dormRoom: student.dorm_room ?? "", halaqahGroup: student.halaqah_group ?? "" });
  }

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editingStudent) return;
    setBusy(true);
    const result = await updateStudentMasterAction(editingStudent.id, {
      fullName: editForm.fullName,
      gender: editForm.gender || null,
      dormRoom: editForm.dormRoom || null,
      halaqahGroup: editForm.halaqahGroup || null,
      isActive: true,
    });
    setBusy(false);
    setMessage(result.success ? `Data ${editingStudent.nis} diperbarui.` : result.message ?? "Data santri gagal diperbarui.");
    if (result.success) {
      setEditingStudent(null);
      router.refresh();
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">Master Santri & NIS</h2>
        <p className="mt-1 text-sm text-muted-foreground">NIS diterbitkan oleh database; profil akun boleh kosong untuk santri non-gawai.</p>
      </div>
      <form onSubmit={createStudent} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">Nama lengkap<input required maxLength={120} value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Jenis kelamin<select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value as "" | "L" | "P" })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3"><option value="">Belum diisi</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></label>
        <label className="text-sm">Kamar<input maxLength={80} value={form.dormRoom} onChange={(event) => setForm({ ...form, dormRoom: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Kelompok halaqah<input maxLength={100} value={form.halaqahGroup} onChange={(event) => setForm({ ...form, halaqahGroup: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Tim koordinator<select value={form.teamId} onChange={(event) => setForm({ ...form, teamId: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3"><option value="">Belum ditetapkan</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        <button type="submit" disabled={busy} className="self-end rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Menyimpan…" : "Tambah Santri"}</button>
      </form>
      {editingStudent && <form onSubmit={saveEdit} className="grid gap-3 rounded-xl border border-primary/30 bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <p className="font-medium sm:col-span-2 lg:col-span-4">Ubah data · NIS {editingStudent.nis} (NIS tidak dapat diubah)</p>
        <label className="text-sm">Nama<input required maxLength={120} value={editForm.fullName} onChange={(event) => setEditForm({ ...editForm, fullName: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Jenis kelamin<select value={editForm.gender} onChange={(event) => setEditForm({ ...editForm, gender: event.target.value as "" | "L" | "P" })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3"><option value="">Belum diisi</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></label>
        <label className="text-sm">Kamar<input maxLength={80} value={editForm.dormRoom} onChange={(event) => setEditForm({ ...editForm, dormRoom: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Kelompok halaqah<input maxLength={100} value={editForm.halaqahGroup} onChange={(event) => setEditForm({ ...editForm, halaqahGroup: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-4"><button type="submit" disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">Simpan perubahan</button><button type="button" onClick={() => setEditingStudent(null)} className="rounded-lg border border-border px-4 py-2">Batal</button></div>
      </form>}
      {message && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-muted/50"><tr><th className="px-3 py-2">NIS</th><th className="px-3 py-2">Nama</th><th className="px-3 py-2">Kamar / Halaqah</th><th className="px-3 py-2">Tim scope</th></tr></thead>
          <tbody className="divide-y divide-border">
            {students.map((student) => {
              const assignedTeams = assignments.filter((item) => item.student_id === student.id).map((item) => teams.find((team) => team.id === item.team_id)?.name).filter(Boolean);
              return <tr key={student.id}>
                <td className="px-3 py-2 font-mono">{student.nis}</td>
                <td className="px-3 py-2"><div className="flex items-center gap-2">{student.full_name}<button type="button" onClick={() => beginEdit(student)} className="rounded border border-border px-2 py-1 text-xs">Ubah</button></div></td>
                <td className="px-3 py-2">{student.dorm_room ?? "—"} / {student.halaqah_group ?? "—"}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span>{assignedTeams.join(", ") || "Belum ditetapkan"}</span>
                    <select aria-label={`Pilih tim untuk ${student.full_name}`} value={teamChoice[student.id] ?? ""} onChange={(event) => setTeamChoice({ ...teamChoice, [student.id]: event.target.value })} className="h-9 rounded-lg border border-input bg-background px-2">
                      <option value="">Tambah tim</option>{teams.filter((team) => !assignments.some((item) => item.student_id === student.id && item.team_id === team.id)).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                    </select>
                    <button type="button" disabled={busy || !teamChoice[student.id]} onClick={() => void assign(student.id)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50">Tetapkan</button>
                  </div>
                </td>
              </tr>;
            })}
            {students.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">Belum ada santri aktif.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}