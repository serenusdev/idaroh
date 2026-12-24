"use client";

import * as React from "react";
import { generate } from "lean-qr";
import { toSvgPath } from "lean-qr/extras/svg";
import { get, set } from "idb-keyval";
import { triggerHaptic } from "@/lib/native/haptics";

export interface TasrihPassPayload {
  verificationUrl: string;
  holderName: string;
  expiresAt: string;
  syncedAt: string;
}

const CACHE_KEY = "idaroh:tasrih:active-pass";

export function QuickTasrihPass({ pass, offline = false }: { pass?: TasrihPassPayload; offline?: boolean }) {
  const [cached, setCached] = React.useState<TasrihPassPayload | undefined>(pass);
  React.useEffect(() => {
    void triggerHaptic("impact");
    if (pass) { void set(CACHE_KEY, pass); return; }
    void get<TasrihPassPayload>(CACHE_KEY).then(setCached);
  }, [pass]);
  if (!cached) return null;
  const code = generate(cached.verificationUrl);
  const path = toSvgPath(code);
  const expiry = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(cached.expiresAt));
  const synced = new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(cached.syncedAt));
  return <section className="fixed bottom-20 right-4 z-40 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-4 shadow-floating md:bottom-5" aria-label="E-Tasrih cepat"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">E-Tasrih aktif</p><p className="mt-1 text-sm font-semibold text-on-surface">{cached.holderName}</p></div>{offline && <span className="rounded-full bg-warning/15 px-2 py-1 text-[10px] font-semibold text-warning">Offline</span>}</div><div className="mx-auto my-3 w-fit rounded-lg bg-white p-2"><svg width="164" height="164" viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label="QR verifikasi E-Tasrih"><path d={path} fill="currentColor" /></svg></div><p className="text-xs text-muted-foreground">Berlaku sampai {expiry} WIB</p><p className="mt-1 text-[11px] text-muted-foreground">Terverifikasi terakhir: {synced} WIB</p>{offline && <p className="mt-2 text-xs text-warning">Tidak ada sinyal. QR berasal dari cache lokal.</p>}</section>;
}
