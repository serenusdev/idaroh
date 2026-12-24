"use client";

import * as React from "react";
import { createPortal } from "react-dom";

export interface QuickReviewItem { id: string; title: string; authorName?: string; summary?: string; }

export function QuickReviewDrawer({ open, item, onClose, onApprove, onRevise, busy = false }: { open: boolean; item?: QuickReviewItem; onClose: () => void; onApprove: () => void; onRevise: () => void; busy?: boolean }) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key.toLowerCase() === "a" && !busy) onApprove();
      if (event.key.toLowerCase() === "r" && !busy) onRevise();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onApprove, onClose, onRevise, open]);
  if (typeof document === "undefined") return null;
  return createPortal((
    <div className={`fixed inset-0 z-[90] ${open ? "pointer-events-auto" : "pointer-events-none"}`} aria-hidden={!open}>
      <button type="button" aria-label="Tutup review cepat" onClick={onClose} className={`modal-scrim absolute inset-0 backdrop-blur-[2px] transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`} />
      <aside role="dialog" aria-modal="true" aria-label="Review cepat" className={`absolute bottom-0 right-0 top-0 w-full max-w-xl transform overflow-y-auto border-l border-border bg-card p-5 shadow-2xl transition-transform duration-200 ease-out md:bottom-0 md:top-0 ${open ? "translate-x-0" : "translate-x-full"} max-md:top-auto max-md:max-h-[calc(100dvh-1rem)] max-md:rounded-t-2xl max-md:border-l-0 ${open ? "max-md:translate-y-0" : "max-md:translate-y-full"}`}>
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Review cepat</p><h2 className="mt-1 text-lg font-semibold text-on-surface">{item?.title ?? "Pilih item review"}</h2></div><button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><span className="material-symbols-outlined">close</span></button></div>
        {item ? <div className="space-y-5 py-5"><p className="text-sm text-muted-foreground">{item.authorName ?? "Santri"}</p><p className="rounded-xl bg-muted/50 p-4 text-sm text-on-surface">{item.summary ?? "Periksa laporan ini lalu pilih keputusan."}</p><div className="flex gap-3"><button type="button" disabled={busy} onClick={onRevise} className="flex-1 rounded-xl border border-error/40 px-4 py-3 text-sm font-semibold text-error disabled:opacity-50">Revisi <kbd className="ml-1 text-xs">R</kbd></button><button type="button" disabled={busy} onClick={onApprove} className="flex-1 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">Approve <kbd className="ml-1 text-xs">A</kbd></button></div></div> : <p className="py-8 text-sm text-muted-foreground">Tidak ada item yang dipilih.</p>}
      </aside>
    </div>
  ), document.body);
}
