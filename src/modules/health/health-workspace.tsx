"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { StudentCombobox, type StudentOption } from "@/modules/gate-pass/student-combobox";
import type { HealthTriage } from "@/lib/ai/gemini";
import { createStudentHealthLogAction, requestHealthTriageAction, updateStudentHealthStatusAction } from "./actions";
import { canAdvanceHealthCare } from "@/modules/operations/state-machines";

export type HealthLogListItem = {
  id: string;
  student_id: string;
  symptoms: string;
  temperature_c: number | null;
  severity: "routine" | "urgent" | "emergency";
  care_status: "recorded" | "under_treatment" | "referred" | "recovered";
  ai_triage: HealthTriage | Record<string, never>;
  evidence_file_id: string | null;
  created_at: string;
  students: { full_name: string; nis: string } | null;
};

const CARE_STATUS: Record<HealthLogListItem["care_status"], string> = {
  recorded: "Dicatat", under_treatment: "Dalam perawatan", referred: "Dirujuk", recovered: "Pulih",
};

export default function HealthWorkspace({ students, logs }: { students: StudentOption[]; logs: HealthLogListItem[] }) {
  const router = useRouter();
  const [careFilter, setCareFilter] = React.useState<HealthLogListItem["care_status"] | "all">("all");
  const [studentId, setStudentId] = React.useState("");
  const [symptoms, setSymptoms] = React.useState("");
  const [temperature, setTemperature] = React.useState("");
  const [absenceDays, setAbsenceDays] = React.useState("1");
  const [severity, setSeverity] = React.useState<HealthLogListItem["severity"]>("routine");
  const [evidence, setEvidence] = React.useState<File | null>(null);
  const [triage, setTriage] = React.useState<HealthTriage | null>(null);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [isFormOpen, setIsFormOpen] = React.useState(false);

  async function requestTriage() {
    setBusy(true);
    const result = await requestHealthTriageAction(studentId, symptoms, temperature === "" ? null : Number(temperature));
    setBusy(false);
    if (!result.success) {
      setTriage(null);
      setMessage(result.message ?? "Saran AI tidak tersedia. Catatan manual tetap dapat disimpan.");
      return;
    }
    setTriage(result.suggestion);
    setSeverity(result.suggestion.urgency);
    setMessage("Saran awal AI berhasil disiapkan. Periksa dan gunakan pertimbangan tenaga kesehatan.");
  }

  async function saveHealthLog(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const result = await createStudentHealthLogAction({
      studentId,
      symptoms,
      temperatureC: temperature === "" ? null : Number(temperature),
      absenceDays: Number(absenceDays),
      severity,
      triage,
      evidence,
    });
    setBusy(false);
    setMessage(result.success ? "Catatan kesehatan tersimpan; izin sakit disinkronkan bila santri memiliki akun." : result.message ?? "Catatan gagal disimpan.");
    if (result.success) {
      setSymptoms("");
      setTemperature("");
      setAbsenceDays("1");
      setSeverity("routine");
      setEvidence(null);
      setTriage(null);
      setIsFormOpen(false);
      router.refresh();
    }
  }

  async function updateStatus(log: HealthLogListItem, careStatus: HealthLogListItem["care_status"]) {
    const result = await updateStudentHealthStatusAction(log.id, careStatus);
    setMessage(result.success ? "Status perawatan diperbarui." : result.message ?? "Status gagal diperbarui.");
    if (result.success) router.refresh();
  }

  const selectedTriage = triage;
  const visibleLogs = careFilter === "all" ? logs : logs.filter((log) => log.care_status === careFilter);
  const careFilters: Array<{ value: typeof careFilter; label: string }> = [
    { value: "all", label: "Semua" },
    { value: "recorded", label: "Dicatat" },
    { value: "under_treatment", label: "Dalam perawatan" },
    { value: "referred", label: "Dirujuk" },
    { value: "recovered", label: "Pulih" },
  ];
  return (
    <div className="relative flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,0.8fr)] lg:items-start">
      <div className="order-1 flex flex-wrap items-center justify-between gap-3 lg:col-span-2"><div><p className="text-sm font-semibold">Antrean UKS</p><p className="text-xs text-muted-foreground">Status perawatan dan saran triase ditampilkan di samping catatan.</p></div><button type="button" onClick={() => setIsFormOpen(true)} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"><span aria-hidden="true" className="material-symbols-outlined mr-1 align-middle text-[18px]">add</span>Catat kunjungan</button></div>
      {isFormOpen && <div className="fixed inset-0 z-40 bg-slate-950/20" aria-hidden="true" onClick={() => setIsFormOpen(false)} />}
      <form onSubmit={saveHealthLog} className={`${isFormOpen ? "fixed inset-y-0 right-0 z-50 block w-full max-w-xl overflow-y-auto shadow-2xl" : "hidden"} order-2 grid gap-4 border-l border-border bg-card p-5 md:grid-cols-2 lg:col-start-2 lg:row-start-1 lg:order-none`} aria-label="Form catatan kesehatan">
        <div className="flex items-start justify-between gap-3 md:col-span-2"><div><h2 className="text-lg font-semibold">Catat kondisi kesehatan</h2><p className="mt-1 text-sm text-muted-foreground">Pencatatan manual tetap tersedia saat AI atau jaringan tidak tersedia.</p></div><button type="button" onClick={() => setIsFormOpen(false)} aria-label="Tutup form kesehatan" className="h-10 w-10 rounded-lg border border-border hover:bg-muted"><span aria-hidden="true" className="material-symbols-outlined">close</span></button></div>
        <div className="md:col-span-2"><StudentCombobox students={students} value={studentId} onChange={(value) => { setStudentId(value); setTriage(null); }} /></div>
        <label className="text-sm md:col-span-2">Keluhan / gejala<textarea required minLength={5} maxLength={3000} rows={4} value={symptoms} onChange={(event) => { setSymptoms(event.target.value); setTriage(null); }} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
        <label className="text-sm">Suhu °C (opsional)<input type="number" min="30" max="45" step="0.1" value={temperature} onChange={(event) => { setTemperature(event.target.value); setTriage(null); }} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Perkiraan hari izin sakit<input type="number" min="0" max="30" value={absenceDays} onChange={(event) => setAbsenceDays(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" /><span className="text-xs text-muted-foreground">Dihitung mulai hari ini menurut WIB.</span></label>
        <label className="text-sm">Tingkat urgensi<select value={severity} onChange={(event) => setSeverity(event.target.value as HealthLogListItem["severity"])} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="routine">Rutin</option><option value="urgent">Perlu segera diperiksa</option><option value="emergency">Darurat</option></select></label>
        <label className="text-sm">Bukti foto/PDF (opsional)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} className="mt-1 block w-full rounded-lg border border-border bg-background p-2" /></label>
        <div className="flex flex-wrap gap-2 md:col-span-2"><button type="button" disabled={busy || !studentId || symptoms.trim().length < 5} onClick={() => void requestTriage()} className="min-h-11 rounded-lg border border-border px-4 font-medium disabled:opacity-50">{busy ? "Memproses…" : "Minta saran awal Gemini (opsional)"}</button><button type="submit" disabled={busy || !studentId} className="min-h-11 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">Simpan catatan manual</button></div>
        {message && <p role="status" aria-live="polite" className="text-sm text-muted-foreground md:col-span-2">{message}</p>}
      </form>

      {selectedTriage && <section className={`order-3 space-y-3 rounded-xl border p-4 lg:col-start-2 lg:row-start-2 lg:order-none ${selectedTriage.red_flags.length || selectedTriage.urgency === "emergency" ? "border-error/50 bg-error/5" : "border-border bg-card"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Saran awal (bukan diagnosis)</h2><span className="rounded-full bg-muted px-3 py-1 text-xs">Urgensi: {selectedTriage.urgency}</span></div>
        <p className="text-sm">{selectedTriage.summary}</p>
        {!!selectedTriage.red_flags.length && <div className="rounded-lg border border-error/40 bg-error/5 p-3"><p className="font-semibold text-error">Tanda bahaya. Segera rujuk ke tenaga kesehatan.</p><ul className="mt-1 list-disc pl-5 text-sm">{selectedTriage.red_flags.map((flag, index) => <li key={`${flag}-${index}`}>{flag}</li>)}</ul></div>}
        <div className="grid gap-3 md:grid-cols-2"><div><h3 className="text-sm font-medium">Pertolongan awal</h3><ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">{selectedTriage.first_aid.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul></div><div><h3 className="text-sm font-medium">Panduan OTC</h3><ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">{selectedTriage.otc_guidance.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul></div></div>
        <p className="text-xs text-muted-foreground">{selectedTriage.disclaimer}</p>
      </section>}

      <section className={`order-1 space-y-3 rounded-2xl border border-border bg-card p-5 lg:col-start-1 lg:row-start-1 lg:order-none ${selectedTriage ? "lg:row-span-2" : ""}`}><div><h2 className="text-lg font-semibold">Riwayat kesehatan</h2><p className="text-sm text-muted-foreground">Catatan klinis dan bukti hanya ditampilkan dalam scope operasional yang diizinkan.</p></div>
        <div role="tablist" aria-label="Filter status perawatan" className="flex gap-2 overflow-x-auto pb-1">
          {careFilters.map((filter) => {
            const count = filter.value === "all" ? logs.length : logs.filter((log) => log.care_status === filter.value).length;
            return <button key={filter.value} type="button" role="tab" aria-selected={careFilter === filter.value} onClick={() => setCareFilter(filter.value)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${careFilter === filter.value ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}>{filter.label} <span className="ml-1 tabular-nums opacity-75">{count}</span></button>;
          })}
        </div>
        {logs.length === 0 ? <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Belum ada catatan kesehatan dalam scope tim ini.</p> : visibleLogs.length ? visibleLogs.map((log) => <article key={log.id} className="space-y-2 rounded-xl border border-border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{log.students?.full_name ?? "Santri"} · {log.students?.nis ?? "-"}</p><p className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB · {log.temperature_c ? `${log.temperature_c}°C · ` : ""}{log.severity}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{CARE_STATUS[log.care_status]}</span></div><p className="text-sm">{log.symptoms}</p>{log.evidence_file_id && <a href={`/api/files/${log.evidence_file_id}`} className="inline-flex rounded-lg border border-border px-3 py-2 text-sm">Buka bukti privat</a>}<label className="flex max-w-sm items-center gap-2 text-sm">Status<select value={log.care_status} onChange={(event) => { const next = event.target.value as HealthLogListItem["care_status"]; if (canAdvanceHealthCare(log.care_status, next)) void updateStatus(log, next); }} className="h-9 flex-1 rounded-lg border border-input bg-background px-2"><option value="recorded">Dicatat</option><option value="under_treatment">Dalam perawatan</option><option value="referred">Dirujuk</option><option value="recovered">Pulih</option></select></label></article>) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Tidak ada catatan pada status perawatan ini.</p>}
      </section>
    </div>
  );
}
