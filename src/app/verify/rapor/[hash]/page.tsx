import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function VerifyReportCardPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (!/^[a-f0-9]{32}$/i.test(hash)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_report_card_public", { p_hash: hash });
  if (error) throw error;
  const verification = data?.[0];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl items-center bg-slate-50 px-4 py-12">
      <section className="w-full space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="flex items-center gap-3">
          <div className={`flex h-11 w-11 items-center justify-center rounded-full ${verification?.is_valid ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground"}`}>
            <span aria-hidden="true" className="material-symbols-outlined">{verification?.is_valid ? "verified" : "report_problem"}</span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900">{verification?.is_valid ? "Rapor terverifikasi" : "Rapor tidak ditemukan"}</h1>
        </div>
        {verification?.is_valid ? <dl className="grid gap-3 rounded-xl bg-muted/30 p-4 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Nama</dt><dd className="text-right font-medium">{verification.masked_student_name}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Akhiran NIS</dt><dd className="tabular-nums">••••{verification.nis_suffix}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Semester</dt><dd className="text-right">{verification.term_name}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Dipublikasikan</dt><dd className="text-right">{verification.published_at ? `${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(verification.published_at))} WIB` : "Belum tercatat"}</dd></div>
        </dl> : <p className="text-sm text-muted-foreground">Kode ini tidak cocok dengan rapor yang telah dipublikasikan.</p>}
        <p className="text-xs text-muted-foreground">Halaman ini hanya menampilkan data minimum untuk memeriksa status publikasi; isi rapor tidak ditampilkan.</p>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted">
          Masuk ke IDAROH
        </Link>
      </section>
    </main>
  );
}
