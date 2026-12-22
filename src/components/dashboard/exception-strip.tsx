"use client";

import * as React from "react";
import Link from "next/link";

interface ExceptionStripProps {
  pendingReports: number;
  lateAttendance: number;
  nearDeadlineTasks?: number;
  canReview?: boolean;
}

export function ExceptionStrip({
  pendingReports,
  lateAttendance,
  nearDeadlineTasks = 0,
  canReview = true,
}: ExceptionStripProps) {
  const hasExceptions = pendingReports > 0 || lateAttendance > 0 || nearDeadlineTasks > 0;

  if (!hasExceptions) {
    return (
      <div className="flex min-h-10 items-center gap-2 rounded-lg border border-success/25 bg-success/5 px-3 py-2 text-xs text-success" role="status">
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">check_circle</span>
        <span>Operasional hari ini terkendali — tidak ada anomali aktif</span>
      </div>
    );
  }

  return (
    <section className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2" aria-label="Anomali operasional aktif">
      <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Perlu perhatian</span>
      {pendingReports > 0 && (
        canReview ? (
          <Link href="/review" className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-tertiary/30 bg-tertiary/10 px-2.5 text-xs font-medium text-tertiary transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">fact_check</span>
            {pendingReports} laporan pending
          </Link>
        ) : (
          <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-tertiary/30 bg-tertiary/10 px-2.5 text-xs font-medium text-tertiary">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">fact_check</span>
            {pendingReports} laporan pending
          </span>
        )
      )}
      {lateAttendance > 0 && (
        <Link href="/kehadiran" className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 text-xs font-medium text-warning transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]">
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">alarm</span>
          {lateAttendance} presensi terlambat
        </Link>
      )}
      {nearDeadlineTasks > 0 && (
        <Link href="/tugas" className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-secondary/30 bg-secondary/10 px-2.5 text-xs font-medium text-secondary transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]">
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">schedule</span>
          {nearDeadlineTasks} tugas mendekati tenggat
        </Link>
      )}
    </section>
  );
}
