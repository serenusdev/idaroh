"use client";

import * as React from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { hasAnyRole } from "@/lib/auth/role-utils";
import type { UserProfile } from "@/lib/auth/types";
import { GatePassScanner } from "./gate-pass-scanner";
import { approveGatePassAction, cancelGatePassAction, getGatePassDashboardAction, requestGatePassAction } from "./actions";
import { StudentCombobox, type StudentOption } from "./student-combobox";
import { GATE_PASS_FLOW, gatePassFlowIndex } from "./state";
import { ResponsiveDrawer } from "@/components/ui/responsive-drawer";
import { gatePassSchema } from "@/lib/validations";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { QuickTasrihPass } from "@/components/tasrih/quick-tasrih-pass";

type GatePassRow = {
  id: string;
  student_id: string;
  created_by: string;
  reason: string;
  destination: string;
  due_back_at: string;
  status: string;
  qr_token: string;
  out_at: string | null;
  actual_back_at: string | null;
  returned_late: boolean | null;
  late_minutes: number | null;
  students?: { full_name: string; nis: string; dorm_room?: string | null; halaqah_group?: string | null } | null;
};

type Tab = "pending" | "approved" | "out" | "overdue" | "history";
const STATUS_LABELS: Record<string, string> = { pending: "Menunggu", approved: "Disetujui", out: "Sedang keluar", overdue: "Terlambat", returned: "Sudah kembali", rejected: "Ditolak", cancelled: "Dibatalkan" };
function GatePassFlow({ status }: { status: string }) {
  const activeIndex = gatePassFlowIndex(status);
  return (
    <ol aria-label="Tahapan izin keluar" className="grid grid-cols-4 gap-1">
      {GATE_PASS_FLOW.map((step, index) => {
        const reached = index <= activeIndex;
        const label = step === "pending" ? "Pending" : step === "approved" ? "Approved" : step === "out" ? "Out" : status === "overdue" ? "Overdue" : "Returned";
        return <li key={step} className={`min-w-0 border-t-2 pt-1.5 text-[10px] ${reached ? "border-primary text-primary" : "border-border text-muted-foreground"}`}><span className="block truncate font-medium">{label}</span></li>;
      })}
    </ol>
  );
}

function GatePassQr({ token }: { token: string }) {
  const [src, setSrc] = React.useState("");
  React.useEffect(() => { void QRCode.toDataURL(token, { margin: 1, width: 180, errorCorrectionLevel: "M" }).then(setSrc); }, [token]);
  return src ? <Image src={src} alt="QR E-Tasrih" width={132} height={132} unoptimized className="rounded bg-white p-2" /> : <span className="text-xs text-muted-foreground">Membuat QR…</span>;
}

function dateWib(value: string) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

export default function TasrihWorkspace({ user }: { user: UserProfile }) {
  const isOperator = hasAnyRole(user, ["pengurus", "koordinator"]);
  const [rows, setRows] = React.useState<GatePassRow[]>([]);
  const [students, setStudents] = React.useState<StudentOption[]>([]);
  type GatePassInput = z.infer<typeof gatePassSchema>;
  const form = useForm<GatePassInput>({ resolver: zodResolver(gatePassSchema), defaultValues: { studentId: "", reason: "", destination: "", dueBackAt: "" } });
  const studentId = form.watch("studentId");
  const [tab, setTab] = React.useState<Tab>("pending");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [isRequestOpen, setIsRequestOpen] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const response = await getGatePassDashboardAction();
    const normalizedRows = response.rows.map((row) => ({
      ...row,
      students: Array.isArray(row.students) ? row.students[0] ?? null : row.students,
    })) as GatePassRow[];
    setRows(normalizedRows);
    setStudents(response.students ?? []);
    if (response.message) setMessage(response.message);
    setLoading(false);
  }, []);

  React.useEffect(() => { void refresh(); }, [refresh]);
  React.useEffect(() => {
    if (!isOperator && students[0] && !studentId) form.setValue("studentId", students[0].id, { shouldValidate: true });
  }, [form, isOperator, students, studentId]);

  const visibleRows = rows.filter((row) => {
    if (tab === "pending") return row.status === "pending";
    if (tab === "approved") return row.status === "approved";
    if (tab === "out") return row.status === "out";
    if (tab === "overdue") return row.status === "overdue";
    return ["returned", "rejected", "cancelled"].includes(row.status);
  });
  const activePass = !isOperator ? rows.find((row) => ["approved", "out"].includes(row.status)) : undefined;

  async function submitRequest(values: GatePassInput) {
    setBusy(true);
    const result = await requestGatePassAction(values.studentId, values.reason, values.destination, values.dueBackAt);
    setBusy(false);
    setMessage(result.success ? "Pengajuan izin tersimpan dan menunggu persetujuan." : result.message ?? "Pengajuan gagal.");
    if (result.success) {
      form.reset({ studentId: isOperator ? "" : values.studentId, reason: "", destination: "", dueBackAt: "" });
      setIsRequestOpen(false);
      await refresh();
    }
  }

  async function review(id: string, approved: boolean) {
    const note = approved ? undefined : window.prompt("Alasan penolakan wajib diisi:", "");
    if (!approved && !note?.trim()) return;
    setBusy(true);
    const result = await approveGatePassAction(id, approved, note ?? undefined);
    setBusy(false);
    setMessage(result.success ? "Status izin diperbarui." : result.message ?? "Pembaruan gagal.");
    if (result.success) await refresh();
  }

  async function cancel(id: string) {
    setBusy(true);
    const result = await cancelGatePassAction(id);
    setBusy(false);
    setMessage(result.success ? "Pengajuan dibatalkan." : result.message ?? "Pembatalan gagal.");
    if (result.success) await refresh();
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "pending", label: "Menunggu" }, { id: "approved", label: "Disetujui" },
    { id: "out", label: "Sedang Keluar" }, { id: "overdue", label: "Terlambat" }, { id: "history", label: "Riwayat" },
  ];

  return (
    <div className="relative flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,0.8fr)] lg:items-start">
      {activePass && <QuickTasrihPass pass={{ verificationUrl: activePass.qr_token, holderName: activePass.students?.full_name ?? "Santri", expiresAt: activePass.due_back_at, syncedAt: new Date().toISOString() }} offline={typeof navigator !== "undefined" && !navigator.onLine} />}
      <div className="order-1 flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
        <div><p className="text-sm font-semibold text-on-surface">Antrean izin keluar-masuk</p><p className="text-xs text-muted-foreground">Setiap perubahan waktu dan keterlambatan dicatat server dalam WIB.</p></div>
        <button type="button" onClick={() => setIsRequestOpen(true)} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"><span aria-hidden="true" className="material-symbols-outlined mr-1 align-middle text-[18px]">add</span>Ajukan izin</button>
      </div>

      <ResponsiveDrawer open={isRequestOpen} onOpenChange={setIsRequestOpen} title="Ajukan izin keluar" description="Form akan membuat status Pending sampai disetujui petugas berwenang.">
        <form onSubmit={form.handleSubmit(submitRequest)} className="grid gap-3 md:grid-cols-2">
          {isOperator && <div className="md:col-span-2"><StudentCombobox students={students} value={studentId} onChange={(value) => form.setValue("studentId", value, { shouldValidate: true })} />{form.formState.errors.studentId && <p className="mt-1 text-xs text-red-600">{form.formState.errors.studentId.message}</p>}</div>}
          {!isOperator && <p className="text-sm text-muted-foreground md:col-span-2">Permohonan ini akan ditautkan ke santri yang terhubung dengan akun Anda.</p>}
          <label className="text-sm">Keperluan<input {...form.register("reason")} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" />{form.formState.errors.reason && <p className="mt-1 text-xs text-red-600">{form.formState.errors.reason.message}</p>}</label>
          <label className="text-sm">Tujuan<input {...form.register("destination")} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" />{form.formState.errors.destination && <p className="mt-1 text-xs text-red-600">{form.formState.errors.destination.message}</p>}</label>
          <label className="text-sm">Batas waktu kembali (WIB)<input type="datetime-local" {...form.register("dueBackAt")} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" />{form.formState.errors.dueBackAt && <p className="mt-1 text-xs text-red-600">{form.formState.errors.dueBackAt.message}</p>}</label>
          <button type="submit" disabled={busy || (isOperator && !studentId)} className="self-end rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Mengirim…" : "Kirim pengajuan"}</button>
        </form>
      </ResponsiveDrawer>

      {isOperator && <section className="order-3 rounded-2xl border border-border bg-card p-5 lg:col-start-2 lg:row-start-2 lg:order-none"><h2 className="text-lg font-semibold">Pemindai QR dua tahap</h2><p className="mb-4 text-sm text-muted-foreground">Identitas dan status ditampilkan untuk ditinjau sebelum tindakan keluar/kembali dicatat.</p><GatePassScanner onMessage={setMessage} /></section>}

      <section className={`order-3 space-y-4 rounded-2xl border border-border bg-card p-5 lg:col-start-1 lg:row-start-1 lg:order-none ${isOperator ? "lg:row-span-2" : "lg:col-span-2"}`}>
        <div><h2 className="text-lg font-semibold">Status izin</h2><p className="text-sm text-muted-foreground">Status keterlambatan dan waktu scan dihitung oleh database berdasarkan WIB.</p></div>
        <div role="tablist" aria-label="Filter status izin" className="flex gap-2 overflow-x-auto pb-1">{tabs.map((item) => {
          const count = rows.filter((row) => {
            if (item.id === "history") return ["returned", "rejected", "cancelled"].includes(row.status);
            return row.status === item.id;
          }).length;
          return <button key={item.id} role="tab" aria-selected={tab === item.id} type="button" onClick={() => setTab(item.id)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${tab === item.id ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}>{item.label} <span className="ml-1 tabular-nums opacity-75">{count}</span></button>;
        })}</div>
        {message && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>}
        {loading ? <p className="py-6 text-center text-sm text-muted-foreground">Memuat izin…</p> : visibleRows.length ? <div className="grid gap-3 lg:grid-cols-2">{visibleRows.map((row) => {
          const student = row.students;
          const canCancel = row.created_by === user.id || isOperator;
          const showQr = ["approved", "out"].includes(row.status);
          return <article key={row.id} className="space-y-3 rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{student?.full_name ?? "Santri"} <span className="tabular-nums text-sm text-muted-foreground">· {student?.nis ?? "—"}</span></p><p className="text-sm">{row.reason} · {row.destination}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{STATUS_LABELS[row.status] ?? row.status}</span></div>
            <p className="text-xs text-muted-foreground">Batas kembali: {dateWib(row.due_back_at)} WIB{row.actual_back_at ? ` · Kembali: ${dateWib(row.actual_back_at)} WIB` : ""}{row.returned_late ? ` · Terlambat ${row.late_minutes ?? 0} menit` : ""}</p>
            <GatePassFlow status={row.status} />
            {showQr && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/30 p-3"><GatePassQr token={row.qr_token} /><div><p className="font-medium">Kartu izin digital</p><p className="text-xs text-muted-foreground">Hanya berlaku untuk status Disetujui/Sedang Keluar.</p><button type="button" onClick={() => window.print()} className="mt-2 rounded border border-border px-3 py-1.5 text-xs">Cetak kartu</button></div></div>}
            {isOperator && row.status === "pending" && <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void review(row.id, true)} className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Setujui</button><button type="button" disabled={busy} onClick={() => void review(row.id, false)} className="rounded-lg border border-border px-3 py-2 text-sm">Tolak</button></div>}
            {canCancel && ["pending", "approved"].includes(row.status) && <button type="button" disabled={busy} onClick={() => void cancel(row.id)} className="rounded-lg border border-border px-3 py-2 text-sm">Batalkan izin</button>}
          </article>;
        })}</div> : <p className="rounded-xl bg-muted/40 p-5 text-center text-sm text-muted-foreground">Tidak ada izin pada status ini.</p>}
      </section>
    </div>
  );
}
