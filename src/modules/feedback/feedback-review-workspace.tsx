"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { summarizeAnonymousFeedbackAction, updateAnonymousFeedbackAction } from "./actions";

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
  const [drafts, setDrafts] = React.useState<Record<string, { response: string; note: string }>>({});
  const [summary, setSummary] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [busyId, setBusyId] = React.useState("");

  async function update(row: FeedbackRow, status: "under_review" | "responded" | "closed", moderationStatus: FeedbackRow["moderation_status"]) {
    const draft = drafts[row.id] ?? { response: row.response_text ?? "", note: row.moderation_note ?? "" };
    setBusyId(row.id);
    const result = await updateAnonymousFeedbackAction({ id: row.id, status, moderationStatus, moderationNote: draft.note, responseText: draft.response });
    setBusyId("");
    setNotice(result.success ? "Moderasi dan tanggapan tersimpan." : result.message ?? "Perubahan gagal disimpan.");
    if (result.success) router.refresh();
  }

  async function summarize() {
    setNotice("");
    const result = await summarizeAnonymousFeedbackAction();
    if (!result.success) {
      setNotice(result.message ?? "Ringkasan AI tidak tersedia; tinjau pesan secara manual.");
      return;
    }
    setSummary(`Periode: ${result.month}\n${result.summary.summary}\n\nKategori: ${result.summary.category}\nArah tindak lanjut: ${result.summary.suggested_team}\nPerlu redaksi: ${result.summary.redacted_terms.join(", ") || "Tidak ada"}`);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 pb-20 sm:p-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Tinjauan Aspirasi Anonim</h1><p className="mt-2 text-sm text-muted-foreground">Antrean tidak menyimpan user ID atau IP. Jangan mencoba mengidentifikasi pengirim.</p></header>
      {notice && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{notice}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,0.8fr)]">
      <section className="order-1 min-w-0 space-y-3">{rows.length ? rows.map((row) => {
        const draft = drafts[row.id] ?? { response: row.response_text ?? "", note: row.moderation_note ?? "" };
        const setDraft = (patch: Partial<typeof draft>) => setDrafts((current) => ({ ...current, [row.id]: { ...draft, ...patch } }));
        return <article key={row.id} className="space-y-3 rounded-2xl border border-border bg-card p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">Kategori: {row.category}</p><p className="text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB · ID internal {row.id.slice(0, 8)}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{row.status} · {row.moderation_status}</span></div>
          <p className="whitespace-pre-wrap text-sm">{row.message}</p>
          <label className="block text-sm">Catatan moderasi<textarea maxLength={1000} rows={2} value={draft.note} onChange={(event) => setDraft({ note: event.target.value })} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
          <label className="block text-sm">Tanggapan resmi<textarea maxLength={3000} rows={3} value={draft.response} onChange={(event) => setDraft({ response: event.target.value })} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={busyId === row.id} onClick={() => void update(row, "under_review", "reviewed")} className="rounded-lg border border-border px-3 py-2 text-sm">Tandai ditinjau</button><button type="button" disabled={busyId === row.id || draft.response.trim().length < 3} onClick={() => void update(row, "responded", "reviewed")} className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Kirim tanggapan</button><button type="button" disabled={busyId === row.id} onClick={() => void update(row, "closed", "redacted")} className="rounded-lg border border-border px-3 py-2 text-sm">Tutup / redaksi</button></div>
        </article>;
      }) : <p className="rounded-xl bg-muted/40 p-5 text-sm text-muted-foreground">Belum ada aspirasi dalam scope tugas ini.</p>}</section>
      {canUseAi && <aside className="order-2 space-y-3 lg:sticky lg:top-6"><section className="space-y-3 rounded-xl border border-border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Ringkasan bulanan (bantuan AI)</h2><p className="text-sm text-muted-foreground">Ringkasan hanya saran internal dan tidak menggantikan tinjauan manusia.</p></div><button type="button" onClick={() => void summarize()} className="rounded-lg border border-border px-4 py-2 text-sm">Buat ringkasan</button></div>{summary && <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm font-sans">{summary}</pre>}</section></aside>}
      </div>
    </div>
  );
}