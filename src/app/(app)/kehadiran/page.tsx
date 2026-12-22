"use client";

import * as React from "react";
import {
  checkInAttendanceAction,
  submitCorrectionAction,
  submitExceptionAction,
} from "@/modules/attendance/actions";
import { AttendanceRecordItem } from "@/modules/attendance/types";
import { getAttendanceStatusPresentation } from "@/modules/attendance/labels";
import { getAttendanceBundleAction } from "@/modules/performance/attendance-action";
import { useIdentity } from "@/components/auth/identity-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cacheKeys, invalidateAttendance } from "@/lib/cache-keys";
import { LiveClock } from "@/components/ui/live-clock";
import { Illustration } from "@/components/ui/illustration";
import { Modal } from "@/components/ui/modal";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";

export default function KehadiranPage() {
  const { user } = useIdentity();
  // Live server clock
  const [currentDateFormatted, setCurrentDateFormatted] = React.useState("");
  const [checkedIn, setCheckedIn] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [checkedInTime, setCheckedInTime] = React.useState("");
  const [checkedInClassification, setCheckedInClassification] = React.useState<string | null>(null);
  const [checkinError, setCheckinError] = React.useState<string | null>(null);

  // CACHE-01 Batch 2: both reads are Server Actions behind a session-scoped key, so another
  // account or a different active role can never be handed these rows (D3).
  const queryClient = useQueryClient();
  const attendanceBundleQuery = useQuery({ queryKey: cacheKeys.attendanceBundle(user), queryFn: getAttendanceBundleAction });
  const serverCheckedIn = attendanceBundleQuery.data?.todayStatus?.checked_in === true;
  const serverCheckinAt = attendanceBundleQuery.data?.todayStatus?.checked_in_at;
  const serverClassification = attendanceBundleQuery.data?.todayStatus?.classification;
  const serverLateWindow = attendanceBundleQuery.data?.todayStatus?.late_window === true;
  const isCheckedInToday = checkedIn || serverCheckedIn;
  const checkedInStatus = serverCheckedIn ? serverClassification : checkedInClassification;
  const checkedInStatusPresentation = getAttendanceStatusPresentation(checkedInStatus || "unknown");
  const displayCheckedInTime = serverCheckedIn && serverCheckinAt
    ? `${new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
        hourCycle: "h23",
      }).format(new Date(serverCheckinAt))} WIB`
    : checkedInTime;
  const historyItems = React.useMemo<AttendanceRecordItem[]>(() => attendanceBundleQuery.data?.history ?? [], [attendanceBundleQuery.data?.history]);
  const policy = attendanceBundleQuery.data?.policy ?? null;
  const loadError = attendanceBundleQuery.error?.message || null;
  // Filter/sort state for attendance history (UX-08)
  const [attFilter, setAttFilter] = React.useState<"all" | "on_time" | "grace" | "late" | "no_checkin" | "excused">("all");
  const [attSort, setAttSort] = React.useState<"desc" | "asc">("desc");
  // Pagination
  const [attPage, setAttPage] = React.useState(1);
  const ATT_PAGE_SIZE = 10;

  const filteredHistory = React.useMemo(() => {
    const items = attFilter === "all"
      ? historyItems
      : historyItems.filter((i) => attFilter === "excused"
        ? ["excused", "approved_leave", "sick"].includes(i.classification)
        : i.classification === attFilter);
    const sorted = attSort === "asc" ? [...items].reverse() : items;
    return sorted;
  }, [historyItems, attFilter, attSort]);

  const pagedHistory = filteredHistory.slice(0, attPage * ATT_PAGE_SIZE);
  const hasMore = filteredHistory.length > pagedHistory.length;
  const attendanceColumns: ColumnDef<AttendanceRecordItem>[] = [
    { accessorKey: "dateFormatted", header: "Tanggal" },
    { accessorKey: "timeStr", header: "Waktu" },
    {
      accessorKey: "classification",
      header: "Klasifikasi",
      cell: ({ row }) => getAttendanceStatusPresentation(row.original.classification).label,
    },
    { accessorKey: "sessionTitle", header: "Agenda", cell: ({ row }) => row.original.sessionTitle || "—" },
  ];

  React.useEffect(() => {
    const now = new Date();
    const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
    setExceptionDateFrom(todayIso);
    setExceptionDateTo(todayIso);
    setCurrentDateFormatted(
      now.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    );
  }, []);

  // Correction Modal State
  const [isCorrectionOpen, setIsCorrectionOpen] = React.useState(false);
  const [selectedHistoryItem, setSelectedHistoryItem] = React.useState<AttendanceRecordItem | null>(null);
  const [correctionReason, setCorrectionReason] = React.useState("other");
  const [correctionNotes, setCorrectionNotes] = React.useState("");
  const [correctionSuccessMsg, setCorrectionSuccessMsg] = React.useState("");
  const [correctionError, setCorrectionError] = React.useState<string | null>(null);
  const [isSubmittingCorrection, setIsSubmittingCorrection] = React.useState(false);

  // Exception / Leave Modal State
  const [isExceptionOpen, setIsExceptionOpen] = React.useState(false);
  const [exceptionType, setExceptionType] = React.useState("sick");
  const [exceptionReason, setExceptionReason] = React.useState("");
  const [exceptionDateFrom, setExceptionDateFrom] = React.useState("");
  const [exceptionDateTo, setExceptionDateTo] = React.useState("");
  const [exceptionSuccessMsg, setExceptionSuccessMsg] = React.useState("");
  const [exceptionError, setExceptionError] = React.useState<string | null>(null);
  const [isSubmittingException, setIsSubmittingException] = React.useState(false);

  // CACHE-01 Batch 2: the Server Action stays the only writer (auth.uid(), the WIB date and the
  // audit row are decided in the database). These mutations own the local submitting flags and the
  // cache reset that follows a committed write, which replaces the old historyQuery.refresh().
  const checkInMutation = useMutation({
    mutationFn: () => checkInAttendanceAction(),
    onMutate: () => {
      setCheckinError(null);
      setIsProcessing(true);
    },
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.message || "Gagal mencatat presensi.");
        setCheckinError(res.message || "Gagal mencatat presensi. Silakan coba lagi.");
        return;
      }
      toast.success("Presensi berhasil dicatat.");
      setCheckedIn(true);
      setCheckedInTime(res.timeStr);
      setCheckedInClassification(res.classification);
      void invalidateAttendance(queryClient, user);
    },
    onError: () => setCheckinError("Terjadi kesalahan saat mencatat presensi. Silakan coba lagi."),
    onSettled: () => setIsProcessing(false),
  });

  const handleCheckin = () => {
    if (isProcessing) return;
    checkInMutation.mutate();
  };

  const openCorrectionDialog = (item: AttendanceRecordItem) => {
    setSelectedHistoryItem(item);
    setCorrectionNotes("");
    setCorrectionSuccessMsg("");
    setCorrectionError(null);
    setIsCorrectionOpen(true);
  };

  const correctionMutation = useMutation({
    mutationFn: (item: AttendanceRecordItem) =>
      submitCorrectionAction({
        attendanceDate: item.dateStr,
        recordedTime: item.timeStr,
        reasonCategory: correctionReason,
        notes: correctionNotes,
      }),
    onMutate: () => {
      setIsSubmittingCorrection(true);
      setCorrectionError(null);
    },
    onSuccess: (res) => {
      if (!res.success) {
        setCorrectionError(res.message || "Gagal mengirim koreksi presensi. Silakan coba lagi.");
        return;
      }
      setCorrectionSuccessMsg(res.message);
      void invalidateAttendance(queryClient, user);
      setTimeout(() => {
        setIsCorrectionOpen(false);
        setCorrectionSuccessMsg("");
      }, 1400);
    },
    onError: () => setCorrectionError("Terjadi kesalahan saat mengirim koreksi. Silakan coba lagi."),
    onSettled: () => setIsSubmittingCorrection(false),
  });

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHistoryItem || isSubmittingCorrection) return;
    correctionMutation.mutate(selectedHistoryItem);
  };

  const exceptionMutation = useMutation({
    mutationFn: () =>
      submitExceptionAction(exceptionDateFrom, exceptionDateTo, exceptionType, exceptionReason),
    onMutate: () => {
      setIsSubmittingException(true);
      setExceptionError(null);
    },
    onSuccess: (res) => {
      if (!res.success) {
        setExceptionError(res.message || "Gagal mengirim permohonan izin / sakit. Silakan coba lagi.");
        return;
      }
      setExceptionSuccessMsg(res.message);
      void invalidateAttendance(queryClient, user);
      setTimeout(() => {
        setIsExceptionOpen(false);
        setExceptionSuccessMsg("");
        setExceptionReason("");
      }, 1400);
    },
    onError: () => setExceptionError("Terjadi kesalahan saat mengirim permohonan. Silakan coba lagi."),
    onSettled: () => setIsSubmittingException(false),
  });

  const handleExceptionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingException) return;
    exceptionMutation.mutate();
  };

  return (
    <div className="flex flex-col w-full pb-10 max-w-7xl mx-auto space-y-4">
      {loadError && <div className="rounded-[14px] border border-error/30 bg-error-container/30 p-3 text-sm text-error" role="alert">{loadError}. Muat ulang halaman untuk mencoba lagi.</div>}
      {/* 1. Operational Time & Verified Server Sync Banner */}
      <div className="w-full rounded-[14px] bg-card p-4 sm:p-5 shadow-panel space-y-3 border border-border">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="inline-flex flex-shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-success" />
            </span>
            <span className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-1 font-semibold">
              Server Presensi Terverifikasi
              <span className="material-symbols-outlined text-[15px] text-primary">
                verified
              </span>
            </span>
          </div>
          <span className="font-mono text-[12px] text-muted-foreground bg-surface-container px-2.5 py-0.5 rounded-full font-medium">
            WIB
          </span>
        </div>

        <div className="flex items-baseline justify-between pt-1">
          <div>
            <p className="font-body-sm text-body-sm text-muted-foreground">
              Waktu Resmi Operasional
            </p>
            <p className="font-mono text-[30px] md:text-[34px] font-bold tracking-tight text-primary leading-none mt-1">
              <LiveClock format="time-seconds" />{" "}
              <span className="font-body-sm text-body-sm font-normal text-muted-foreground">
                WIB
              </span>
            </p>
          </div>
          <div className="text-right">
            <p className="font-label-md text-label-md text-on-surface font-semibold">
              {currentDateFormatted || "Memuat..."}
            </p>
            <span className="inline-block mt-0.5 font-label-sm text-[11px] text-primary bg-accent px-2.5 py-0.5 rounded-md font-semibold">
              {policy ? policy.name : "Belum Diatur Admin"}
            </span>
          </div>
        </div>

        <div className="bg-surface-container-low rounded-[14px] p-3 text-on-surface space-y-1.5 border border-border/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[18px]">
                info
              </span>
              <span className="font-label-sm text-label-sm text-on-surface font-semibold">
                Aturan Kebijakan Presensi
              </span>
            </div>
            {!policy && (
              <span className="text-[11px] font-mono text-error font-semibold bg-error-container/40 px-2 py-0.5 rounded">
                Jam Belum Dikonfigurasi
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center pt-1">
            <div className="rounded-[14px] bg-card p-2.5 shadow-xs border border-border/40">
              <p className="font-label-sm text-[11px] text-success font-semibold flex items-center justify-center gap-1">
                <span className="material-symbols-outlined text-[14px]">check_circle</span>
                Tepat
              </p>
              <p className="font-mono text-[13px] text-on-surface mt-0.5 font-bold">
                {policy ? `≤ ${policy.attendanceCutoffTime}` : "--:--"}
              </p>
            </div>
            <div className="rounded-[14px] bg-card p-2.5 shadow-xs border border-border/40">
              <p className="font-label-sm text-[11px] text-tertiary font-semibold flex items-center justify-center gap-1">
                <span className="material-symbols-outlined text-[14px]">timelapse</span>
                Toleransi
              </p>
              <p className="font-mono text-[13px] text-on-surface mt-0.5 font-bold">
                {policy
                  ? `${policy.attendanceCutoffTime}–${policy.attendanceGraceCutoffTime}`
                  : "--:--"}
              </p>
            </div>
            <div className="rounded-[14px] bg-card p-2.5 shadow-xs border border-border/40">
              <p className="font-label-sm text-[11px] text-tertiary font-semibold flex items-center justify-center gap-1">
                <span className="material-symbols-outlined text-[14px]">warning</span>
                Terlambat
              </p>
              <p className="font-mono text-[13px] text-on-surface mt-0.5 font-bold">
                {policy ? `> ${policy.attendanceGraceCutoffTime}` : "--:--"}
              </p>
            </div>
          </div>
          {!policy && (
            <p className="text-[11px] text-muted-foreground text-center pt-0.5 italic">
              Jam operasional resmi belum ditetapkan oleh Admin tertinggi.
            </p>
          )}
        </div>
      </div>

      {/* Responsive 2-Column Grid on Desktop (≥ 1024px) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* COLUMN LEFT: Check-in CTA Card & Monthly Visual Strip */}
        <div className="space-y-4">
          {/* 2. Primary Check-in Interactive Tactile Card */}
          <div className="w-full rounded-[14px] bg-card p-4 sm:p-5 shadow-panel space-y-4 border border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[22px]">
                  touch_app
                </span>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Presensi Mandiri Hari Ini
                </h2>
              </div>
              <span className="font-label-sm text-label-sm text-primary font-semibold bg-accent px-2.5 py-1 rounded-full">
                {isCheckedInToday ? "Terkunci" : serverLateWindow ? "Terlambat" : "Siap Dicatat"}
              </span>
            </div>

            {/* Interactive Tactile Button with Ripple & State */}
            <div className="relative">
              {isCheckedInToday ? (
                <div className="rounded-[14px] bg-surface-container-low p-4 text-success border border-success/30 flex items-center gap-3.5">
                  <Illustration
                    src="/illustrations/undraw_done_erdp.svg"
                    alt="Presensi Berhasil"
                    width={70}
                    height={55}
                    className="shrink-0 max-h-[55px]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-headline-sm text-[16px] font-bold leading-tight text-on-surface">
                      Sudah Presensi Hari Ini — Reset 00:00
                    </p>
                    <p className="font-body-sm text-[12px] sm:text-[13px] text-muted-foreground mt-0.5">
                      {displayCheckedInTime} • Status: <span className={`font-semibold ${checkedInStatusPresentation.iconClass}`}>{checkedInStatusPresentation.label}</span> (Tervalidasi Server)
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  className={`w-full min-h-[64px] ${serverLateWindow ? "bg-error hover:bg-error/90 active:bg-error/90" : "bg-primary hover:bg-primary/90 active:bg-primary/90"} text-primary-foreground rounded-full flex items-center justify-center gap-3 shadow-sm transition-all p-4 select-none relative overflow-hidden group disabled:opacity-80`}
                  id="btn-checkin"
                  onClick={handleCheckin}
                  disabled={isProcessing || isCheckedInToday}
                  type="button"
                >
                  {isProcessing ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-[26px]">
                        progress_activity
                      </span>
                      <div className="text-left">
                        <p className="font-headline-sm text-headline-sm text-on-primary leading-tight font-semibold">
                          Menghubungkan ke Server...
                        </p>
                        <p className="font-body-sm text-body-sm text-primary-foreground/85 leading-none mt-0.5">
                          Memverifikasi jam resmi WIB
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[28px] group-active:rotate-12 transition-transform">
                        how_to_reg
                      </span>
                      <div className="text-left">
                        <p className="font-headline-sm text-headline-sm text-on-primary leading-tight font-semibold">
                          {serverLateWindow ? "Presensi Terlambat (> 08:15)" : "Presensi Masuk"}
                        </p>
                        <p className="font-body-sm text-body-sm text-primary-foreground/85 leading-none mt-0.5">
                          Sinkronisasi 1 ketuk ke basis data pondok
                        </p>
                      </div>
                    </>
                  )}
                </button>
              )}
            </div>

            {checkinError ? (
              <div
                role="alert"
                className="rounded-[14px] border border-error/30 bg-error-container/30 p-3 text-sm text-error flex items-start gap-2"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span>{checkinError}</span>
              </div>
            ) : null}

            <div className="flex items-start gap-2 rounded-[14px] bg-surface-container-low p-3 border border-border/40">
              <span className="material-symbols-outlined text-primary text-[18px] flex-shrink-0 mt-0.5">
                verified_user
              </span>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Presensi tervalidasi menggunakan jam server resmi (WIB). Tidak mewajibkan akses GPS maupun foto biometrik berulang.
              </p>
            </div>

            {/* Quick Preview of Prior Active Record */}
            <div className="pt-1 flex items-center justify-between rounded-[14px] bg-surface-container/40 p-3 border border-border/30">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-primary flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">history</span>
                </span>
                <div>
                  <p className="font-body-sm text-[12px] text-muted-foreground">Catatan Terakhir</p>
                  <p className="font-label-md text-label-md text-on-surface font-semibold">
                    {historyItems[0]
                      ? `${historyItems[0].dateFormatted} • ${historyItems[0].timeStr}`
                      : "Belum ada presensi tercatat"}
                  </p>
                </div>
              </div>
              {historyItems[0] && (
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label-sm text-label-sm font-semibold ${getAttendanceStatusPresentation(historyItems[0].classification).badgeClass}`}>
                  <span className={`material-symbols-outlined text-[14px] ${getAttendanceStatusPresentation(historyItems[0].classification).iconClass}`}>
                    {getAttendanceStatusPresentation(historyItems[0].classification).icon}
                  </span>
                  {getAttendanceStatusPresentation(historyItems[0].classification).label}
                </span>
              )}
            </div>
          </div>

          {/* 3. Monthly Attendance Calendar & Visual Strip (ATT-005) */}
          <div className="w-full rounded-[14px] bg-card p-4 sm:p-5 shadow-panel space-y-4 border border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">
                  calendar_month
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Ringkasan Kehadiran
                </h3>
              </div>
              <div className="flex items-center gap-1 bg-surface-container-low px-2.5 py-1 rounded-lg border border-border/40">
                <span className="font-label-sm text-label-sm text-on-surface font-semibold">
                  30 record terakhir
                </span>
              </div>
            </div>

            {/* Visual Strip: Current Week */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-sm text-[12px] text-muted-foreground">
                  Pekan Berjalan
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((dayName) => {
                  return (
                    <div
                      key={dayName}
                      className="flex flex-col items-center rounded-[14px] bg-surface-container-low p-2 border border-border/30"
                    >
                      <span className="font-label-sm text-[11px] text-muted-foreground">
                        {dayName}
                      </span>
                      <span className="font-label-md text-label-md text-on-surface font-semibold my-0.5">
                        -
                      </span>
                      <span className="material-symbols-outlined text-[16px] text-muted-foreground">
                        remove
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Stats Summary Cards (3 Columns) — dihitung dari 30 record terakhir */}
            <p className="text-[11px] text-muted-foreground pt-1">
              Dihitung dari 30 record presensi terakhir, bukan bulan kalender berjalan.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="rounded-[14px] bg-surface-container-low p-3 flex flex-col items-center text-center border border-border/30">
                <span className="material-symbols-outlined text-success text-[20px] mb-1">
                  check_circle
                </span>
                <span className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  {historyItems.filter((i) => i.classification === "on_time").length}
                </span>
                <span className="font-label-sm text-[11px] text-muted-foreground mt-0.5">
                  Tepat Waktu
                </span>
              </div>
              <div className="rounded-[14px] bg-surface-container-low p-3 flex flex-col items-center text-center border border-border/30">
                <span className="material-symbols-outlined text-error text-[20px] mb-1">
                  warning
                </span>
                <span className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  {historyItems.filter((i) => i.classification === "late").length}
                </span>
                <span className="font-label-sm text-[11px] text-muted-foreground mt-0.5">
                  Terlambat
                </span>
              </div>
              <div className="rounded-[14px] bg-surface-container-low p-3 flex flex-col items-center text-center border border-border/30">
                <span className="material-symbols-outlined text-tertiary text-[20px] mb-1">
                  timelapse
                </span>
                <span className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  {historyItems.filter((i) => i.classification === "grace").length}
                </span>
                <span className="font-label-sm text-[11px] text-muted-foreground mt-0.5">
                  Toleransi
                </span>
              </div>
              <div className="rounded-[14px] bg-surface-container-low p-3 flex flex-col items-center text-center border border-border/30">
                <span className="material-symbols-outlined text-accent-foreground text-[20px] mb-1">
                  event_busy
                </span>
                <span className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  {historyItems.filter((i) => ["excused", "approved_leave", "sick"].includes(i.classification)).length}
                </span>
                <span className="font-label-sm text-[11px] text-muted-foreground mt-0.5">
                  Izin / Sakit
                </span>
              </div>
              <div className="rounded-[14px] bg-surface-container-low p-3 flex flex-col items-center text-center border border-border/30">
                <span className="material-symbols-outlined text-error text-[20px] mb-1">
                  event_busy
                </span>
                <span className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  {historyItems.filter((i) => i.classification === "no_checkin").length}
                </span>
                <span className="font-label-sm text-[11px] text-muted-foreground mt-0.5">
                  Belum Presensi
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* COLUMN RIGHT: Attendance History & Correction Flow (ATT-007) */}
        <div className="space-y-4">
          <div className="w-full rounded-[14px] bg-card p-4 sm:p-5 shadow-xs space-y-3.5 border border-border">
            <div className="flex items-center justify-between pb-1 border-b border-border/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">
                  manage_search
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Riwayat Presensi Terbaru
                </h3>
              </div>
            </div>

            {/* Filter & Sort controls (UX-08) */}
            <div className="flex items-center gap-2 flex-wrap pb-1">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {([
                  { id: "all", label: "Semua" },
                  { id: "on_time", label: "Tepat Waktu" },
                  { id: "grace", label: "Toleransi" },
                  { id: "late", label: "Terlambat" },
                  { id: "no_checkin", label: "Belum Presensi" },
                  { id: "excused", label: "Izin / Sakit" },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => { setAttFilter(f.id); setAttPage(1); }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all ${
                      attFilter === f.id
                        ? "bg-primary text-on-primary"
                        : "bg-surface-container text-on-surface hover:bg-accent"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAttSort((s) => s === "desc" ? "asc" : "desc")}
                aria-label={attSort === "desc" ? "Urutkan terlama dulu" : "Urutkan terbaru dulu"}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container text-on-surface hover:bg-accent text-[11px] font-medium"
              >
                <span className="material-symbols-outlined text-[13px]">
                  {attSort === "desc" ? "arrow_downward" : "arrow_upward"}
                </span>
                {attSort === "desc" ? "Terbaru" : "Terlama"}
              </button>
            </div>

            {/* History Records List */}
            <DataTable columns={attendanceColumns} data={filteredHistory} searchPlaceholder="Cari riwayat presensi..." emptyMessage="Belum ada riwayat presensi." />
            <div className="space-y-2.5">
              {historyItems.length === 0 ? (
                <div className="rounded-[14px] bg-surface-container-low p-8 text-center border border-dashed border-border text-muted-foreground space-y-1">
                  <span className="material-symbols-outlined text-[32px] text-muted-foreground">event_busy</span>
                  <p className="font-label-md text-on-surface text-[13px]">Belum ada riwayat presensi tercatat</p>
                  <p className="text-[11px] text-muted-foreground">Lakukan check-in presensi di atas untuk mulai mencatat riwayat.</p>
                </div>
              ) : pagedHistory.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">Tidak ada data untuk filter ini.</p>
              ) : (
                pagedHistory.map((item) => {
                  const status = getAttendanceStatusPresentation(item.classification);
                  return (
                <div
                  key={item.id}
                  className="rounded-[14px] bg-surface-container-low p-3.5 space-y-2 border border-border/40 transition-all hover:border-primary/30"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-label-md text-label-md font-semibold text-on-surface">
                        {item.dateFormatted}
                      </p>
                      <p className="font-mono text-[12px] text-muted-foreground">
                        Tercatat: {item.timeStr}
                      </p>
                    </div>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label-sm text-label-sm font-semibold ${status.badgeClass}`}>
                        <span className={`material-symbols-outlined text-[13px] ${status.iconClass}`}>
                          {status.icon}
                        </span>
                        {status.label}
                      </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="font-body-sm text-[12px] text-muted-foreground">
                      {item.sessionTitle} {item.notes ? `• ${item.notes}` : ""}
                    </span>
                    {item.canCorrect && (
                      <button
                        className="font-label-sm text-[12px] text-primary hover:text-primary-container font-semibold flex items-center gap-0.5 transition-colors"
                        onClick={() => openCorrectionDialog(item)}
                        type="button"
                      >
                        <span>Ajukan Koreksi</span>
                        <span className="material-symbols-outlined text-[14px]">
                          arrow_forward
                        </span>
                      </button>
                    )}
                  </div>
                </div>
                  );
                })
              )}
            </div>

            {/* Secondary Exception / Leave Application Button */}
            <div className="pt-2">
              <button
                className="w-full min-h-[48px] bg-secondary-container text-on-secondary-container hover:bg-secondary-fixed rounded-full flex items-center justify-center gap-2 p-3 active:scale-[0.99] transition-all font-label-md text-label-md font-semibold border border-border/50"
                onClick={() => { setExceptionError(null); setExceptionSuccessMsg(""); setIsExceptionOpen(true); }}
                type="button"
              >
                <span className="material-symbols-outlined text-[20px]">edit_note</span>
                <span>Ajukan Keterangan Izin / Sakit</span>
              </button>
            </div>
            {/* Load more pagination */}
            {hasMore && (
              <button
                type="button"
                onClick={() => setAttPage((p) => p + 1)}
                aria-label="Muat lebih banyak riwayat presensi"
                  className="w-full h-10 rounded-[14px] bg-surface-container text-on-surface text-xs font-semibold hover:bg-accent transition-colors"
              >
                Muat lebih banyak riwayat
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MODAL 1: Correction Modal Dialog (ATT-007) */}
      {isCorrectionOpen && selectedHistoryItem && (
        <Modal isOpen onClose={() => setIsCorrectionOpen(false)} title="Formulir Koreksi Presensi" backdropClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 animate-in fade-in duration-200" className="w-full max-w-lg rounded-t-[14px] sm:rounded-[14px] bg-card p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto border border-border">
            <div className="w-12 h-1.5 bg-muted rounded-full mx-auto sm:hidden mb-1" />
            <div className="flex items-center justify-between pb-2 border-b border-border/40">
              <div>
                <h4 className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  Formulir Koreksi Presensi
                </h4>
                <p className="font-body-sm text-[13px] text-muted-foreground">
                  Riwayat: {selectedHistoryItem.dateFormatted} ({selectedHistoryItem.timeStr})
                </p>
              </div>
              <button
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface hover:bg-muted"
                onClick={() => setIsCorrectionOpen(false)}
                type="button"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {correctionSuccessMsg ? (
              <div className="py-6 text-center text-success flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[36px]">check_circle</span>
                <p className="font-label-md text-label-md">{correctionSuccessMsg}</p>
              </div>
            ) : (
              <form onSubmit={handleCorrectionSubmit} className="space-y-3.5">
                {correctionError && (
                  <div role="alert" className="rounded-[14px] border border-error/30 bg-error-container/30 p-3 text-sm text-error">
                    {correctionError}
                  </div>
                )}
                <div>
                  <label htmlFor="correction-reason" className="block font-label-sm text-label-sm font-semibold text-on-surface mb-1">
                    Alasan Penyesuaian
                  </label>
                  <select
                    id="correction-reason"
                    className="w-full h-12 rounded-[14px] bg-surface-container px-3 text-on-surface font-body-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary border border-border"
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                  >
                    <option value="wrong_time">
                      Piket Dapur / Operasional Kebersihan
                    </option>
                    <option value="missed_checkin">
                      Tugas Luar / Pengawalan Pengasuh
                    </option>
                    <option value="system_error">
                      Antrian Masuk Asrama / Gangguan Sinyal
                    </option>
                    <option value="other">
                      Lainnya (Perlu Disposisi Ustadz)
                    </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="correction-notes" className="block font-label-sm text-label-sm font-semibold text-on-surface mb-1">
                    Catatan Tambahan (Opsional)
                  </label>
                  <textarea
                    id="correction-notes"
                    className="w-full rounded-[14px] bg-surface-container p-3 text-on-surface font-body-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary resize-none border border-border"
                    placeholder="Tulis keterangan untuk verifikator"
                    rows={3}
                    value={correctionNotes}
                    onChange={(e) => setCorrectionNotes(e.target.value)}
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    className="flex-1 h-12 rounded-full bg-surface-container text-on-surface font-label-md text-label-md font-semibold border border-border"
                    onClick={() => setIsCorrectionOpen(false)}
                    type="button"
                  >
                    Batal
                  </button>
                  <button
                    className="flex-1 h-12 rounded-full bg-primary text-primary-foreground font-label-md text-label-md font-semibold shadow-xs disabled:opacity-50 flex items-center justify-center gap-2"
                    type="submit"
                    disabled={isSubmittingCorrection}
                  >
                    {isSubmittingCorrection && <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />}
                    {isSubmittingCorrection ? "Mengirim..." : "Kirim Pengajuan"}
                  </button>
                </div>
              </form>
            )}
        </Modal>
      )}

      {/* MODAL 2: Sickness / Leave Exception Modal */}
      {isExceptionOpen && (
        <Modal isOpen onClose={() => setIsExceptionOpen(false)} title="Permohonan Izin / Sakit" backdropClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 animate-in fade-in duration-200" className="w-full max-w-lg rounded-t-[14px] sm:rounded-[14px] bg-card p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto border border-border">
            <div className="w-12 h-1.5 bg-muted rounded-full mx-auto sm:hidden mb-1" />
            <div className="flex items-center justify-between pb-2 border-b border-border/40">
              <div>
                <h4 className="font-headline-sm text-headline-sm font-bold text-on-surface">
                  Permohonan Izin / Sakit
                </h4>
                <p className="font-body-sm text-[13px] text-muted-foreground">
                  Dispensasi ketidakhadiran resmi santri
                </p>
              </div>
              <button
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface hover:bg-muted"
                onClick={() => setIsExceptionOpen(false)}
                type="button"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {exceptionSuccessMsg ? (
              <div className="py-6 text-center text-success flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[36px]">check_circle</span>
                <p className="font-label-md text-label-md">{exceptionSuccessMsg}</p>
              </div>
            ) : (
              <form onSubmit={handleExceptionSubmit} className="space-y-3.5">
                {exceptionError && (
                  <div role="alert" className="rounded-[14px] border border-error/30 bg-error-container/30 p-3 text-sm text-error">
                    {exceptionError}
                  </div>
                )}
                <div>
                  <label htmlFor="exception-date-from" className="block font-label-sm text-label-sm font-semibold text-on-surface mb-1">
                    Rentang Tanggal
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      id="exception-date-from"
                      type="date"
                      required
                      aria-label="Tanggal mulai izin"
                      value={exceptionDateFrom}
                      onChange={(e) => setExceptionDateFrom(e.target.value)}
                      className="h-12 rounded-[14px] bg-surface-container px-3 text-on-surface font-body-md text-[15px] border border-border"
                    />
                    <input
                      id="exception-date-to"
                      type="date"
                      required
                      aria-label="Tanggal selesai izin"
                      min={exceptionDateFrom || undefined}
                      value={exceptionDateTo}
                      onChange={(e) => setExceptionDateTo(e.target.value)}
                      className="h-12 rounded-[14px] bg-surface-container px-3 text-on-surface font-body-md text-[15px] border border-border"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="exception-type" className="block font-label-sm text-label-sm font-semibold text-on-surface mb-1">
                    Jenis Keterangan
                  </label>
                  <select
                    id="exception-type"
                    className="w-full h-12 rounded-[14px] bg-surface-container px-3 text-on-surface font-body-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary border border-border"
                    value={exceptionType}
                    onChange={(e) => setExceptionType(e.target.value)}
                  >
                    <option value="sick">Sakit (Disertai Surat / Istirahat)</option>
                    <option value="excused">Izin Keperluan Keluarga / Santri</option>
                    <option value="duty">Tugas Operasional / Dinas Pondok</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="exception-reason" className="block font-label-sm text-label-sm font-semibold text-on-surface mb-1">
                    Alasan Lengkap
                  </label>
                  <textarea
                    id="exception-reason"
                    required
                    className="w-full rounded-[14px] bg-surface-container p-3 text-on-surface font-body-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary resize-none border border-border"
                    placeholder="Tulis alasan izin atau sakit"
                    rows={3}
                    value={exceptionReason}
                    onChange={(e) => setExceptionReason(e.target.value)}
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    className="flex-1 h-12 rounded-full bg-surface-container text-on-surface font-label-md text-label-md font-semibold border border-border"
                    onClick={() => setIsExceptionOpen(false)}
                    type="button"
                  >
                    Batal
                  </button>
                  <button
                    className="flex-1 h-12 rounded-full bg-primary text-primary-foreground font-label-md text-label-md font-semibold shadow-xs disabled:opacity-50 flex items-center justify-center gap-2"
                    type="submit"
                    disabled={isSubmittingException}
                  >
                    {isSubmittingException && <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />}
                    {isSubmittingException ? "Mengirim..." : "Ajukan Keterangan"}
                  </button>
                </div>
              </form>
            )}
        </Modal>
      )}
    </div>
  );
}
