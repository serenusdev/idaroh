import type { AttendanceClassification } from "./types";

/**
 * The effective-attendance layer (attendance_effective.status) is the auditable operational
 * result, so every status the database CHECK allows has to have a label here: the history page
 * drops rows it cannot name, which is how a Sunday could silently disappear from a santri's own
 * riwayat instead of reading "Hari Non-Operasional".
 *
 * Pure display data — deliberately NOT inside the "use server" actions module so it can be
 * unit-tested and reused, exactly like classification.ts.
 */
export const EFFECTIVE_STATUS_LABELS: Record<AttendanceClassification, string> = {
  on_time: "Tepat Waktu",
  grace: "Toleransi",
  late: "Terlambat",
  excused: "Izin Resmi",
  sick: "Sakit",
  duty: "Tugas Luar",
  no_checkin: "Belum Presensi",
  non_operational: "Hari Non-Operasional",
  not_required: "Tidak Wajib Presensi",
};

export function normalizeAttendanceClassification(status: string): AttendanceClassification | null {
  if (status === "approved_leave") return "excused";
  return Object.prototype.hasOwnProperty.call(EFFECTIVE_STATUS_LABELS, status)
    ? status as AttendanceClassification
    : null;
}

export interface AttendanceStatusPresentation {
  label: string;
  icon: string;
  badgeClass: string;
  iconClass: string;
}

const ATTENDANCE_STATUS_PRESENTATIONS: Record<AttendanceClassification | "approved_leave", AttendanceStatusPresentation> = {
  on_time: {
    label: EFFECTIVE_STATUS_LABELS.on_time,
    icon: "check_circle",
    badgeClass: "bg-secondary-container text-on-secondary-container",
    iconClass: "text-success",
  },
  grace: {
    label: EFFECTIVE_STATUS_LABELS.grace,
    icon: "timelapse",
    badgeClass: "bg-surface-container text-on-surface",
    iconClass: "text-tertiary",
  },
  late: {
    label: EFFECTIVE_STATUS_LABELS.late,
    icon: "warning",
    badgeClass: "bg-error-container text-error",
    iconClass: "text-error",
  },
  excused: {
    label: EFFECTIVE_STATUS_LABELS.excused,
    icon: "assignment",
    badgeClass: "bg-accent text-accent-foreground",
    iconClass: "text-accent-foreground",
  },
  approved_leave: {
    label: EFFECTIVE_STATUS_LABELS.excused,
    icon: "assignment",
    badgeClass: "bg-accent text-accent-foreground",
    iconClass: "text-accent-foreground",
  },
  sick: {
    label: EFFECTIVE_STATUS_LABELS.sick,
    icon: "assignment",
    badgeClass: "bg-accent text-accent-foreground",
    iconClass: "text-accent-foreground",
  },
  duty: {
    label: EFFECTIVE_STATUS_LABELS.duty,
    icon: "assignment",
    badgeClass: "bg-surface-container text-on-surface",
    iconClass: "text-tertiary",
  },
  no_checkin: {
    label: EFFECTIVE_STATUS_LABELS.no_checkin,
    icon: "event_busy",
    badgeClass: "bg-error-container text-error",
    iconClass: "text-error",
  },
  non_operational: {
    label: EFFECTIVE_STATUS_LABELS.non_operational,
    icon: "event_busy",
    badgeClass: "bg-surface-container text-on-surface",
    iconClass: "text-tertiary",
  },
  not_required: {
    label: EFFECTIVE_STATUS_LABELS.not_required,
    icon: "event_busy",
    badgeClass: "bg-surface-container text-on-surface",
    iconClass: "text-tertiary",
  },
};

const UNKNOWN_ATTENDANCE_STATUS: AttendanceStatusPresentation = {
  label: "Status Tidak Dikenal",
  icon: "info",
  badgeClass: "bg-surface-container text-on-surface",
  iconClass: "text-muted-foreground",
};

export function getAttendanceStatusPresentation(status: string): AttendanceStatusPresentation {
  return Object.prototype.hasOwnProperty.call(ATTENDANCE_STATUS_PRESENTATIONS, status)
    ? ATTENDANCE_STATUS_PRESENTATIONS[status as keyof typeof ATTENDANCE_STATUS_PRESENTATIONS]
    : UNKNOWN_ATTENDANCE_STATUS;
}

/**
 * A correction asks "the database got my day wrong"; there is nothing to correct on a day nobody
 * was expected to attend, so the non-operational statuses never offer the correction form.
 */
export const CORRECTABLE_STATUSES: readonly AttendanceClassification[] = ["late", "grace", "no_checkin"];
