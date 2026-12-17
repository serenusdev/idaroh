"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) Sentry.captureException(error);
  }, [error]);
  return <html lang="id"><body className="bg-slate-50 p-6 text-slate-900"><main className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6"><h1 className="text-2xl font-semibold">Terjadi gangguan</h1><p className="mt-2 text-sm text-slate-600">Halaman tidak dapat dimuat. Coba buka ulang halaman ini.</p><button type="button" onClick={() => reset()} className="mt-5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Coba lagi</button></main></body></html>;
}
