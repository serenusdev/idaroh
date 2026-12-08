/**
 * Peta prefix rute → judul halaman.
 * Gunakan getRouteTitle(pathname) untuk resolusi dengan aturan "prefix terpanjang menang".
 * Fallback: "IDAROH"
 */
import type { UserProfile } from "@/lib/auth/types";
import { hasAnyRole } from "@/lib/auth/role-utils";

const ROUTE_TITLES: Record<string, string> = {
  '/admin/live-telemetry': 'Telemetry Langsung',
  '/admin/users': 'Manajemen Pengguna',
  '/admin/roles': 'Manajemen Peran',
  '/admin/settings': 'Pengaturan Sistem',
  '/admin': 'Panel Admin',
  '/mutabaah': "Mutaba'ah & Halaqah",
  '/tasrih': 'E-Tasrih',
  '/rapor': 'Rapor Digital',
  '/pelanggaran': 'Pelanggaran & Pembinaan',
  '/sarpras': 'Sarpras & Inventaris',
  '/kesehatan': 'Kesehatan Santri',
  '/aspirasi': 'Aspirasi Anonim',
  '/aspirasi/review': 'Tinjauan Aspirasi',
  '/keuangan': 'Keuangan Santri',
  '/wali': 'Portal Wali Santri',
  '/verify/rapor': 'Verifikasi Rapor',
  '/reports': 'Laporan',
  '/attendance': 'Presensi',
  '/schedules': 'Jadwal',
  '/tasks': 'Tugas',
  '/announcements': 'Pengumuman',
  '/profile': 'Profil',
  '/settings': 'Pengaturan',
  '/admin/people': 'Anggota & Reviewer',
  '/admin/analytics': 'Analitik Operasional',
  '/admin/backup': 'Backup & Pemulihan',
  '/admin/kehadiran': 'Review Presensi',
  '/admin/notifications': 'Uji Notifikasi',
  '/admin/cron': 'Jadwal Otomatis',
  '/admin/audit': 'Dasbor Analitik & Audit',
  '/admin/resources': 'Resource Library',
  '/admin/jadwal': 'Jadwal & Pengumuman',
  '/kehadiran': 'Presensi Operasional',
  '/laporan': 'Laporan Aktivitas Harian',
  '/review': 'Antrean Review Laporan',
  '/tugas': 'Tugas & Proyek',
  '/jadwal': 'Jadwal & Pengumuman',
  '/resources': 'Resource Library',
  '/tim': 'Direktori Tim & Orang',
  '/': 'Workspace Operasional',
};

/**
 * Kembalikan judul rute untuk `pathname` dengan mencocokkan prefix terpanjang.
 * Jika tidak ada yang cocok, kembalikan "IDAROH".
 */
export function getRouteTitle(pathname: string): string {
  // Urutkan kunci dari terpanjang ke terpendek agar prefix terpanjang menang.
  const sorted = Object.keys(ROUTE_TITLES).sort((a, b) => b.length - a.length);
  for (const prefix of sorted) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      return ROUTE_TITLES[prefix];
    }
  }
  return 'IDAROH';
}

/**
 * Beranda is a role-aware workspace, not a generic Santri page. Keep the
 * role checks explicit and evaluate the complete roles[] set so mixed-role
 * accounts never inherit the wrong title from a single fallback label.
 */
export function getWorkspaceTitle(pathname: string, user: Pick<UserProfile, "role" | "roles">): string {
  if (pathname !== "/" && pathname !== "/beranda") return getRouteTitle(pathname);
  if (hasAnyRole(user, ["wali_santri"])) return "Portal Wali Santri";
  if (hasAnyRole(user, ["yayasan"])) return "Beranda Yayasan";
  if (hasAnyRole(user, ["pengurus"])) return "Pusat Kendali Pengurus";
  if (hasAnyRole(user, ["koordinator"])) return "Workspace Koordinator";
  return "Beranda Santri";
}

export { ROUTE_TITLES };
