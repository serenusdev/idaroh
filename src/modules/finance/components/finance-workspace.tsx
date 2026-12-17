"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownLeft, ArrowUpRight, CircleCheck, FileCheck2, WalletCards } from "lucide-react";
import { StudentCombobox, type StudentOption } from "@/modules/gate-pass/student-combobox";
import { recordPocketTransactionAction, verifyTuitionPaymentAction } from "../actions";
import { getFinanceDashboardAction, getFinanceStudentLedgerAction } from "../queries";
import type { FinanceAggregate } from "../queries";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import { pocketTransactionSchema } from "@/lib/validations";
import type { z } from "zod";
import { AnalyticsChart } from "@/components/ui/analytics-chart";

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
    <AnalyticsChart title="Komposisi pembayaran periode" data={[{ label: "Terverifikasi", value: summary.verified_count }, { label: "Menunggu", value: summary.pending_count }, { label: "Ditolak", value: summary.rejected_count }]} dataKey="value" />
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
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  type PocketTransactionInput = z.output<typeof pocketTransactionSchema>;
  const transactionForm = useForm<z.input<typeof pocketTransactionSchema>, unknown, PocketTransactionInput>({ resolver: zodResolver(pocketTransactionSchema), defaultValues: { amount: undefined, note: "" } });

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

  async function submitTransaction(values: PocketTransactionInput) {
    if (!studentId) return;
    if (txType === "withdrawal" && values.amount > balance) {
      transactionForm.setError("amount", { type: "validate", message: "Penarikan tidak boleh melebihi saldo tersedia." });
      return;
    }
    setBusy(true);
    setMessage("");
    const result = await recordPocketTransactionAction({ studentId, txType, amount: values.amount, note: values.note ?? "", proof });
    setBusy(false);
    if (!result.ok) { setMessage(result.message); return; }
    transactionForm.reset({ amount: undefined, note: "" }); setProof(null);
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
  const paymentColumns: ColumnDef<Payment, unknown>[] = [
    { accessorKey: "student_id", header: "Santri", cell: ({ row }) => { const student = Array.isArray(row.original.students) ? row.original.students[0] : row.original.students; return <span><span className="font-mono text-xs">{student?.nis ?? "—"}</span><span className="ml-2">{student?.full_name ?? "Santri"}</span></span>; } },
    { accessorKey: "billing_month", header: "Bulan", cell: ({ row }) => row.original.billing_month.slice(0, 7) },
    { accessorKey: "amount", header: "Jumlah", cell: ({ row }) => MONEY.format(Number(row.original.amount)) },
    { accessorKey: "status", header: "Status", cell: ({ row }) => <span className={row.original.status === "verified" ? "text-success" : row.original.status === "rejected" ? "text-error" : "text-tertiary"}>{STATUS_LABEL[row.original.status]}</span> },
    { id: "documents", header: "Dokumen", cell: ({ row }) => <span className="space-y-1">{row.original.proof_file_id && <a className="block text-primary underline underline-offset-2" href={`/api/files/${row.original.proof_file_id}`}>Bukti transfer</a>}{row.original.receipt_file_id && <a className="block text-primary underline underline-offset-2" href={`/api/files/${row.original.receipt_file_id}`}>Kuitansi PDF</a>}</span> },
    { id: "actions", header: "Tindakan", cell: ({ row }) => row.original.status !== "verified" ? <div className="flex justify-end gap-2"><button disabled={busy} onClick={() => void decide(row.original, "rejected")} className="min-h-9 rounded-lg border border-border px-3 text-xs hover:bg-muted disabled:opacity-50">Tolak</button><button disabled={busy} onClick={() => void decide(row.original, "verified")} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary-container disabled:opacity-50"><CircleCheck size={14} /> Verifikasi</button></div> : null },
  ];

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
        <form onSubmit={transactionForm.handleSubmit(submitTransaction)} className="space-y-4">
          <div className="flex border-b border-border" role="group" aria-label="Jenis mutasi">
            <button type="button" aria-pressed={txType === "deposit"} onClick={() => setTxType("deposit")} className={`flex min-h-10 flex-1 items-center justify-center gap-2 border-b-2 text-sm ${txType === "deposit" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><ArrowDownLeft size={16} /> Titipan masuk</button>
            <button type="button" aria-pressed={txType === "withdrawal"} onClick={() => setTxType("withdrawal")} className={`flex min-h-10 flex-1 items-center justify-center gap-2 border-b-2 text-sm ${txType === "withdrawal" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><ArrowUpRight size={16} /> Penarikan tunai</button>
          </div>
          <label className="block text-sm font-medium">Jumlah
            <input type="number" min="0.01" step="0.01" inputMode="decimal" {...transactionForm.register("amount")} className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
            {transactionForm.formState.errors.amount && <p className="mt-1 text-xs text-red-600">{transactionForm.formState.errors.amount.message}</p>}
          </label>
          <label className="block text-sm font-medium">Catatan
            <input maxLength={500} {...transactionForm.register("note")} className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
            {transactionForm.formState.errors.note && <p className="mt-1 text-xs text-red-600">{transactionForm.formState.errors.note.message}</p>}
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
      <DataTable columns={paymentColumns} data={visiblePayments} searchPlaceholder="Cari pembayaran..." statusFilter={statusFilter} onStatusFilterChange={setStatusFilter} statusTabs={[{ value: "all", label: "Semua" }, { value: "pending", label: "Menunggu" }, { value: "verified", label: "Terverifikasi" }, { value: "rejected", label: "Ditolak" }]} emptyMessage="Belum ada pembayaran untuk filter ini." />
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><FileCheck2 size={15} aria-hidden="true" /> Kuitansi dibuat sebagai PDF privat setelah pembayaran diverifikasi.</p>
    </section>}
  </div>;
}
