import { requireRole } from "@/lib/auth/guards";
import TasrihWorkspace from "@/modules/gate-pass/tasrih-workspace";
import Link from "next/link";
import { ENABLE_TASRIH } from "@/lib/config/features";

export const dynamic = "force-dynamic";

export default async function TasrihPage() {
  if (!ENABLE_TASRIH) return <div className="app-page mx-auto w-full max-w-3xl space-y-5 p-4 pb-20 sm:p-6"><section className="rounded-xl border border-slate-200 bg-white p-6"><h1 className="text-2xl font-semibold text-slate-900">Modul E-Tasrih Diarsipkan Sementara</h1><p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">Pengajuan izin keluar sedang tidak tersedia. Data dan kode modul tetap dipertahankan untuk pengaktifan kembali.</p><Link href="/" className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">Kembali ke Beranda</Link></section></div>;
  const user = await requireRole(["santri", "pengurus", "koordinator"]);
  return <div className="app-page mx-auto w-full max-w-5xl space-y-6 p-4 pb-20 sm:p-6"><header><h1 className="text-2xl font-semibold tracking-tight">E-Tasrih / Gate Pass</h1><p className="mt-2 text-sm text-muted-foreground">Pencatatan keluar-kembali dengan QR, status terhitung WIB, dan pemeriksaan dalam scope tim.</p></header><TasrihWorkspace user={user} /></div>;
}
