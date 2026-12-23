"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { getWaveModuleLinks } from "./wave-module-navigation";
import type { UserProfile } from "@/lib/auth/types";
import { hasAnyRole } from "@/lib/auth/role-utils";

interface PaletteItem { label: string; href: string; icon: string; }

function getItems(user: UserProfile): PaletteItem[] {
  if (hasAnyRole(user, ["wali_santri"])) return [{ label: "Portal Wali", href: "/wali", icon: "groups" }];
  const core: PaletteItem[] = [
    { label: "Beranda", href: "/", icon: "dashboard" },
    { label: "Presensi Harian", href: "/kehadiran", icon: "how_to_reg" },
    { label: "Laporan Aktivitas", href: "/laporan", icon: "edit_document" },
    { label: "Review Laporan", href: "/review", icon: "fact_check" },
    { label: "Tugas & Proyek", href: "/tugas", icon: "task_alt" },
    { label: "Jadwal & Agenda", href: "/jadwal", icon: "calendar_month" },
  ];
  return [...core, ...getWaveModuleLinks(user).map(({ label, href, icon }) => ({ label, href, icon }))];
}

export function CommandPalette({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const items = React.useMemo(() => getItems(user), [user]);

  React.useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("idaroh:command-palette", onOpen);
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("idaroh:command-palette", onOpen); window.removeEventListener("keydown", onKeyDown); };
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open]);

  const actions = [
    { label: "Ajukan Izin / Sakit", icon: "event_busy", action: "open-leave" },
    { label: "Toggle Mode Admin / Santri", icon: "close", action: "toggle-simulation" },
    { label: "Reset Filter", icon: "close", action: "reset-filters" },
  ];

  if (!open) return null;
  return <div className="fixed inset-0 z-[100] bg-slate-950/40 p-4 pt-[12vh]" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
    <Command label="Pencarian modul" role="dialog" aria-label="Pencarian modul" className="mx-auto max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
      <div className="flex items-center border-b border-slate-200 px-4"><span className="material-symbols-outlined text-slate-400">search</span><Command.Input autoFocus placeholder="Lompat ke modul..." className="h-12 w-full bg-transparent px-3 text-sm outline-none" /></div>
      <Command.List className="max-h-[min(60vh,28rem)] overflow-y-auto p-2"><Command.Empty className="p-6 text-center text-sm text-slate-500">Modul atau aksi tidak ditemukan.</Command.Empty><Command.Group heading="Navigasi" className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{items.map((item) => <Command.Item key={item.href} value={`${item.label} ${item.href}`} onSelect={() => { setOpen(false); router.push(item.href); }} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm font-normal normal-case tracking-normal text-slate-700 aria-selected:bg-emerald-50 aria-selected:text-emerald-700"><span className="material-symbols-outlined text-[20px]">{item.icon}</span>{item.label}</Command.Item>)}</Command.Group><Command.Group heading="Aksi cepat" className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{actions.map((item) => <Command.Item key={item.action} value={item.label} onSelect={() => { setOpen(false); window.dispatchEvent(new CustomEvent("idaroh:palette-action", { detail: { action: item.action } })); }} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm font-normal normal-case tracking-normal text-slate-700 aria-selected:bg-emerald-50 aria-selected:text-emerald-700"><span className="material-symbols-outlined text-[20px]">{item.icon}</span>{item.label}</Command.Item>)}</Command.Group></Command.List>
      <div className="border-t border-slate-200 px-4 py-2 text-xs text-slate-400">Tekan Esc untuk menutup</div>
    </Command>
  </div>;
}
