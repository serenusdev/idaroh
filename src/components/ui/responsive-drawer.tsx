"use client";

import * as React from "react";
import { Drawer } from "vaul";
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
  const [isDesktop, setIsDesktop] = React.useState(false);

  React.useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} direction={isDesktop ? "right" : "bottom"} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-slate-950/40" />
        <Drawer.Content className={cn("fixed z-50 flex max-h-[92dvh] flex-col border-slate-200 bg-white outline-none md:inset-y-0 md:right-0 md:h-full md:w-full md:max-w-xl md:border-l", "inset-x-0 bottom-0 rounded-t-2xl border-t", className)}>
          <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-slate-300 md:hidden" />
          <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
            <div><Drawer.Title className="text-lg font-semibold text-slate-900">{title}</Drawer.Title>{description && <Drawer.Description className="mt-1 text-sm text-slate-500">{description}</Drawer.Description>}</div>
            <Drawer.Close asChild><button type="button" aria-label="Tutup" className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><span className="material-symbols-outlined">close</span></button></Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
