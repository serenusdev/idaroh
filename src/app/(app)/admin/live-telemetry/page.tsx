"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useIdentity } from "@/components/auth/identity-context";
import { UnauthorizedState } from "@/components/ui/unauthorized-state";
import { cacheKeys } from "@/lib/cache-keys";
import { getLiveTelemetryAction, type LiveTelemetry } from "@/modules/live-telemetry/actions";
import { wibDateString } from "@/lib/time/wib";
import { useLiveTelemetryRealtime } from "@/modules/live-telemetry/realtime";
import { hasAnyRole } from "@/lib/auth/role-utils";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const EMPTY: LiveTelemetry = {
  timezone: "Asia/Jakarta",
  today: "",
  attendanceToday: { population: 0, present: 0, grace: 0, late: 0, excused: 0, sick: 0, noCheckin: 0 },
  reports: { expectedToday: 0, submittedToday: 0, lateToday: 0, reviewBacklog: 0, compliance7Days: 0, compliance30Days: 0 },
  tasks: { open: 0, completed7Days: 0, completed30Days: 0 },
  attendanceTrend: [],
  attendanceTrend7Days: [],
};

function Metric({ label, value, tone = "text-primary" }: { label: string; value: number; tone?: string }) {
  return <div className="rounded-[14px] border border-border bg-card p-4 shadow-panel"><p className="text-sm text-muted-foreground">{label}</p><p className={`mt-2 text-2xl font-semibold tabular-nums ${tone}`}>{value}</p></div>;
}

function TrendChart({ data }: { data: LiveTelemetry["attendanceTrend"] }) {
  const chartData = data.map((day) => ({
    ...day,
    displayDate: new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", timeZone: "Asia/Jakarta" })
      .format(new Date(`${day.date}T00:00:00+07:00`)),
  }));
  const hasTrend = chartData.some((day) => day.present + day.grace + day.late > 0);

  if (!hasTrend) {
    return (
      <div className="flex min-h-[260px] items-center justify-center rounded-[14px] border border-dashed border-border bg-surface-container-low p-6 text-center" aria-label="Belum ada data tren kehadiran">
        <div>
          <p className="font-semibold text-on-surface">Belum ada data tren</p>
          <p className="mt-1 text-sm text-muted-foreground">Data presensi akan tampil setelah ada check-in tercatat.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-label="Tren kehadiran 30 hari">
      <div className="h-[260px] w-full" role="img" aria-label="Grafik batang tren presensi">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="displayDate" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
            <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} width={32} />
            <Tooltip
              cursor={{ fill: "hsl(var(--muted) / 0.55)" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                return (
                  <div className="rounded-[14px] border border-border bg-card px-3 py-2 text-sm shadow-floating">
                    <p className="mb-1 font-semibold text-on-surface">{label}</p>
                    {payload.map((entry) => (
                      <p key={String(entry.dataKey)} className="tabular-nums text-muted-foreground">
                        <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                        {entry.name}: <span className="font-semibold text-on-surface">{entry.value}</span>
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            <Bar dataKey="present" name="Tepat waktu" stackId="attendance" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
            <Bar dataKey="grace" name="Toleransi" stackId="attendance" fill="hsl(var(--warning))" />
            <Bar dataKey="late" name="Terlambat" stackId="attendance" fill="hsl(var(--error))" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground"><span><i className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-primary" />Tepat waktu</span><span><i className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-warning" />Toleransi</span><span><i className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-error" />Terlambat</span></div>
    </div>
  );
}

export default function LiveTelemetryPage() {
  const { user } = useIdentity();
  const allowed = hasAnyRole(user, ["pengurus"]);
  const query = useQuery({
    queryKey: cacheKeys.liveTelemetry(user),
    queryFn: getLiveTelemetryAction,
    enabled: allowed,
    staleTime: 15_000,
    retry: 1,
  });
  useLiveTelemetryRealtime(() => { void query.refetch(); }, allowed);
  const data = query.data?.ok ? query.data.data : EMPTY;
  const failure = query.data && !query.data.ok ? query.data : null;
  const attendance = data.attendanceToday;
  const reportRate = data.reports.expectedToday ? Math.round((data.reports.submittedToday / data.reports.expectedToday) * 100) : 0;

  if (!allowed) return <UnauthorizedState requiredRole="Pengurus" />;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 bg-background pb-20" data-ui="live-telemetry-screen">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface">Telemetry operasional langsung</h1><p className="text-base text-muted-foreground mt-2">Presensi, tugas, dan kepatuhan laporan diperbarui otomatis. Semua waktu mengikuti {data.timezone}.</p></div>
        <div className="text-sm text-muted-foreground tabular-nums">Hari server: {data.today || `${wibDateString()} (dari perangkat)`}</div>
      </header>

      {(query.error || failure) && <div role="alert" aria-live="polite" className="rounded-[14px] border border-error/30 bg-error-container/30 p-4 text-sm text-on-surface">{failure?.message ?? "Telemetry gagal dimuat. Periksa koneksi lalu coba lagi."} <button type="button" className="ml-2 underline" onClick={() => void query.refetch()}>Coba lagi</button></div>}
      {query.isLoading && <p className="text-sm text-muted-foreground" aria-live="polite">Memuat metrik terbaru…</p>}

      {!query.error && !failure && !query.isLoading && <>
        <section aria-labelledby="attendance-heading" className="space-y-3"><div className="flex items-center justify-between"><h2 id="attendance-heading" className="text-xl font-semibold text-on-surface">Presensi hari ini</h2><span className="text-sm text-muted-foreground">Populasi aktif: {attendance.population}</span></div><div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><Metric label="Tepat waktu" value={attendance.present} /><Metric label="Masa toleransi" value={attendance.grace} tone="text-warning-foreground" /><Metric label="Terlambat" value={attendance.late} tone="text-error" /><Metric label="Izin" value={attendance.excused} /><Metric label="Sakit" value={attendance.sick} /><Metric label="Belum presensi" value={attendance.noCheckin} tone="text-muted-foreground" /></div></section>

        <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]"><div className="rounded-[14px] border border-border bg-card p-5"><div className="mb-5 flex items-start justify-between"><div><h2 className="text-xl font-semibold text-on-surface">Tren presensi</h2><p className="mt-1 text-sm text-muted-foreground">30 hari terakhir · status presensi harian</p></div><span className="rounded-full bg-accent px-2.5 py-1 text-sm font-semibold text-accent-foreground">Live</span></div><TrendChart data={data.attendanceTrend} /><div className="mt-6 border-t border-border pt-5"><p className="mb-3 text-sm font-semibold text-on-surface">7 hari terakhir</p><TrendChart data={data.attendanceTrend7Days} /></div></div><div className="space-y-4 rounded-[14px] border border-border bg-card p-5"><h2 className="text-xl font-semibold text-on-surface">Ringkasan tindak lanjut</h2><div className="flex items-end justify-between"><div><p className="text-sm text-muted-foreground">Laporan terkirim hari ini</p><p className="text-3xl font-semibold text-primary tabular-nums">{reportRate}%</p></div><p className="text-sm text-muted-foreground tabular-nums">{data.reports.submittedToday}/{data.reports.expectedToday}</p></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, reportRate)}%` }} /></div><div className="grid grid-cols-2 gap-3"><Metric label="Terlambat laporan" value={data.reports.lateToday} tone="text-warning-foreground" /><Metric label="Backlog review" value={data.reports.reviewBacklog} tone="text-error" /></div><p className="text-sm text-muted-foreground">Kepatuhan 7 hari: <strong className="text-on-surface">{data.reports.compliance7Days}</strong> laporan · 30 hari: <strong className="text-on-surface">{data.reports.compliance30Days}</strong> laporan</p></div></section>

        <section aria-labelledby="tasks-heading" className="space-y-3"><div className="flex items-center justify-between"><h2 id="tasks-heading" className="text-xl font-semibold text-on-surface">Progres tugas</h2><span className="text-sm text-muted-foreground">Status agregat</span></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><Metric label="Masih terbuka" value={data.tasks.open} tone="text-warning-foreground" /><Metric label="Selesai 7 hari" value={data.tasks.completed7Days} /><Metric label="Selesai 30 hari" value={data.tasks.completed30Days} /></div></section>
      </>}
    </div>
  );
}
