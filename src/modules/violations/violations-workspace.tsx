"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { StudentCombobox, type StudentOption } from "@/modules/gate-pass/student-combobox";
import { createStudentViolationAction, updateStudentViolationAction } from "./actions";
import { canAdvanceViolation } from "@/modules/operations/state-machines";
import { ResponsiveDrawer } from "@/components/ui/responsive-drawer";
import { toast } from "sonner";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { violationSchema } from "@/lib/validations/operational";
import { parseAsString, useQueryState } from "nuqs";

export type ViolationListItem = {
  id: string;
  student_id: string;
  violation_type: string;
  severity: "ringan" | "sedang" | "berat";
  severity_points: number;
  description: string;
  occurred_at: string;
  status: "reported" | "under_review" | "resolved" | "dismissed";
  follow_up: string | null;
  reported_by: string;
  evidence_file_id: string | null;
  students: { full_name: string; nis: string } | null;
};

function displayStatus(status: ViolationListItem["status"]) {
  return status === "reported" ? "Dilaporkan" : status === "under_review" ? "Dalam pembinaan" : status === "resolved" ? "Selesai" : "Ditutup";
}

export default function ViolationsWorkspace({ students, violations }: { students: StudentOption[]; violations: ViolationListItem[] }) {
  const router = useRouter();
  const [statusFilterRaw, setStatusFilterRaw] = useQueryState("status", parseAsString.withDefault("all"));
  const statusFilter = statusFilterRaw as ViolationListItem["status"] | "all";
  const setStatusFilter = (value: ViolationListItem["status"] | "all") => void setStatusFilterRaw(value);
  const [studentId, setStudentId] = React.useState("");
  const [violationType, setViolationType] = React.useState("");
  const [severity, setSeverity] = React.useState<ViolationListItem["severity"]>("ringan");
  const [description, setDescription] = React.useState("");
  const [evidence, setEvidence] = React.useState<File | null>(null);
  const [followUps, setFollowUps] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const { setValue, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(violationSchema), defaultValues: { studentId: "", category: "", severity: "ringan" as const, description: "" } });

  async function submit() {
    setBusy(true);
    setMessage("");
    const result = await createStudentViolationAction({ studentId, violationType, severity, description, evidence });
    setBusy(false);
    result.success ? toast.success("Pelanggaran dicatat secara privat.") : toast.error(result.message ?? "Pencatatan gagal.");
    if (result.success) {
      setViolationType("");
      setDescription("");
      setEvidence(null);
      setIsFormOpen(false);
      router.refresh();
    }
  }

  async function update(violation: ViolationListItem, status: "under_review" | "resolved" | "dismissed") {
    setBusy(true);
    setMessage("");
    const result = await updateStudentViolationAction(violation.id, status, followUps[violation.id] ?? "");
    setBusy(false);
    result.success ? toast.success("Tindak lanjut pembinaan tersimpan.") : toast.error(result.message ?? "Tindak lanjut gagal.");
    if (result.success) router.refresh();
  }

  const visibleViolations = statusFilter === "all" ? violations : violations.filter((item) => item.status === statusFilter);
  const violationColumns: ColumnDef<ViolationListItem>[] = [
    { accessorKey: "students.full_name", header: "Santri", cell: ({ row }) => `${row.original.students?.full_name ?? "Santri"} · ${row.original.students?.nis ?? "-"}` },
    { accessorKey: "violation_type", header: "Jenis" },
    { accessorKey: "severity_points", header: "Poin" },
    { accessorKey: "status", header: "Status", cell: ({ row }) => displayStatus(row.original.status) },
  ];
  const statusFilters: Array<{ value: typeof statusFilter; label: string }> = [
    { value: "all", label: "Semua" },
    { value: "reported", label: "Dilaporkan" },
    { value: "under_review", label: "Dalam pembinaan" },
    { value: "resolved", label: "Selesai" },
    { value: "dismissed", label: "Ditutup" },
  ];

  return (
    <div className="relative flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,0.8fr)] lg:items-start">
      <div className="order-1 flex flex-wrap items-center justify-between gap-3 lg:col-span-2"><div><p className="text-sm font-semibold">Antrean pembinaan</p><p className="text-xs text-muted-foreground">Pelapor dan penyetuju tindak lanjut tetap dipisahkan oleh server.</p></div><button type="button" onClick={() => setIsFormOpen(true)} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"><span aria-hidden="true" className="material-symbols-outlined mr-1 align-middle text-[18px]">add</span>Catat pelanggaran</button></div>
      <ResponsiveDrawer open={isFormOpen} onOpenChange={setIsFormOpen} title="Catat pelanggaran & pembinaan" description="Bukti disimpan privat dan status tindak lanjut diaudit.">
      <form onSubmit={handleSubmit(() => void submit())} className="grid gap-4 md:grid-cols-2" aria-label="Form pencatatan pelanggaran">
        <div className="md:col-span-2"><h2 className="text-lg font-semibold">Form pencatatan</h2></div>
        <div className="md:col-span-2"><StudentCombobox students={students} value={studentId} onChange={(value) => { setStudentId(value); setValue("studentId", value, { shouldValidate: true }); }} />{errors.studentId?.message && <p className="mt-1 text-xs text-red-600">{String(errors.studentId.message)}</p>}</div>
        <label className="text-sm">Jenis pelanggaran<input required minLength={2} maxLength={80} value={violationType} onChange={(event) => { setViolationType(event.target.value); setValue("category", event.target.value, { shouldValidate: true }); }} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" />{errors.category?.message && <p className="mt-1 text-xs text-red-600">{String(errors.category.message)}</p>}</label>
        <label className="text-sm">Tingkat<select value={severity} onChange={(event) => { const value = event.target.value as ViolationListItem["severity"]; setSeverity(value); setValue("severity", value, { shouldValidate: true }); }} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="ringan">Ringan · 1 poin</option><option value="sedang">Sedang · 3 poin</option><option value="berat">Berat · 5 poin</option></select>{errors.severity?.message && <p className="mt-1 text-xs text-red-600">{String(errors.severity.message)}</p>}</label>
        <label className="text-sm md:col-span-2">Kronologi<textarea required minLength={5} maxLength={4000} rows={4} value={description} onChange={(event) => { setDescription(event.target.value); setValue("description", event.target.value, { shouldValidate: true }); }} className="mt-1 w-full rounded-lg border border-input bg-background p-3" />{errors.description?.message && <p className="mt-1 text-xs text-red-600">{String(errors.description.message)}</p>}</label>
        <label className="text-sm md:col-span-2">Foto/PDF bukti (opsional, maks. 8 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} className="mt-1 block w-full rounded-lg border border-border bg-background p-2" /></label>
        <button type="submit" disabled={busy || !studentId} className="min-h-11 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Menyimpan…" : "Simpan catatan"}</button>
        {message && <p role="status" aria-live="polite" className="self-center text-sm text-muted-foreground">{message}</p>}
      </form>
      </ResponsiveDrawer>

      <section className="order-1 space-y-3 rounded-2xl border border-border bg-card p-5 lg:col-start-1 lg:row-start-1 lg:order-none">
        <div><h2 className="text-lg font-semibold">Kronologi & tindak lanjut</h2><p className="text-sm text-muted-foreground">Penutupan laporan harus dilakukan oleh petugas yang berbeda dari pelapor.</p></div>
        <DataTable columns={violationColumns} data={visibleViolations} searchPlaceholder="Cari pelanggaran..." emptyMessage="Belum ada pelanggaran." getStatus={(row) => row.status} statusFilter={statusFilter} onStatusFilterChange={(value) => setStatusFilter(value as typeof statusFilter)} statusTabs={statusFilters} />
        <div role="tablist" aria-label="Filter status pelanggaran" className="flex gap-2 overflow-x-auto pb-1">
          {statusFilters.map((filter) => {
            const count = filter.value === "all" ? violations.length : violations.filter((item) => item.status === filter.value).length;
            return <button key={filter.value} type="button" role="tab" aria-selected={statusFilter === filter.value} onClick={() => setStatusFilter(filter.value)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${statusFilter === filter.value ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}>{filter.label} <span className="ml-1 tabular-nums opacity-75">{count}</span></button>;
          })}
        </div>
        {violations.length === 0 ? <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Belum ada laporan pelanggaran dalam scope tim ini.</p> : visibleViolations.length ? visibleViolations.map((violation) => <article key={violation.id} className="space-y-3 rounded-xl border border-border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{violation.students?.full_name ?? "Santri"} <span className="tabular-nums text-sm text-muted-foreground">· {violation.students?.nis ?? "-"}</span></p><p className="text-sm">{violation.violation_type} · tingkat {violation.severity} · {violation.severity_points} poin</p><p className="text-xs text-muted-foreground">{new Date(violation.occurred_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{displayStatus(violation.status)}</span></div>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">{violation.description}</p>
          {violation.evidence_file_id && <a href={`/api/files/${violation.evidence_file_id}`} className="inline-flex rounded-lg border border-border px-3 py-2 text-sm">Lihat bukti privat</a>}
          {violation.follow_up && <p className="rounded-lg bg-muted/40 p-3 text-sm">Tindak lanjut: {violation.follow_up}</p>}
          {!['resolved', 'dismissed'].includes(violation.status) && <div className="flex flex-wrap gap-2"><input value={followUps[violation.id] ?? ""} onChange={(event) => setFollowUps({ ...followUps, [violation.id]: event.target.value })} placeholder="Catatan pembinaan / tindak lanjut" className="min-h-10 min-w-48 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />{canAdvanceViolation(violation.status, "under_review") && <button type="button" disabled={busy} onClick={() => void update(violation, "under_review")} className="rounded-lg border border-border px-3 py-2 text-sm">Mulai pembinaan</button>}{canAdvanceViolation(violation.status, "resolved") && <><button type="button" disabled={busy} onClick={() => void update(violation, "resolved")} className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Selesaikan</button><button type="button" disabled={busy} onClick={() => void update(violation, "dismissed")} className="rounded-lg border border-border px-3 py-2 text-sm">Tutup</button></>}</div>}
        </article>) : <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Tidak ada laporan pada status ini.</p>}
      </section>
    </div>
  );
}
