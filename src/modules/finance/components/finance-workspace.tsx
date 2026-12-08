"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleCheck, FileCheck2, WalletCards } from "lucide-react";
import { StudentCombobox, type StudentOption } from "@/modules/gate-pass/student-combobox";
import { recordPocketTransactionAction, verifyTuitionPaymentAction } from "../actions";
import { getFinanceDashboardAction, getFinanceStudentLedgerAction } from "../queries";
import type { FinanceAggregate } from "../queries";

type Payment = {
  id: string;
  student_id: string;
  billing_month: string;
  amount: number;
  status: "pending" | "verified" | "rejected";
  proof_file_id: string | null;
  receipt_file_id: string | null;
  rejection_reason: string | null;
  students?: { full_name: string; nis: string } | Array<{ full_name: string; nis: string }> | null;
};

type LedgerRow = { id: string; tx_type: string; amount: number; balance_after: number; note: string; proof_file_id: string | null; created_at: string };

const STATUS_LABEL: Record<Payment["status"], string> = { pending: "Menunggu verifikasi", verified: "Terverifikasi", rejected: "Ditolak" };
const MONEY = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

export function FinanceAggregateWorkspace({ summary }: { summary: FinanceAggregate }) {
  const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${summary.billing_month}T12:00:00+07:00`));
  const metrics = [
    { label: "Total pembayaran", value: summary.payment_count, suffix: "transaksi" },
    { label: "Nilai periode", value: MONEY.format(summary.total_amount), suffix: "akumulasi" },
    { label: "Menunggu", value: summary.pending_count, suffix: "perlu tinjauan" },
    { label: "Ditolak", value: summary.rejected_count, suffix: "perlu perbaikan" },
  ];
  return <section className="app-surface space-y-5 p-5" aria-label="Ringkasan keuangan agregat">
    <div><h2 className="text-lg font-semibold">Pengawasan keuangan · {monthLabel}</h2><p className="mt-1 text-sm text-muted-foreground">Ringkasan tanpa nama, NIS, atau rincian santri. Detail transaksi tetap berada pada jalur bendahara.</p></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map((item) => <div key={item.label} className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-2 font-semibold tabular-nums text-on-surface">{item.value}</p><p className="mt-1 text-xs text-muted-foreground">{item.suffix}</p></div>)}</div>
  </section>;
}

export function FinanceWorkspace({ students, initialPayments, initialMonth }: { students: StudentOption[]; initialPayments: Payment[]; initialMonth: string }) {
  const [tab, setTab] = useState<"pocket" | "tuition">("pocket");
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [balance, setBalance] = useState(0);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [payments, setPayments] = useState(initialPayments);
  const [month, setMonth] = useState(initialMonth);
  const [statusFilter, setStatusFilter] = useState("all");
  const [txType, setTxType] = useState<"deposit" | "withdrawal">("deposit");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function refreshLedger(id: string) {
    const result = await getFinanceStudentLedgerAction(id);
    if (!result.ok) { setMessage(result.message); return; }
    setBalance(result.data.balance);
    setLedger(result.data.rows as LedgerRow[]);
  }

  async function refreshPayments(nextMonth = month) {
    const result = await getFinanceDashboardAction(nextMonth);
    if (!result.ok) { setMessage(result.message); return; }
    setPayments(result.data.payments as Payment[]);
  }

  useEffect(() => {
    if (studentId) void refreshLedger(studentId);
  }, [studentId]);

  async function submitTransaction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!studentId) return;
    setBusy(true);
    setMessage("");
    const result = await recordPocketTransactionAction({ studentId, txType, amount: Number(amount), note, proof });
    setBusy(false);
    if (!result.ok) { setMessage(result.message); return; }
    setAmount(""); setNote(""); setProof(null);
    event.currentTarget.reset();
    setMessage(txType === "deposit" ? "Titipan masuk berhasil dicatat." : "Penarikan tunai berhasil dicatat.");
    await refreshLedger(studentId);
  }

  async function decide(payment: Payment, decision: "verified" | "rejected") {
    const rejectionReason = decision === "rejected" ? window.prompt("Alasan penolakan wajib diisi:") ?? "" : undefined;
    if (decision === "rejected" && (rejectionReason?.trim().length ?? 0) < 3) return;
    setBusy(true);
    const result = await verifyTuitionPaymentAction({ paymentId: payment.id, decision, rejectionReason });
    setBusy(false);
    setMessage(result.ok ? (decision === "verified" ? "Pembayaran diverifikasi dan kuitansi dibuat." : "Pembayaran ditolak." ) : result.message);
    if (result.ok) await refreshPayments();
  }

  const visiblePayments = payments.filter((payment) => statusFilter === "all" || payment.status === statusFilter);

  return <div className="mx-auto min-h-full w-full max-w-7xl space-y-6 p-4 pb-20 text-on-surface sm:p-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold">Keuangan Santri</h1><p className="mt-1 text-sm text-muted-foreground">Buku kas uang saku dan verifikasi syahriyah.</p></div>
      <div className="flex items-center gap-2 text-sm text-primary"><WalletCards size={18} aria-hidden="true" /><span>Operasional pengurus</span></div>
    </header>

    <div role="tablist" aria-label="Modul keuangan" className="flex max-w-full overflow-x-auto border-b border-border">
      <button role="tab" aria-selected={tab === "pocket"} onClick={() => setTab("pocket")} className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-medium ${tab === "pocket" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-on-surface"}`}>Buku kas uang saku</button>
      <button role="tab" aria-selected={tab === "tuition"} onClick={() => setTab("tuition")} className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-medium ${tab === "tuition" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-on-surface"}`}>Verifikasi syahriyah</button>
    </div>

    {message && <p role="status" aria-live="polite" className="border-y border-border py-3 text-sm">{message}</p>}

    {tab === "pocket" ? <section className="grid gap-6 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.8fr)]">
      <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <StudentCombobox students={students} value={studentId} onChange={(id) => { setStudentId(id); setLedger([]); setBalance(0); }} />
        <div className="border-y border-border py-5">
          <p className="text-sm text-muted-foreground">Saldo uang saku</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-primary">{MONEY.format(balance)}</p>
        </div>
        <form onSubmit={submitTransaction} className="space-y-4">
          <div className="flex border-b border-border" role="group" aria-label="Jenis mutasi">
            <button type="button" aria-pressed={txType === "deposit"} onClick={() => setTxType("deposit")} className={`flex min-h-10 flex-1 items-center justify-center gap-2 border-b-2 text-sm ${txType === "deposit" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><ArrowDownLeft size={16} /> Titipan masuk</button>
            <button type="button" aria-pressed={txType === "withdrawal"} onClick={() => setTxType("withdrawal")} className={`flex min-h-10 flex-1 items-center justify-center gap-2 border-b-2 text-sm ${txType === "withdrawal" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><ArrowUpRight size={16} /> Penarikan tunai</button>
          </div>
          <label className="block text-sm font-medium">Jumlah
            <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
          </label>
          <label className="block text-sm font-medium">Catatan
            <input maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
          </label>
          <label className="block text-sm font-medium">Bukti transfer <span className="font-normal text-muted-foreground">(opsional)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setProof(event.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary-container file:px-3 file:py-2 file:text-on-secondary-container" />
          </label>
          <button disabled={busy || !studentId} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Menyimpan…" : txType === "deposit" ? "Catat Titipan Masuk" : "Catat Penarikan Tunai"}
          </button>
        </form>
      </div>

      <section aria-labelledby="ledger-title" className="min-w-0">
        <div className="flex items-baseline justify-between gap-3 border-b border-border pb-3"><h2 id="ledger-title" className="text-lg font-semibold">Riwayat mutasi</h2><span className="text-sm text-muted-foreground">50 transaksi terakhir</span></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="py-3 pr-3 font-medium">Tanggal</th><th className="py-3 pr-3 font-medium">Mutasi</th><th className="py-3 pr-3 font-medium">Catatan</th><th className="py-3 text-right font-medium">Jumlah</th><th className="py-3 text-right font-medium">Saldo</th></tr></thead>
              <tbody>{ledger.map((row) => <tr key={row.id} className="border-b border-border"><td className="whitespace-nowrap py-3 pr-3 text-muted-foreground">{DATE.format(new Date(row.created_at))}</td><td className="py-3 pr-3">{row.tx_type === "withdrawal" ? "Penarikan" : row.tx_type === "adjustment" ? "Penyesuaian" : "Titipan"}</td><td className="max-w-48 truncate py-3 pr-3">{row.note || "—"}{row.proof_file_id && <a className="ml-2 text-primary underline underline-offset-2" href={`/api/files/${row.proof_file_id}`}>Bukti</a>}</td><td className="whitespace-nowrap py-3 text-right font-mono tabular-nums">{row.tx_type === "withdrawal" ? "−" : "+"}{MONEY.format(Number(row.amount))}</td><td className="whitespace-nowrap py-3 text-right font-mono tabular-nums">{MONEY.format(Number(row.balance_after))}</td></tr>)}
                {!ledger.length && <tr><td colSpan={5} className="py-8 text-center text-sm text-muted-foreground">Pilih santri untuk melihat buku kas.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </section> : <section>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div><h2 className="text-lg font-semibold">Tagihan syahriyah</h2><p className="mt-1 text-sm text-muted-foreground">Bukti pembayaran ditinjau sebelum status diperbarui.</p></div>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm">Bulan tagihan<input type="month" value={month} onChange={(event) => { const next = event.target.value; setMonth(next); if (next) void refreshPayments(next); }} className="ml-2 h-10 rounded-lg border border-input bg-card px-3" /></label>
          <label className="text-sm">Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="ml-2 h-10 rounded-lg border border-input bg-card px-3"><option value="all">Semua</option><option value="pending">Menunggu verifikasi</option><option value="verified">Terverifikasi</option><option value="rejected">Ditolak</option></select></label>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="py-3 pr-3 font-medium">Santri</th><th className="py-3 pr-3 font-medium">Bulan</th><th className="py-3 pr-3 text-right font-medium">Jumlah</th><th className="py-3 pr-3 font-medium">Status</th><th className="py-3 pr-3 font-medium">Dokumen</th><th className="py-3 text-right font-medium">Tindakan</th></tr></thead>
          <tbody>{visiblePayments.map((payment) => {
            const student = Array.isArray(payment.students) ? payment.students[0] : payment.students;
            return <tr key={payment.id} className="border-b border-border align-top"><td className="py-3 pr-3"><span className="font-mono text-xs">{student?.nis ?? "—"}</span><span className="ml-2">{student?.full_name ?? "Santri"}</span></td><td className="whitespace-nowrap py-3 pr-3">{payment.billing_month.slice(0, 7)}</td><td className="whitespace-nowrap py-3 pr-3 text-right font-mono tabular-nums">{MONEY.format(Number(payment.amount))}</td><td className="py-3 pr-3"><span className={payment.status === "verified" ? "text-success" : payment.status === "rejected" ? "text-error" : "text-tertiary"}>{STATUS_LABEL[payment.status]}</span>{payment.rejection_reason && <p className="mt-1 max-w-44 text-xs text-muted-foreground">{payment.rejection_reason}</p>}</td><td className="space-y-1 py-3 pr-3">{payment.proof_file_id && <a className="block text-primary underline underline-offset-2" href={`/api/files/${payment.proof_file_id}`}>Bukti transfer</a>}{payment.receipt_file_id && <a className="block text-primary underline underline-offset-2" href={`/api/files/${payment.receipt_file_id}`}>Kuitansi PDF</a>}</td><td className="py-3 text-right">{payment.status !== "verified" && <div className="flex justify-end gap-2"><button disabled={busy} onClick={() => void decide(payment, "rejected")} className="min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-muted disabled:opacity-50">Tolak</button><button disabled={busy} onClick={() => void decide(payment, "verified")} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary-container disabled:opacity-50"><CircleCheck size={14} /> Verifikasi</button></div>}</td></tr>;
          })}
          {!visiblePayments.length && <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">Belum ada pembayaran untuk filter ini.</td></tr>}</tbody>
        </table>
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><FileCheck2 size={15} aria-hidden="true" /> Kuitansi dibuat sebagai PDF privat setelah pembayaran diverifikasi.</p>
    </section>}
  </div>;
}
