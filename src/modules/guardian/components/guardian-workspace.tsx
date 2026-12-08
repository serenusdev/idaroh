"use client";

import { useState } from "react";
import { ArrowDownToLine, HeartPulse, BookOpenCheck, DoorOpen, WalletCards } from "lucide-react";
import { getGuardianDashboardAction, type GuardianDashboard } from "../queries";

type LearningEntry = { log_date?: string; session_date?: string; checklist?: Record<string, unknown>; entry_type?: string; surah_name?: string; ayah_from?: number; ayah_to?: number; quality_grade?: string };
type GatePass = { id: string; reason: string; destination: string; due_back_at: string; actual_back_at: string | null; status: string; created_at: string };
type HealthEntry = { care_status: string; severity: string; created_at: string };
type ReportCard = { id: string; term_name: string; published_at: string | null; pdf_file_id: string | null };
type Tuition = { id: string; billing_month: string; amount: number; status: string; receipt_file_id: string | null; rejection_reason: string | null };

const MONEY = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const PASS_STATUS: Record<string, string> = { pending: "Menunggu", approved: "Disetujui", out: "Sedang di luar", overdue: "Terlambat", returned: "Sudah kembali", rejected: "Ditolak", cancelled: "Dibatalkan" };
const CARE_STATUS: Record<string, string> = { recorded: "Dicatat", under_treatment: "Dalam perawatan", referred: "Dirujuk", recovered: "Pulih" };
const TUITION_STATUS: Record<string, string> = { pending: "Menunggu verifikasi", verified: "Terverifikasi", rejected: "Perlu perbaikan" };

function entries<T>(summary: Record<string, unknown> | null, key: string): T[] {
  const value = summary?.[key];
  return Array.isArray(value) ? value as T[] : [];
}

export function GuardianWorkspace({ initial }: { initial: GuardianDashboard }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const selected = data.selectedStudent;
  const mutabaah = entries<LearningEntry>(data.summary, "mutabaah");
  const halaqah = entries<LearningEntry>(data.summary, "halaqah");
  const passes = entries<GatePass>(data.summary, "gate_passes");
  const health = entries<HealthEntry>(data.summary, "health");
  const reports = entries<ReportCard>(data.summary, "report_cards");
  const tuition = data.tuition as Tuition[];

  async function chooseStudent(studentId: string) {
    setBusy(true); setMessage("");
    const result = await getGuardianDashboardAction(studentId);
    setBusy(false);
    if (!result.ok) { setMessage(result.message); return; }
    setData(result.data);
  }

  if (!selected) return <div className="mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white px-4 py-8 text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:px-6"><h1 className="text-2xl font-semibold">Portal Wali Santri</h1><p className="mt-4 border-y border-slate-200 py-5 text-sm text-slate-600">Belum ada santri yang terhubung ke akun wali ini.</p></div>;

  const latestHalaqah = halaqah[0];
  const latestMutabaah = mutabaah[0];
  const latestPass = passes[0];
  const latestHealth = health[0];

  return <div className="mx-auto min-h-full w-full max-w-7xl space-y-6 bg-slate-50 p-4 pb-20 text-slate-900 sm:p-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold">Portal Wali Santri</h1><p className="mt-1 text-sm text-muted-foreground">Informasi perkembangan dan kebutuhan anak di pondok.</p></div>
      <label className="text-sm font-medium">Pilih anak
        <select value={selected.id} disabled={busy} onChange={(event) => void chooseStudent(event.target.value)} className="ml-2 h-10 min-w-56 rounded-lg border border-slate-200 bg-white px-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600">
          {data.children.map((child) => <option key={child.id} value={child.id}>{child.full_name} · {child.nis}</option>)}
        </select>
      </label>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 text-sm"><span className="font-medium">{selected.full_name}</span><span className="font-mono text-muted-foreground">NIS {selected.nis}</span></div>
    {message && <p role="status" aria-live="polite" className="border-y border-border py-3 text-sm">{message}</p>}

    <section aria-label="Ringkasan anak" className="grid gap-4 md:grid-cols-2">
      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="flex items-center gap-2 text-base font-semibold"><BookOpenCheck size={18} aria-hidden="true" /> Hafalan &amp; Mutaba’ah</h2>
        <p className="mt-3 text-sm text-muted-foreground">Hafalan terakhir</p>
        {latestHalaqah ? <p className="mt-1 text-sm">{latestHalaqah.entry_type === "murojaah" ? "Muroja’ah" : "Ziyadah"} · {latestHalaqah.surah_name}, ayat {latestHalaqah.ayah_from}–{latestHalaqah.ayah_to}<span className="ml-2 text-muted-foreground">{DATE.format(new Date(`${latestHalaqah.session_date}T12:00:00+07:00`))}</span></p> : <p className="mt-1 text-sm text-muted-foreground">Belum ada setoran halaqah.</p>}
        <p className="mt-3 text-sm text-muted-foreground">Mutaba’ah terakhir</p>
        {latestMutabaah ? <p className="mt-1 text-sm">{DATE.format(new Date(`${latestMutabaah.log_date}T12:00:00+07:00`))} · {Object.values(latestMutabaah.checklist ?? {}).filter(Boolean).length} kegiatan tercatat</p> : <p className="mt-1 text-sm text-muted-foreground">Belum ada catatan mutaba’ah.</p>}
      </article>

      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="flex items-center gap-2 text-base font-semibold"><DoorOpen size={18} aria-hidden="true" /> E-Tasrih</h2>
        {latestPass ? <><p className="mt-3 text-sm font-medium">{PASS_STATUS[latestPass.status] ?? latestPass.status}</p><p className="mt-1 text-sm text-muted-foreground">{latestPass.destination} · {latestPass.reason}</p><p className="mt-1 text-xs text-muted-foreground">Batas kembali {DATE.format(new Date(latestPass.due_back_at))}</p></> : <p className="mt-3 text-sm text-muted-foreground">Tidak ada riwayat izin keluar.</p>}
        {passes.length > 1 && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{passes.slice(1, 4).map((pass) => <li key={pass.id}>{DATE.format(new Date(pass.created_at))} · {PASS_STATUS[pass.status] ?? pass.status} · {pass.destination}</li>)}</ul>}
      </article>

      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="flex items-center gap-2 text-base font-semibold"><HeartPulse size={18} aria-hidden="true" /> Kesehatan &amp; UKS</h2>
        {latestHealth ? <><p className="mt-3 text-sm font-medium">{CARE_STATUS[latestHealth.care_status] ?? latestHealth.care_status}</p><p className="mt-1 text-sm text-muted-foreground">Pembaruan {DATE.format(new Date(latestHealth.created_at))}</p><p className="mt-2 text-xs text-muted-foreground">Rincian klinis hanya tersedia bagi petugas yang berwenang.</p></> : <p className="mt-3 text-sm text-muted-foreground">Tidak ada pembaruan perawatan terbaru.</p>}
      </article>

      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="flex items-center gap-2 text-base font-semibold"><WalletCards size={18} aria-hidden="true" /> Uang saku &amp; syahriyah</h2>
        <p className="mt-3 text-sm text-muted-foreground">Saldo uang saku</p><p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-primary">{MONEY.format(data.balance)}</p>
        <div className="mt-4 divide-y divide-border">{tuition.slice(0, 4).map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{payment.billing_month.slice(0, 7)} · {MONEY.format(Number(payment.amount))}</span><span className={payment.status === "verified" ? "text-success" : payment.status === "rejected" ? "text-error" : "text-tertiary"}>{TUITION_STATUS[payment.status] ?? payment.status}</span>{payment.receipt_file_id && <a className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2" href={`/api/files/${payment.receipt_file_id}`}><ArrowDownToLine size={13} /> Kuitansi</a>}{payment.rejection_reason && <p className="w-full text-xs text-muted-foreground">{payment.rejection_reason}</p>}</div>)}</div>
        <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Portal ini hanya menampilkan data. Hubungi bagian keuangan untuk mengajukan atau memperbaiki pembayaran.</p>
      </article>
    </section>

    <section aria-labelledby="report-title" className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-baseline justify-between gap-3"><h2 id="report-title" className="text-lg font-semibold">Rapor digital semester</h2><span className="text-sm text-muted-foreground">{reports.length} rapor terbit</span></div>
      <div className="mt-2 divide-y divide-border">{reports.map((report) => <div key={report.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{report.term_name}</p><p className="mt-1 text-xs text-muted-foreground">Terbit {report.published_at ? DATE.format(new Date(report.published_at)) : "—"}</p></div>{report.pdf_file_id ? <a href={`/api/files/${report.pdf_file_id}`} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-primary hover:bg-secondary-container"><ArrowDownToLine size={15} /> Unduh Rapor PDF</a> : <span className="text-sm text-muted-foreground">PDF belum tersedia</span>}</div>)}
        {!reports.length && <p className="py-5 text-sm text-muted-foreground">Belum ada rapor yang dipublikasikan.</p>}</div>
    </section>
  </div>;
}
