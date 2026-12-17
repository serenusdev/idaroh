"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function AnalyticsChart({ data, dataKey, title }: { data: Record<string, string | number>[]; dataKey: string; title: string }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4" aria-label={title}><h2 className="mb-4 font-semibold text-slate-800">{title}</h2><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0" }} /><Line type="monotone" dataKey={dataKey} stroke="#059669" strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></section>;
}
