"use client";

import * as React from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type ChartRange = "today" | "7d" | "30d";
type ChartPoint = Record<string, string | number>;

interface AnalyticsChartProps {
  data: ChartPoint[];
  dataKey: string;
  title: string;
  dataByRange?: Partial<Record<ChartRange, ChartPoint[]>>;
}

const ranges: Array<{ value: ChartRange; label: string }> = [
  { value: "today", label: "Hari Ini" },
  { value: "7d", label: "7H" },
  { value: "30d", label: "30H" },
];

export function AnalyticsChart({ data, dataKey, title, dataByRange }: AnalyticsChartProps) {
  const [range, setRange] = React.useState<ChartRange>("today");
  const selectedData = dataByRange?.[range] ?? (range === "today" ? data : []);
  const hasActivity = selectedData.some((point) => Number(point[dataKey] ?? 0) !== 0);

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label={title}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-on-surface">{title}</h2>
        <div className="inline-flex rounded-lg border border-border bg-surface-container-low p-0.5" role="group" aria-label="Rentang waktu grafik">
          {ranges.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={range === item.value}
              onClick={() => setRange(item.value)}
              className={`min-h-8 rounded-md px-2.5 text-[11px] font-semibold transition-transform duration-150 ease-out active:scale-[0.99] ${range === item.value ? "bg-card text-on-surface shadow-xs" : "text-muted-foreground hover:text-on-surface"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative h-64 w-full">
        {hasActivity ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={selectedData} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: 12, borderColor: "hsl(var(--border))" }} />
              <Line type="monotone" dataKey={dataKey} stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-container-low px-4 text-center" role="status">
            <span className="material-symbols-outlined mb-2 text-2xl text-muted-foreground" aria-hidden="true">analytics</span>
            <p className="text-sm font-medium text-on-surface">Belum ada aktivitas tercatat pada rentang ini</p>
            {range === "today" && (
              <button type="button" onClick={() => setRange("7d")} className="mt-2 text-xs font-semibold text-primary hover:underline">
                Lihat 7H
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
