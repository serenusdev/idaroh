"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface ResponsiveDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/** Drawer responsif: bottom sheet di mobile, panel kanan di desktop. */
export function ResponsiveDrawer({ open, onOpenChange, title, description, children, className }: ResponsiveDrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onOpenChange(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange, open]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div data-drawer-overlay className="modal-scrim fixed inset-0 z-50 flex min-h-[100dvh] items-end justify-center overflow-y-auto p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] md:items-center md:justify-end md:p-4 md:pb-[calc(1rem+env(safe-area-inset-bottom))]" onMouseDown={(event) => { if (event.target === event.currentTarget) onOpenChange(false); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={cn("flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-y-auto rounded-t-2xl border border-border bg-card outline-none md:h-[calc(100dvh-2rem)] md:max-h-[calc(100dvh-2rem)] md:w-full md:max-w-xl md:rounded-2xl", className)}>
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-muted md:hidden" />
        <div className="flex items-start justify-between border-b border-border px-5 py-4"><div><h2 className="text-lg font-semibold text-on-surface">{title}</h2>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div><button type="button" aria-label="Tutup" onClick={() => onOpenChange(false)} className="rounded-full p-2 text-muted-foreground hover:bg-muted"><span className="material-symbols-outlined">close</span></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
