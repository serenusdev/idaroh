"use client";

import * as React from "react";

function keyFor(userId: string) { return `idaroh:murojaah-focus:v1:${userId}`; }

export function MurojaahFocusWidget({ userId, initialProgress = 0 }: { userId: string; initialProgress?: number }) {
  const [progress, setProgress] = React.useState(() => Math.max(0, Math.min(100, initialProgress)));
  React.useEffect(() => { try { const stored = localStorage.getItem(keyFor(userId)); if (stored !== null) setProgress(Number(stored) || 0); } catch { /* best effort */ } }, [userId]);
  const update = (next: number) => { const value = Math.max(0, Math.min(100, next)); setProgress(value); try { localStorage.setItem(keyFor(userId), String(value)); } catch { /* best effort */ } };
  return <section className="rounded-xl border border-border bg-card p-4" aria-label="Fokus Murojaah"><div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Fokus Muroja’ah</p><h2 className="mt-1 text-base font-bold text-on-surface">Satu halaman dengan khidmat</h2></div><span className="text-lg font-bold tabular-nums text-primary">{progress}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-150" style={{ transform: `scaleX(${progress / 100})` }} /></div><div className="mt-3 flex gap-2"><button type="button" onClick={() => update(progress + 10)} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">+10%</button><button type="button" onClick={() => update(0)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-on-surface">Reset</button></div></section>;
}
