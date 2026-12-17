"use client";

import * as React from "react";
import Link from "next/link";
import { getAnonymousFeedbackStatusAction, submitAnonymousFeedbackAction } from "./actions";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { feedbackSchema } from "@/lib/validations";
import { toast } from "sonner";
import type { z } from "zod";

const CATEGORIES = [
  ["akademik", "Akademik"],
  ["kegiatan", "Kegiatan pondok"],
  ["fasilitas", "Fasilitas"],
  ["kesehatan", "Kesehatan"],
  ["lainnya", "Lainnya"],
] as const;

function statusLabel(status: string) {
  return status === "received" ? "Diterima" : status === "under_review" ? "Sedang ditinjau" : status === "responded" ? "Sudah ditanggapi" : status === "closed" ? "Ditutup" : status;
}

export default function AnonymousFeedbackForm() {
  type FeedbackInput = z.infer<typeof feedbackSchema>;
  const form = useForm<FeedbackInput>({ resolver: zodResolver(feedbackSchema), defaultValues: { category: "akademik", message: "" } });
  const category = form.watch("category");
  const message = form.watch("message");
  const [trackingCode, setTrackingCode] = React.useState("");
  const [lookupCode, setLookupCode] = React.useState("");
  const [trackingStatus, setTrackingStatus] = React.useState<{ status: string; responseText: string | null; respondedAt: string | null } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState("");

  async function submit(values: FeedbackInput) {
    setBusy(true);
    setNotice("");
    try {
      const result = await submitAnonymousFeedbackAction({ category: values.category, teamId: null, message: values.message });
      if (!result.success) {
        toast.error(result.message ?? "Aspirasi gagal dikirim.");
        return;
      }
      setTrackingCode(result.trackingCode);
      setLookupCode(result.trackingCode);
      form.reset({ category: values.category, message: "" });
      setTrackingStatus(null);
      toast.success("Aspirasi berhasil dikirim secara anonim.");
      setNotice("Simpan kode pelacakan berikut untuk memeriksa status aspirasi.");
    } catch {
      toast.error("Aspirasi belum terkirim karena koneksi bermasalah. Periksa jaringan lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function lookup(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const result = await getAnonymousFeedbackStatusAction(lookupCode.trim());
      if (!result.success) {
        setTrackingStatus(null);
        setNotice(result.message ?? "Status belum dapat diperiksa.");
        return;
      }
      setTrackingStatus({ status: result.status, responseText: result.responseText, respondedAt: result.respondedAt });
    } catch {
      setTrackingStatus(null);
      setNotice("Status aspirasi belum dapat dimuat. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(trackingCode);
      setNotice("Kode pelacakan disalin.");
    } catch {
      setNotice("Salin kode secara manual dan simpan di tempat aman.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 pb-20 sm:p-6">
      <header className="space-y-4">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Kembali ke beranda
        </Link>
        <div><h1 className="text-2xl font-semibold tracking-tight">Aspirasi Anonim</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Pesan disimpan tanpa nama, akun pengirim, atau alamat IP. Jangan tuliskan identitas pribadi di dalam pesan.</p></div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
      <div className="min-w-0 space-y-4">
      <form onSubmit={form.handleSubmit(submit)} className="grid gap-4 rounded-2xl border border-border bg-card p-5">
        <label className="text-sm">Kategori<select {...form.register("category")} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3">{CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>{form.formState.errors.category && <p className="mt-1 text-xs text-red-600">{form.formState.errors.category.message}</p>}</label>
        <label className="text-sm">Saran, kritik, atau aspirasi<textarea {...form.register("message")} maxLength={5000} rows={7} placeholder="Ceritakan hal yang perlu diketahui pengurus, tanpa menyebut nama atau data pribadi." className="mt-1 w-full rounded-lg border border-input bg-background p-3" />{form.formState.errors.message && <p className="mt-1 text-xs text-red-600">{form.formState.errors.message.message}</p>}</label>
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{message.length}/5000 karakter · batas pengiriman harian berlaku</span><button type="submit" disabled={busy || message.trim().length < 10} className="min-h-11 rounded-lg bg-primary px-5 font-medium text-primary-foreground transition-colors hover:bg-primary-container disabled:opacity-50">{busy ? "Mengirim…" : "Kirim anonim"}</button></div>
      </form>
      {trackingCode && <section className="space-y-3 rounded-xl border border-primary/30 bg-card p-5"><h2 className="font-semibold">Kode pelacakan pribadi</h2><p className="font-mono break-all text-lg">{trackingCode}</p><p className="text-sm text-muted-foreground">Kode ini tidak dapat dipulihkan jika hilang. Kode tidak memuat identitas pengirim.</p><button type="button" onClick={() => void copyCode()} className="rounded-lg border border-border px-3 py-2 text-sm">Salin kode</button></section>}
      </div>
      <section className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-5"><div><h2 className="font-semibold">Lacak aspirasi</h2><p className="text-sm text-muted-foreground">Status dan tanggapan hanya dapat dilihat dengan kode pelacakan.</p></div><form onSubmit={lookup} className="flex flex-wrap gap-2"><input value={lookupCode} onChange={(event) => setLookupCode(event.target.value)} maxLength={32} placeholder="Masukkan kode 32 karakter" className="min-h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 font-mono" /><button type="submit" disabled={busy || lookupCode.length !== 32} className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-muted disabled:opacity-50">Periksa</button></form>{trackingStatus && <div className="rounded-lg bg-muted/40 p-4"><p className="font-medium">Status: {statusLabel(trackingStatus.status)}</p>{trackingStatus.responseText && <p className="mt-2 whitespace-pre-wrap text-sm">{trackingStatus.responseText}</p>}{trackingStatus.respondedAt && <p className="mt-2 text-xs text-muted-foreground">Tanggapan tercatat {new Date(trackingStatus.respondedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</p>}</div>}</section>
      </div>
      {notice && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{notice}</p>}
    </div>
  );
}
