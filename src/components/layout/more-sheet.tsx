"use client";

import * as React from "react";
import Link from "next/link";
import { UserProfile } from "@/lib/auth/types";
import { Avatar } from "@/components/ui/avatar";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cleanupPushNotifications } from "@/lib/notifications";
import { AUDIT_READ_ROLES, holdsRole } from "@/lib/export-policy";
import { IAM_MUTATION_ROLES } from "@/lib/iam-policy";
import { holdsTaskRole, TASK_READ_ROLES } from "@/lib/task-policy";
import {
  AGENDA_MANAGER_ROLES,
  AGENDA_WRITE_ROLES,
  holdsScheduleRole,
} from "@/lib/schedule-policy";
import { hasAnyRole } from "@/lib/auth/role-utils";
import type { WaveModuleNavigationItem } from "./wave-module-navigation";

interface MoreSheetProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  modules: WaveModuleNavigationItem[];
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function MoreSheet({ isOpen, onClose, user, modules }: MoreSheetProps) {
  const router = useRouter();
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = panel?.querySelectorAll<HTMLElement>(FOCUSABLE);
    (focusable && focusable.length > 0 ? focusable[0] : panel)?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previous?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLogout = async () => {
    await cleanupPushNotifications();
    await createClient().auth.signOut();
    onClose();
    router.replace("/login");
    router.refresh();
  };

  // §2 rule 8: evaluated over user.roles[], not only the primary role, so a multi-role
  // account is never left without a link the server would accept.
  const isAdminOrPengurus = holdsScheduleRole(user, AGENDA_MANAGER_ROLES);
  // §3.1: yayasan and pengurus keep the read-only member console; the approval wording below is
  // reserved for the role that can actually decide.
  const canDecideIam = holdsRole(user, IAM_MUTATION_ROLES);
  const canWriteAgenda = holdsScheduleRole(user, AGENDA_WRITE_ROLES);

  // §3.5: every role except super_admin has a task read scope.
  const canViewTasks = holdsTaskRole(user, TASK_READ_ROLES);
  const canManageReportCards = hasAnyRole(user, ["pengurus", "koordinator", "yayasan"]);
  const canManageFeedback = hasAnyRole(user, ["pengurus", "koordinator"]);
  const canUseStudentWorkflows = hasAnyRole(user, ["santri", "pengurus", "koordinator"]);
  const canViewOperationalAnalytics = hasAnyRole(user, ["pengurus", "yayasan", "koordinator"]);
  const isGuardian = hasAnyRole(user, ["wali_santri"]);

  if (isGuardian) {
    return (
      <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
        <div className="fixed inset-0 bg-black/40" onClick={onClose} />
        <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Menu wali" tabIndex={-1} className="relative z-10 rounded-t-2xl border-t border-border bg-card p-5 pb-safe">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-3"><Avatar src={user.avatar_url} alt={user.full_name} fallback={user.full_name} size="lg" /><div><h2 className="font-semibold">{user.full_name}</h2><p className="text-xs text-muted-foreground">Wali Santri</p></div></div>
            <button type="button" onClick={onClose} aria-label="Tutup menu" className="h-9 w-9 rounded-md hover:bg-muted"><span className="material-symbols-outlined">close</span></button>
          </div>
          <Link href="/wali" onClick={onClose} className="mt-3 flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-primary hover:bg-muted"><span className="material-symbols-outlined">groups</span>Portal Wali</Link>
          <div className="mt-3 border-t border-border pt-3"><button type="button" onClick={handleLogout} className="flex min-h-10 items-center gap-2 px-3 text-sm text-destructive"><span className="material-symbols-outlined">logout</span>Keluar Akun</button></div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Sheet Content */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu lainnya"
        tabIndex={-1}
        className="relative z-10 w-full bg-card rounded-t-2xl shadow-xl border-t border-border p-5 pb-safe max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200 focus:outline-none"
      >
        <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mb-4" />

        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Avatar
              src={user.avatar_url}
              alt={user.full_name}
              fallback={user.full_name}
              size="lg"
            />
            <div>
              <h4 className="font-headline-sm text-headline-sm text-on-surface">
                {user.full_name}
              </h4>
              <p className="font-body-sm text-[12px] text-muted-foreground">
                {user.email} • {user.team_name || "Santri"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Modules Section */}
        <div className="py-4 space-y-1">
          <p className="font-label-sm text-[11px] uppercase tracking-wider text-muted-foreground px-3 mb-2">
            Modul Operasional
          </p>

          <Link
            href="/settings/profile"
            onClick={onClose}
            className="flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-primary text-[22px]">settings</span>
            <div className="flex-1">
              <span className="font-label-md text-label-md block">Pengaturan Profil</span>
              <span className="font-body-sm text-[11px] text-muted-foreground block">Pengingat presensi dan keamanan akun</span>
            </div>
          </Link>

          {!isAdminOrPengurus && (
            <Link
              href="/kehadiran"
              onClick={onClose}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-primary text-[22px]">how_to_reg</span>
              <div className="flex-1">
                <span className="font-label-md text-label-md block">Kehadiran</span>
                <span className="font-body-sm text-[11px] text-muted-foreground block">Check-in dan riwayat presensi</span>
              </div>
            </Link>
          )}

          {canViewTasks && (
          <Link
            href="/tugas"
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
          >
            <span className="material-symbols-outlined text-primary text-[22px]">
              task_alt
            </span>
            <div className="flex-1">
              <span className="font-label-md text-label-md block">
                Tugas &amp; Proyek
              </span>
              <span className="font-body-sm text-[11px] text-muted-foreground block">
                Koordinasi tugas santri dan tim
              </span>
            </div>
          </Link>
          )}

          <Link
            href="/jadwal"
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
          >
            <span className="material-symbols-outlined text-primary text-[22px]">
              calendar_month
            </span>
            <div className="flex-1">
              <span className="font-label-md text-label-md block">
                Jadwal &amp; Pengumuman
              </span>
              <span className="font-body-sm text-[11px] text-muted-foreground block">
                Agenda kegiatan harian &amp; siaran pondok
              </span>
            </div>
          </Link>

          {canUseStudentWorkflows && <>
            <Link href="/mutabaah" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
              <span className="material-symbols-outlined text-primary text-[22px]">menu_book</span>
              <div className="flex-1"><span className="font-label-md text-label-md block">Mutaba&apos;ah &amp; Halaqah</span><span className="font-body-sm text-[11px] text-muted-foreground block">Catatan ibadah dan setoran Al-Qur&apos;an</span></div>
            </Link>
            <Link href="/tasrih" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
              <span className="material-symbols-outlined text-primary text-[22px]">fact_check</span>
              <div className="flex-1"><span className="font-label-md text-label-md block">E-Tasrih / Gate Pass</span><span className="font-body-sm text-[11px] text-muted-foreground block">Pengajuan dan pemindaian izin keluar</span></div>
            </Link>
          </>}

          {canManageReportCards && <Link href="/rapor" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
            <span className="material-symbols-outlined text-primary text-[22px]">description</span>
            <div className="flex-1"><span className="font-label-md text-label-md block">Rapor Digital</span><span className="font-body-sm text-[11px] text-muted-foreground block">Koreksi rapor dan ringkasan tahfidz</span></div>
          </Link>}

          {canViewOperationalAnalytics && <Link href="/admin/analytics" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
            <span className="material-symbols-outlined text-primary text-[22px]">monitoring</span>
            <div className="flex-1"><span className="font-label-md text-label-md block">Analitik Operasional</span><span className="font-body-sm text-[11px] text-muted-foreground block">Ringkasan; detail sesuai scope izin</span></div>
          </Link>}

          {modules.map((module) => (
            <Link key={module.href} href={module.href} onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
              <span aria-hidden="true" className="material-symbols-outlined text-primary text-[22px]">{module.icon}</span>
              <div className="flex-1"><span className="font-label-md text-label-md block">{module.label}</span><span className="font-body-sm text-[11px] text-muted-foreground block">{module.description}</span></div>
            </Link>
          ))}

          {canManageFeedback && <Link href="/aspirasi/review" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
            <span aria-hidden="true" className="material-symbols-outlined text-primary text-[22px]">forum</span>
            <div className="flex-1"><span className="font-label-md text-label-md block">Tinjauan Aspirasi</span><span className="font-body-sm text-[11px] text-muted-foreground block">Moderasi dan tanggapan resmi</span></div>
          </Link>}

          {/* §3.6: a koordinator runs the agenda page for its own teams but holds none of
              the other administrative links, so it sits outside the admin group. */}
          {canWriteAgenda && !isAdminOrPengurus && (
            <Link
              href="/admin/jadwal"
              onClick={onClose}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
            >
              <span className="material-symbols-outlined text-primary text-[22px]">
                edit_calendar
              </span>
              <div className="flex-1">
                <span className="font-label-md text-label-md block">
                  Kelola Jadwal Agenda
                </span>
                <span className="font-body-sm text-[11px] text-muted-foreground block">
                  Agenda untuk tim yang Anda koordinatori
                </span>
              </div>
            </Link>
          )}

          <Link
            href="/resources"
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
          >
            <span className="material-symbols-outlined text-primary text-[22px]">
              menu_book
            </span>
            <div className="flex-1">
              <span className="font-label-md text-label-md block">
                Resource Library
              </span>
              <span className="font-body-sm text-[11px] text-muted-foreground block">
                SOP, kredensial, materi &amp; aset pondok
              </span>
            </div>
          </Link>

          <Link
            href="/tim"
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
          >
            <span className="material-symbols-outlined text-primary text-[22px]">
              groups
            </span>
            <div className="flex-1">
              <span className="font-label-md text-label-md block">
                Direktori Tim &amp; Orang
              </span>
              <span className="font-body-sm text-[11px] text-muted-foreground block">
                Daftar pengurus, santri &amp; kontak
              </span>
            </div>
          </Link>

          {isAdminOrPengurus && (
            <>
              <p className="font-label-sm text-[11px] uppercase tracking-wider text-muted-foreground px-3 mt-4 mb-2">
                Administrasi &amp; Audit
              </p>

              <Link
                href="/admin/users"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[22px]">
                  manage_accounts
                </span>
                <div className="flex-1">
                  <span className="font-label-md text-label-md block">
                    Kelola Pengguna IAM
                  </span>
                  <span className="font-body-sm text-[11px] text-muted-foreground block">
                    {canDecideIam ? "Persetujuan akun & manajemen peran" : "Direktori akun & peran aktif"}
                  </span>
                </div>
              </Link>

              <Link
                href="/admin/jadwal"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[22px]">
                  edit_calendar
                </span>
                <div className="flex-1">
                  <span className="font-label-md text-label-md block">
                    Kelola Jadwal &amp; Siaran
                  </span>
                  <span className="font-body-sm text-[11px] text-muted-foreground block">
                    Buat agenda &amp; siarkan pengumuman
                  </span>
                </div>
              </Link>

              <Link
                href="/admin/resources"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[22px]">library_books</span>
                <div className="flex-1">
                  <span className="font-label-md text-label-md block">Kelola Resource Library</span>
                  <span className="font-body-sm text-[11px] text-muted-foreground block">CRUD, archive, dan riwayat revisi</span>
                </div>
              </Link>

              {holdsRole(user, AUDIT_READ_ROLES) && (
              <Link
                href="/admin/audit"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[22px]">
                  monitoring
                </span>
                <div className="flex-1">
                  <span className="font-label-md text-label-md block">
                    Analitik &amp; Audit Trail
                  </span>
                  <span className="font-body-sm text-[11px] text-muted-foreground block">
                    Atur jam operasional &amp; log perubahan
                  </span>
                </div>
              </Link>
              )}

              <Link
                href="/admin/kehadiran"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[22px]">fact_check</span>
                <div className="flex-1">
                  <span className="font-label-md text-label-md block">Review Presensi</span>
                  <span className="font-body-sm text-[11px] text-muted-foreground block">Koreksi, izin, dan sakit</span>
                </div>
              </Link>

              {hasAnyRole(user, ["pengurus"]) && <Link href="/admin/live-telemetry" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors"><span className="material-symbols-outlined text-primary text-[22px]">monitoring</span><div className="flex-1"><span className="font-label-md text-label-md block">Telemetry Langsung</span><span className="font-body-sm text-[11px] text-muted-foreground block">Presensi, tugas, dan laporan terkini</span></div></Link>}
              <Link href="/admin/people" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
                <span className="material-symbols-outlined text-primary text-[22px]">groups</span>
                <div className="flex-1"><span className="font-label-md text-label-md block">Anggota &amp; Reviewer</span><span className="font-body-sm text-[11px] text-muted-foreground block">Struktur tim dan penugasan review</span></div>
              </Link>
              {hasAnyRole(user, ["super_admin", "yayasan", "pengurus"]) && <Link href="/admin/notifications" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
                <span className="material-symbols-outlined text-primary text-[22px]">notifications_active</span>
                <div className="flex-1"><span className="font-label-md text-label-md block">Uji Notifikasi</span><span className="font-body-sm text-[11px] text-muted-foreground block">Kirim push ke perangkat sendiri</span></div>
              </Link>}
              {hasAnyRole(user, ["super_admin"]) && <Link href="/admin/cron" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
                <span className="material-symbols-outlined text-primary text-[22px]">schedule</span>
                <div className="flex-1"><span className="font-label-md text-label-md block">Jadwal Otomatis</span><span className="font-body-sm text-[11px] text-muted-foreground block">Jam pengingat dan manifest database</span></div>
              </Link>}
              {hasAnyRole(user, ["super_admin"]) && <Link href="/admin/backup" onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-on-surface hover:bg-accent/40 active:bg-accent transition-colors">
                <span className="material-symbols-outlined text-primary text-[22px]">backup</span>
                <div className="flex-1"><span className="font-label-md text-label-md block">Backup &amp; Pemulihan</span><span className="font-body-sm text-[11px] text-muted-foreground block">Manifest dan uji restore</span></div>
              </Link>}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="pt-3 border-t border-border flex items-center justify-between">
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 text-destructive font-label-md text-body-sm py-2 px-3 rounded-lg hover:bg-destructive/10"
          >
            <span className="material-symbols-outlined text-[20px]">logout</span>
            <span>Keluar Akun</span>
          </button>

          <span className="text-[11px] font-mono text-muted-foreground">
            v2.0 • Asia/Jakarta
          </span>
        </div>
      </div>
    </div>
  );
}

