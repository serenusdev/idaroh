"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { summarizeAnonymousFeedbackAction, updateAnonymousFeedbackAction } from "./actions";
import { DataTable } from "@/components/ui/data-table";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsString, useQueryState } from "nuqs";

type FeedbackRow = {
  id: string;
  category: string;
  target_team_id: string | null;
  message: string;
  status: "received" | "under_review" | "responded" | "closed";
  moderation_status: "unreviewed" | "reviewed" | "redacted";
  moderation_note: string | null;
  response_text: string | null;
  responded_at: string | null;
  created_at: string;
};

export default function FeedbackReviewWorkspace({ rows, canUseAi }: { rows: FeedbackRow[]; canUseAi: boolean }) {
  const router = useRouter();
  const [statusFilterRaw, setStatusFilterRaw] = useQueryState("status", parseAsString.withDefault("all"));
  const statusFilter = statusFilterRaw as FeedbackRow["status"] | "all";
  const setStatusFilter = (value: FeedbackRow["status"] | "all") => void setStatusFilterRaw(value);
  const [drafts, setDrafts] = React.useState<Record<string, { response: string; note: string }>>({});
  const [summary, setSummary] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [busyId, setBusyId] = React.useState("");

  async function update(row: FeedbackRow, status: "under_review" | "responded" | "closed", moderationStatus: FeedbackRow["moderation_status"]) {
    const draft = drafts[row.id] ?? { response: row.response_text ?? "", note: row.moderation_note ?? "" };
    setBusyId(row.id);
    const result = await updateAnonymousFeedbackAction({ id: row.id, status, moderationStatus, moderationNote: draft.note, responseText: draft.response });
    setBusyId("");
    result.success ? toast.success("Moderasi dan tanggapan tersimpan.") : toast.error(result.message ?? "Perubahan gagal disimpan.");
    setNotice(result.success ? "Moderasi dan tanggapan tersimpan." : result.message ?? "Perubahan gagal disimpan.");
    if (result.success) router.refresh();
  }

  async function summarize() {
    setNotice("");
    const result = await summarizeAnonymousFeedbackAction();
    if (!result.success) {
      toast.error(result.message ?? "Ringkasan AI tidak tersedia; tinjau pesan secara manual.");
      setNotice(result.message ?? "Ringkasan AI tidak tersedia; tinjau pesan secara manual.");
      return;
    }
    setSummary(`Periode: ${result.month}\n${result.summary.summary}\n\nKategori: ${result.summary.category}\nArah tindak lanjut: ${result.summary.suggested_team}\nPerlu redaksi: ${result.summary.redacted_terms.join(", ") || "Tidak ada"}`);
  }

  const visibleRows = statusFilter === "all" ? rows : rows.filter((row) => row.status === statusFilter);
  const queueColumns: ColumnDef<FeedbackRow>[] = [
    { accessorKey: "category", header: "Kategori" },
    { accessorKey: "status", header: "Status" },
    { accessorKey: "moderation_status", header: "Moderasi" },
    { accessorKey: "created_at", header: "Diterima", cell: ({ row }) => new Date(row.original.created_at).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }) },
  ];
  const statusFilters: Array<{ value: typeof statusFilter; label: string }> = [
    { value: "all", label: "Semua" },
    { value: "received", label: "Diterima" },
    { value: "under_review", label: "Ditinjau" },
    { value: "responded", label: "Ditanggapi" },
    { value: "closed", label: "Ditutup" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 pb-20 sm:p-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Tinjauan Aspirasi Anonim</h1><p className="mt-2 text-sm text-muted-foreground">Antrean tidak menyimpan user ID atau IP. Jangan mencoba mengidentifikasi pengirim.</p></header>
      {notice && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{notice}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,0.8fr)]">
      <section className="order-1 min-w-0 space-y-3">
        <DataTable columns={queueColumns} data={visibleRows} searchPlaceholder="Cari antrean aspirasi..." emptyMessage="Antrean aspirasi kosong." />
        <div role="tablist" aria-label="Filter status aspirasi" className="flex gap-2 overflow-x-auto pb-1">
          {statusFilters.map((filter) => {
            const count = filter.value === "all" ? rows.length : rows.filter((row) => row.status === filter.value).length;
            return <button key={filter.value} type="button" role="tab" aria-selected={statusFilter === filter.value} onClick={() => setStatusFilter(filter.value)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${statusFilter === filter.value ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}>{filter.label} <span className="ml-1 tabular-nums opacity-75">{count}</span></button>;
          })}
        </div>
      {rows.length === 0 ? <p className="rounded-xl bg-muted/40 p-5 text-sm text-muted-foreground">Belum ada aspirasi dalam scope tugas ini.</p> : visibleRows.length ? visibleRows.map((row) => {
        const draft = drafts[row.id] ?? { response: row.response_text ?? "", note: row.moderation_note ?? "" };
        const setDraft = (patch: Partial<typeof draft>) => setDrafts((current) => ({ ...current, [row.id]: { ...draft, ...patch } }));
        return <article key={row.id} className="space-y-3 rounded-2xl border border-border bg-card p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">Kategori: {row.category}</p><p className="text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB · ID internal {row.id.slice(0, 8)}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{row.status} · {row.moderation_status}</span></div>
          <p className="whitespace-pre-wrap text-sm">{row.message}</p>
          <label className="block text-sm">Catatan moderasi<textarea maxLength={1000} rows={2} value={draft.note} onChange={(event) => setDraft({ note: event.target.value })} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
          <label className="block text-sm">Tanggapan resmi<textarea maxLength={3000} rows={3} value={draft.response} onChange={(event) => setDraft({ response: event.target.value })} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={busyId === row.id} onClick={() => void update(row, "under_review", "reviewed")} className="rounded-lg border border-border px-3 py-2 text-sm">Tandai ditinjau</button><button type="button" disabled={busyId === row.id || draft.response.trim().length < 3} onClick={() => void update(row, "responded", "reviewed")} className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Kirim tanggapan</button><button type="button" disabled={busyId === row.id} onClick={() => void update(row, "closed", "redacted")} className="rounded-lg border border-border px-3 py-2 text-sm">Tutup / redaksi</button></div>
        </article>;
      }) : <p className="rounded-xl bg-muted/40 p-5 text-sm text-muted-foreground">Tidak ada aspirasi pada status ini.</p>}
      </section>
      {canUseAi && <aside className="order-2 space-y-3 lg:sticky lg:top-6"><section className="space-y-3 rounded-xl border border-border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Ringkasan bulanan (bantuan AI)</h2><p className="text-sm text-muted-foreground">Ringkasan hanya saran internal dan tidak menggantikan tinjauan manusia.</p></div><button type="button" onClick={() => void summarize()} className="rounded-lg border border-border px-4 py-2 text-sm">Buat ringkasan</button></div>{summary && <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm font-sans">{summary}</pre>}</section></aside>}
      </div>
    </div>
  );
}
