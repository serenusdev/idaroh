"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { getWaveModuleLinks } from "./wave-module-navigation";
import { UserProfile } from "@/lib/auth/types";
import { hasAnyRole } from "@/lib/auth/role-utils";

interface PaletteItem { label: string; href: string; icon: string; }

function getItems(user: UserProfile): PaletteItem[] {
  if (hasAnyRole(user, ["wali_santri"])) return [{ label: "Portal Wali", href: "/wali", icon: "groups" }];
  const core: PaletteItem[] = [
    { label: "Beranda", href: "/", icon: "dashboard" },
    { label: "Presensi Harian", href: "/kehadiran", icon: "how_to_reg" },
    { label: "Laporan Aktivitas", href: "/laporan", icon: "edit_document" },
    { label: "Jadwal & Agenda", href: "/jadwal", icon: "calendar_month" },
  ];
  return [...core, ...getWaveModuleLinks(user).map(({ label, href, icon }) => ({ label, href, icon }))];
}

export function CommandPalette({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const items = React.useMemo(() => getItems(user), [user]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!open) return null;
  return <div className="fixed inset-0 z-[100] bg-slate-950/40 p-4 pt-[12vh]" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
    <Command label="Pencarian modul" className="mx-auto max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
      <div className="flex items-center border-b border-slate-200 px-4"><span className="material-symbols-outlined text-slate-400">search</span><Command.Input autoFocus placeholder="Lompat ke modul..." className="h-12 w-full bg-transparent px-3 text-sm outline-none" /></div>
      <Command.List className="max-h-[min(60vh,28rem)] overflow-y-auto p-2"><Command.Empty className="p-6 text-center text-sm text-slate-500">Modul tidak ditemukan.</Command.Empty>{items.map((item) => <Command.Item key={item.href} value={item.label} onSelect={() => { setOpen(false); router.push(item.href); }} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-700 aria-selected:bg-emerald-50 aria-selected:text-emerald-700"><span className="material-symbols-outlined text-[20px]">{item.icon}</span>{item.label}</Command.Item>)}</Command.List>
      <div className="border-t border-slate-200 px-4 py-2 text-xs text-slate-400">Tekan Esc untuk menutup</div>
    </Command>
  </div>;
}
