"use client";

import * as React from "react";
import { submitExceptionAction } from "@/modules/attendance/actions";
import { Modal } from "@/components/ui/modal";
import { getTodayWib } from "@/lib/prayer/client-cache";

interface QuickLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function QuickLeaveModal({ isOpen, onClose, onSubmitted }: QuickLeaveModalProps) {
  const today = getTodayWib();
  const [type, setType] = React.useState<"excused" | "sick">("excused");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) {
      setError(null);
      setSuccess(null);
      setReason("");
    }
  }, [isOpen]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) {
      setError("Keterangan singkat wajib diisi.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    const result = await submitExceptionAction(today, today, type, reason);
    setIsSubmitting(false);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setSuccess(result.message);
    onSubmitted?.();
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Ajukan Izin / Sakit">
      {success ? (
        <div className="space-y-4 py-3 text-center">
          <span className="material-symbols-outlined text-4xl text-success" aria-hidden="true">check_circle</span>
          <p className="text-sm text-on-surface">{success}</p>
          <button type="button" onClick={onClose} className="h-10 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary">Tutup</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && <div role="alert" className="rounded-lg border border-error/30 bg-error-container/30 p-3 text-sm text-error">{error}</div>}
          <div>
            <label htmlFor="quick-leave-type" className="mb-1 block text-xs font-semibold text-on-surface">Jenis</label>
            <select id="quick-leave-type" value={type} onChange={(event) => setType(event.target.value as "excused" | "sick")} className="h-11 w-full rounded-lg border border-border bg-surface-container-low px-3 text-sm text-on-surface">
              <option value="excused">Izin</option>
              <option value="sick">Sakit</option>
            </select>
          </div>
          <div>
            <label htmlFor="quick-leave-reason" className="mb-1 block text-xs font-semibold text-on-surface">Keterangan singkat</label>
            <textarea id="quick-leave-reason" required rows={3} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} className="w-full resize-none rounded-lg border border-border bg-surface-container-low p-3 text-sm text-on-surface" placeholder="Contoh: Periksa kesehatan di klinik" />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="h-10 flex-1 rounded-lg border border-border text-sm font-semibold text-on-surface">Batal</button>
            <button type="submit" disabled={isSubmitting} className="h-10 flex-1 rounded-lg bg-primary text-sm font-semibold text-on-primary disabled:opacity-50">{isSubmitting ? "Mengirim…" : "Ajukan"}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
