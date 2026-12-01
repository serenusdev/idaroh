import type { UserProfile, UserRole } from "@/lib/auth/types";
import { hasAnyRole } from "@/lib/auth/role-utils";

export interface WaveModuleNavigationItem {
  label: string;
  href: string;
  icon: string;
  description: string;
}

type ModuleDefinition = WaveModuleNavigationItem & {
  roles?: UserRole[];
  authenticatedOnly?: boolean;
};

const MODULES: ModuleDefinition[] = [
  { label: "Pelanggaran", href: "/pelanggaran", icon: "warning", description: "Pencatatan dan tindak lanjut pembinaan", roles: ["pengurus", "koordinator"] },
  { label: "Sarpras", href: "/sarpras", icon: "category", description: "Inventaris, perbaikan, dan pengadaan", roles: ["pengurus", "koordinator"] },
  { label: "Kesehatan", href: "/kesehatan", icon: "verified_user", description: "Pencatatan kesehatan santri", roles: ["pengurus", "koordinator"] },
  { label: "Aspirasi Anonim", href: "/aspirasi", icon: "forum", description: "Kirim saran tanpa menyertakan identitas", authenticatedOnly: true },
  { label: "Keuangan", href: "/keuangan", icon: "description", description: "Ledger dan verifikasi syahriyah", roles: ["pengurus"] },
  { label: "Portal Wali", href: "/wali", icon: "groups", description: "Data anak yang ditautkan ke akun wali", roles: ["wali_santri"] },
];

/**
 * Operational links mirror the proposed scope matrix. Aspirasi is only the anonymous submission
 * surface here; its management actions have separate guards. Portal Wali requires wali_santri and
 * remains row-scoped by students.guardian_profile_id = auth.uid().
 */
export function getWaveModuleLinks(user: Pick<UserProfile, "id" | "role" | "roles">): WaveModuleNavigationItem[] {
  if (hasAnyRole(user, ["wali_santri"])) {
    return MODULES.filter((module) => module.href === "/wali").map(({ label, href, icon, description }) => ({ label, href, icon, description }));
  }
  return MODULES.filter((module) => {
    if (module.authenticatedOnly) return Boolean(user.id);
    return module.roles ? hasAnyRole(user, module.roles) : false;
  }).map(({ label, href, icon, description }) => ({ label, href, icon, description }));
}