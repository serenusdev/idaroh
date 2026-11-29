"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  confirmReportCardImportAction,
  getReportCardBatchStatusAction,
  queueReportCardBatchAction,
  syncReportCardActivityAction,
  updateAcademicTermRubricAction,
  type ConfirmedReportImportRow,
} from "./actions";
import type { ReportCardRubric } from "./report-card-grid";

type StudentOption = { id: string; nis: string; full_name: string };
type TeamOption = { id: string; name: string };
type BatchJob = { id: string; status: string; total_items: number; processed_items: number; failed_items: number; archive_file_id: string | null; error_summary: unknown };
type PreviewRow = {
  sourceRow: number;
  row: {
    nis?: string;
    fullName?: string;
    tahfidzData?: unknown;
    diniyahScores?: unknown;
    adabScores?: unknown;
    attendanceSummary?: unknown;
  };
  studentId: string | null;
  studentName: string | null;
  studentNis: string | null;
  confidence: number;
  selected: boolean;
};

function normalizedList(value: string) {
  return value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);
}

export default function ReportCardWorkspaceActions({
  termId,
  rubric,
  students,
  batchTeams,
  canManageRubric,
  canQueueBatch,
  requireTeamScope,
  defaultTeamId,
  termLocked,
}: {
  termId: string;
  rubric: ReportCardRubric;
  students: StudentOption[];
  batchTeams: TeamOption[];
  canManageRubric: boolean;
  canQueueBatch: boolean;
  requireTeamScope: boolean;
  defaultTeamId: string | null;
  termLocked: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [previewRows, setPreviewRows] = React.useState<PreviewRow[]>([]);
  const [batchTeamId, setBatchTeamId] = React.useState(defaultTeamId ?? "");
  const [batchJobId, setBatchJobId] = React.useState("");
  const [batchJob, setBatchJob] = React.useState<BatchJob | null>(null);
  const [batchIdempotencyKey, setBatchIdempotencyKey] = React.useState("");
  const [subjects, setSubjects] = React.useState(rubric.diniyah.subjects.join("\n"));
  const [aspects, setAspects] = React.useState(rubric.adab.aspects.join("\n"));

  React.useEffect(() => {
    setSubjects(rubric.diniyah.subjects.join("\n"));
    setAspects(rubric.adab.aspects.join("\n"));
  }, [rubric]);

  React.useEffect(() => { setBatchTeamId(defaultTeamId ?? ""); }, [defaultTeamId]);

  React.useEffect(() => {
    if (!batchJobId || !["queued", "running"].includes(batchJob?.status ?? "")) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const result = await getReportCardBatchStatusAction(batchJobId);
      if (!active) return;
      if (!result.success || !result.job) {
        setMessage(result.message ?? "Status job gagal dimuat.");
        return;
      }
      setBatchJob(result.job as BatchJob);
      if (["queued", "running"].includes(result.job.status)) timer = setTimeout(() => { void poll(); }, 2000);
      else setBatchIdempotencyKey("");
    };
    void poll();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [batchJobId, batchJob?.status]);

  async function syncActivity() {
    setBusy(true);
    setMessage("");
    const result = await syncReportCardActivityAction(termId);
    setBusy(false);
    setMessage(result.success ? `Rekap aplikasi diperbarui untuk ${result.rows} rapor.` : result.message ?? "Sinkronisasi gagal.");
    if (result.success) router.refresh();
  }

  async function uploadFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage("");
    setPreviewRows([]);
    const form = new FormData();
    form.set("file", file);
    form.set("term_id", termId);
    try {
      const response = await fetch("/api/report-cards/ingest", { method: "POST", body: form });
      const result = await response.json() as { error?: string; previewRows?: PreviewRow[]; parser?: string };
      if (!response.ok) throw new Error(result.error ?? "File gagal diproses.");
      setPreviewRows(result.previewRows ?? []);
      setMessage(result.parser === "manual-review-required" ? "File tersimpan privat di Drive; Smart Scan tidak tersedia. Periksa dan lengkapi pratinjau secara manual." : "Pratinjau siap. Tidak ada perubahan rapor yang disimpan sebelum konfirmasi.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "File gagal diproses.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  function updatePreview(index: number, patch: Partial<PreviewRow>) {
    setPreviewRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  async function confirmImport() {
    const rows: ConfirmedReportImportRow[] = previewRows
      .filter((row) => row.selected && row.studentId)
      .map((row) => ({
        studentId: row.studentId!,
        tahfidzData: row.row.tahfidzData,
        diniyahScores: row.row.diniyahScores,
        adabScores: row.row.adabScores,
        attendanceSummary: row.row.attendanceSummary,
      }));
    if (!rows.length) {
      setMessage("Pilih minimal satu baris dan santri yang cocok sebelum menyimpan.");
      return;
    }
    setBusy(true);
    const result = await confirmReportCardImportAction(termId, rows);
    setBusy(false);
    setMessage(result.success
      ? `${result.imported} rapor tersimpan sebagai draft.`
      : `${result.imported} tersimpan; ${result.errors.length} baris perlu diperiksa ulang.`);
    if (result.success) setPreviewRows([]);
    router.refresh();
  }

  async function saveRubric(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await updateAcademicTermRubricAction(termId, {
      ...rubric,
      diniyah: { ...rubric.diniyah, subjects: normalizedList(subjects) },
      adab: { ...rubric.adab, aspects: normalizedList(aspects) },
    });
    setBusy(false);
    setMessage(result.success ? "Rubrik semester tersimpan." : result.message ?? "Rubrik gagal disimpan.");
    if (result.success) router.refresh();
  }

  async function queueBatch() {
    if (requireTeamScope && !batchTeamId) {
      setMessage("Pilih tim yang Anda koordinasikan sebelum mengantrekan arsip.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const idempotencyKey = batchIdempotencyKey || crypto.randomUUID();
      setBatchIdempotencyKey(idempotencyKey);
      const result = await queueReportCardBatchAction(termId, batchTeamId || null, idempotencyKey);
      if (!result.success) {
        setMessage(result.message ?? "Batch rapor gagal dimasukkan ke antrean.");
        if (result.jobId) {
          setBatchJobId(result.jobId);
          setBatchJob(result.job ?? { id: result.jobId, status: result.status ?? "queued", total_items: 0, processed_items: 0, failed_items: 0, archive_file_id: null, error_summary: [] });
        }
        return;
      }
      if (!result.jobId) {
        setMessage("Job batch dibuat tanpa ID yang dapat dipantau.");
        return;
      }
      setBatchJobId(result.jobId);
      setBatchJob(result.job ?? { id: result.jobId, status: result.status ?? "queued", total_items: 0, processed_items: 0, failed_items: 0, archive_file_id: null, error_summary: [] });
      setBatchIdempotencyKey("");
      setMessage("Batch durable dimasukkan ke antrean.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Batch rapor gagal dimasukkan ke antrean.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Input & sinkronisasi</h2><p className="mt-1 text-sm text-muted-foreground">Auto-Sync hanya membaca presensi, tugas, dan laporan untuk santri berakun dalam scope Anda.</p></div>
        <button type="button" onClick={() => void syncActivity()} disabled={busy || termLocked} className="min-h-10 rounded-lg border border-border px-4 font-medium disabled:opacity-50">{busy ? "Memproses…" : "Tarik rekap aplikasi"}</button>
      </div>
      <label className="block text-sm font-medium">Impor CSV, XLSX, atau foto catatan
        <input type="file" accept=".csv,.xlsx,image/png,image/jpeg,image/webp,image/heic" onChange={(event) => void uploadFile(event)} disabled={busy || termLocked} className="mt-2 block w-full rounded-lg border border-border bg-background p-2 text-sm" />
      </label>
      {message && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>}
      {previewRows.length > 0 && <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Pratinjau {previewRows.length} baris</h3><button type="button" onClick={() => void confirmImport()} disabled={busy} className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50">Konfirmasi & simpan draft</button></div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-muted/50"><tr><th className="px-3 py-2">Simpan</th><th className="px-3 py-2">Baris</th><th className="px-3 py-2">NIS / nama sumber</th><th className="px-3 py-2">Pencocokan santri</th><th className="px-3 py-2">Keyakinan</th></tr></thead>
            <tbody className="divide-y divide-border">{previewRows.map((row, index) => <tr key={`${row.sourceRow}-${index}`}>
              <td className="px-3 py-2"><input type="checkbox" aria-label={`Simpan baris ${row.sourceRow}`} checked={row.selected} onChange={(event) => updatePreview(index, { selected: event.target.checked })} /></td>
              <td className="px-3 py-2 font-mono">{row.sourceRow}</td>
              <td className="px-3 py-2">{row.row.nis ?? "—"}<br /><span className="text-muted-foreground">{row.row.fullName ?? "Nama tidak terbaca"}</span></td>
              <td className="px-3 py-2"><select aria-label={`Pilih santri untuk baris ${row.sourceRow}`} value={row.studentId ?? ""} onChange={(event) => updatePreview(index, { studentId: event.target.value || null, studentName: students.find((student) => student.id === event.target.value)?.full_name ?? null, studentNis: students.find((student) => student.id === event.target.value)?.nis ?? null, selected: Boolean(event.target.value) })} className="h-9 w-full rounded-lg border border-input bg-background px-2"><option value="">Pilih santri…</option>{students.map((student) => <option key={student.id} value={student.id}>{student.nis} · {student.full_name}</option>)}</select>{row.studentName && <span className="text-xs text-muted-foreground">Dipilih: {row.studentNis} · {row.studentName}</span>}</td>
              <td className="px-3 py-2">{Math.round(row.confidence * 100)}%</td>
            </tr>)}</tbody>
          </table>
        </div>
      </div>}
      {canManageRubric && !termLocked && <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer font-semibold">Rubrik semester</summary>
        <form onSubmit={saveRubric} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-sm">Mata pelajaran diniyah (satu per baris)<textarea rows={5} value={subjects} onChange={(event) => setSubjects(event.target.value)} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
          <label className="text-sm">Aspek adab (satu per baris)<textarea rows={5} value={aspects} onChange={(event) => setAspects(event.target.value)} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
          <button type="submit" disabled={busy} className="rounded-lg border border-border px-4 py-2 font-medium md:col-span-2">Simpan rubrik</button>
        </form>
      </details>}
      {canQueueBatch && <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
        <div><h3 className="font-semibold">Generator PDF & ZIP massal</h3><p className="text-sm text-muted-foreground">Hanya rapor terpublikasi yang diproses; PDF dan ZIP disimpan privat melalui Google Drive.</p></div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-56 flex-1 text-sm">Scope tim<select value={batchTeamId} onChange={(event) => setBatchTeamId(event.target.value)} disabled={busy || termLocked} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3"><option value="">{requireTeamScope ? "Pilih tim Anda…" : "Semua tim"}</option>{batchTeams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
          <button type="button" onClick={() => void queueBatch()} disabled={busy || termLocked || (requireTeamScope && !batchTeamId)} className="rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Mengirim…" : batchIdempotencyKey ? "Coba kirim ulang job" : "Buat arsip PDF/ZIP"}</button>
        </div>
        {requireTeamScope && batchTeams.length === 0 && <p className="text-sm text-warning">Tidak ada assignment tim aktif untuk akun koordinator ini.</p>}
        {batchJob && <div className="space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-xs">Job {batchJob.id}</span><span className="text-xs font-medium">{batchJob.status === "queued" ? "Dalam antrean" : batchJob.status === "running" ? "Memproses" : batchJob.status === "completed" ? "Siap diunduh" : "Gagal"}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div role="progressbar" aria-label="Progres pembuatan arsip" aria-valuemin={0} aria-valuemax={batchJob.total_items || 1} aria-valuenow={batchJob.processed_items} className="h-full bg-primary transition-all" style={{ width: `${batchJob.total_items ? Math.min(100, Math.round(batchJob.processed_items / batchJob.total_items * 100)) : batchJob.status === "completed" ? 100 : 0}%` }} /></div>
          <p className="text-xs text-muted-foreground">{batchJob.processed_items}/{batchJob.total_items} rapor · gagal: {batchJob.failed_items}</p>
          {batchJob.status === "completed" && batchJob.archive_file_id && <a href={`/api/files/${batchJob.archive_file_id}`} className="inline-flex rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted">Unduh arsip ZIP</a>}
          {batchJob.status === "failed" && <p className="text-sm text-error">Job gagal. Periksa konfigurasi Inngest/Drive dan buat job baru.</p>}
        </div>}
      </div>}
    </section>
  );
}