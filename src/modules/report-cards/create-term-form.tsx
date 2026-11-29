"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createAcademicTermAction } from "./actions";

export default function CreateTermForm() {
  const router = useRouter();
  const [input, setInput] = useState({ code: "", name: "", startDate: "", endDate: "" });
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!input.code.trim()) nextErrors.code = "Kode wajib diisi.";
    if (!input.name.trim()) nextErrors.name = "Nama periode wajib diisi.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) nextErrors.startDate = "Tanggal mulai wajib dipilih.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.endDate)) nextErrors.endDate = "Tanggal selesai wajib dipilih.";
    if (!nextErrors.startDate && !nextErrors.endDate && input.endDate < input.startDate) nextErrors.endDate = "Tanggal selesai harus setelah tanggal mulai.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setMessage("");
    const result = await createAcademicTermAction(input);
    if (!result.success) {
      setMessage(result.message ?? "Term gagal dibuat.");
      return;
    }
    const term = result.term as { id?: string } | null;
    if (term?.id) router.push(`/rapor/${term.id}`);
    else setMessage("Term berhasil dibuat, tetapi tautan workspace belum tersedia.");
  }

  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-lg bg-primary px-4 py-2.5 text-center font-medium text-primary-foreground">Tambah Tahun Ajaran</summary>
      <form onSubmit={submit} className="absolute right-0 z-10 mt-2 grid w-[min(90vw,28rem)] gap-3 rounded-2xl border border-border bg-card p-5 shadow-xl">
        <h2 className="font-semibold">Tahun ajaran / semester baru</h2>
        <label className="text-sm">Kode<input required maxLength={40} placeholder="Mis. 2026-GANJIL" value={input.code} onChange={(event) => setInput({ ...input, code: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" />{errors.code && <span className="text-xs text-error">{errors.code}</span>}</label>
        <label className="text-sm">Nama periode<input required maxLength={120} value={input.name} onChange={(event) => setInput({ ...input, name: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" />{errors.name && <span className="text-xs text-error">{errors.name}</span>}</label>
        <label className="text-sm">Tanggal mulai (WIB)<input required type="date" value={input.startDate} onChange={(event) => setInput({ ...input, startDate: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" />{errors.startDate && <span className="text-xs text-error">{errors.startDate}</span>}</label>
        <label className="text-sm">Tanggal selesai (WIB)<input required type="date" value={input.endDate} onChange={(event) => setInput({ ...input, endDate: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" />{errors.endDate && <span className="text-xs text-error">{errors.endDate}</span>}</label>
        <button type="submit" className="rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground">Simpan dan buka workspace</button>
        {message && <p role="status" aria-live="polite" className="text-sm text-error">{message}</p>}
      </form>
    </details>
  );
}
