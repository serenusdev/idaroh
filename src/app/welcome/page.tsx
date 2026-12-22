import Link from "next/link";
import Image from "next/image";
import { getPrayerTimesForDate } from "@/lib/prayer/sync";
import { getTimePhase, getTimePhaseLabel } from "@/lib/prayer/solar-math";
import { SolarArcWidget } from "@/components/prayer/solar-arc-widget";

export const revalidate = 3600;

const phaseBackgrounds = {
  fajr: "from-violet-50 via-background to-amber-50",
  day: "from-emerald-50 via-background to-sky-50",
  dusk: "from-amber-50 via-background to-rose-50",
  night: "from-slate-100 via-background to-indigo-50",
} as const;

const features = [
  ["Presensi", "Catat kehadiran dan pantau status hari ini."],
  ["Mutaba'ah", "Jaga ritme ibadah dan target pembelajaran."],
  ["Laporan", "Kirim aktivitas harian dengan jejak yang jelas."],
  ["E-Tasrih", "Kelola izin keluar pondok secara tertib."],
];

export default async function WelcomePage() {
  const schedule = await getPrayerTimesForDate();
  const phase = getTimePhase(new Date());

  return (
    <main className={`min-h-dvh bg-gradient-to-br ${phaseBackgrounds[phase]} px-4 py-8 text-on-surface sm:px-8 sm:py-12`}>
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-5xl flex-col justify-between gap-12">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image src="/idaroh-icon.svg" alt="IDAROH" width={40} height={40} className="h-10 w-10 rounded-xl" />
            <div>
              <p className="text-lg font-bold tracking-tight">IDAROH</p>
              <p className="text-[11px] text-muted-foreground">Pondok Quran Digitalpreneur Abdurrahman bin Auf</p>
            </div>
          </div>
          <Link href="/login" className="rounded-full border border-border bg-card/80 px-4 py-2 text-xs font-semibold text-on-surface transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]">Masuk</Link>
        </header>

        <div className="grid items-center gap-8 lg:grid-cols-[1fr_360px]">
          <section className="max-w-xl">
            <p className="text-sm font-semibold text-primary">{getTimePhaseLabel(phase)}</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-6xl">Satu ruang untuk ritme pondok.</h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground">IDAROH menyatukan presensi, mutaba&apos;ah, laporan, dan izin santri dalam alur kerja yang ringan untuk dijalani setiap hari.</p>
            <Link href="/login" className="mt-7 inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-on-primary shadow-xs transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]">Masuk ke IDAROH</Link>
          </section>
          <SolarArcWidget schedule={schedule} />
        </div>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Fitur utama IDAROH">
          {features.map(([title, description]) => (
            <div key={title} className="rounded-xl border border-border/80 bg-card/75 p-4">
              <p className="text-sm font-semibold text-on-surface">{title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
