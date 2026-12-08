"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { publishReportCardAction, verifyReportCardAction } from "./actions";
import { KeyedSerialQueue } from "./save-queue";
import { canAdvanceReportCard, reportCardStatusLabel } from "./state";

type Grade = "Mumtaz" | "Jayyid Jiddan" | "Jayyid" | "Maqbul" | "Perlu Pendampingan";
export type ReportCardRubric = { tahfidz: Record<string, unknown>; diniyah: { subjects: string[] }; adab: { aspects: string[] } };
type Score = { subject: string; score: number; grade?: string };
export type ReportCardGridRow = {
  id: string;
  student_id: string;
  status: "draft" | "verified" | "published";
  tahfidz_data: Record<string, unknown>;
  diniyah_scores: unknown[];
  adab_scores: Record<string, unknown>;
  attendance_summary: Record<string, unknown>;
  students: { nis: string; full_name: string } | null;
  updated_by?: string | null;
};
const column = createColumnHelper<ReportCardGridRow>();

const GRADES: Grade[] = ["Mumtaz", "Jayyid Jiddan", "Jayyid", "Maqbul", "Perlu Pendampingan"];

function gradeFromScore(score: number): Grade {
  if (score >= 90) return "Mumtaz";
  if (score >= 80) return "Jayyid Jiddan";
  if (score >= 70) return "Jayyid";
  if (score >= 60) return "Maqbul";
  return "Perlu Pendampingan";
}

function scores(row: ReportCardGridRow): Score[] {
  return Array.isArray(row.diniyah_scores) ? row.diniyah_scores.filter((item): item is Score => Boolean(item && typeof item === "object" && "subject" in item)) : [];
}

function summaryValue(summary: Record<string, unknown>, key: string) {
  const value = summary[key];
  return typeof value === "number" ? value : 0;
}

export default function ReportCardGrid({
  termId,
  initialRows,
  rubric,
  canVerify,
  canPublish,
  canEdit,
  actorId,
}: {
  termId: string;
  initialRows: ReportCardGridRow[];
  rubric: ReportCardRubric;
  canVerify: boolean;
  canPublish: boolean;
  canEdit: boolean;
  actorId: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const rowsRef = useRef(rows);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const saveQueue = useRef(new KeyedSerialQueue());
  const saveVersions = useRef<Record<string, number>>({});
  const [saveStates, setSaveStates] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReportCardGridRow["status"] | "all">("all");
  useEffect(() => { rowsRef.current = rows; }, [rows]);
  useEffect(() => {
    rowsRef.current = initialRows;
    setRows(initialRows);
  }, [initialRows]);
  useEffect(() => () => {
    Object.values(timers.current).forEach(clearTimeout);
  }, []);

  const update = useCallback((id: string, patch: Partial<Pick<ReportCardGridRow, "tahfidz_data" | "diniyah_scores" | "adab_scores">>) => {
    const nextRows = rowsRef.current.map((row) => row.id === id ? { ...row, ...patch } : row);
    rowsRef.current = nextRows;
    setRows(nextRows);
    const row = nextRows.find((item) => item.id === id);
    if (!row) return;
    if (row.status !== "draft") return;
    const version = (saveVersions.current[id] ?? 0) + 1;
    saveVersions.current[id] = version;
    clearTimeout(timers.current[id]);
    setSaveStates((current) => ({ ...current, [id]: "Menyimpan…" }));
    timers.current[id] = setTimeout(async () => {
      void saveQueue.current.run(id, async () => {
        try {
          const response = await fetch("/api/report-cards", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              termId,
              studentId: row.student_id,
              tahfidzData: row.tahfidz_data,
              diniyahScores: row.diniyah_scores,
              adabScores: row.adab_scores,
              attendanceSummary: row.attendance_summary,
              status: "draft",
            }),
          });
          const result = await response.json() as { error?: string };
          if (!response.ok) throw new Error(result.error ?? "Rapor gagal disimpan.");
          if (saveVersions.current[id] === version) setSaveStates((current) => ({ ...current, [id]: "Tersimpan" }));
        } catch (error) {
          if (saveVersions.current[id] === version) setSaveStates((current) => ({ ...current, [id]: error instanceof Error ? error.message : "Gagal menyimpan" }));
        }
      });
    }, 800);
  }, [termId]);

  const verify = useCallback(async (row: ReportCardGridRow) => {
    setNotice("");
    const result = await verifyReportCardAction(row.id);
    setNotice(result.success ? `Rapor ${row.students?.nis ?? "santri"} terverifikasi.` : result.message ?? "Verifikasi gagal.");
    if (result.success) router.refresh();
  }, [router]);

  const publish = useCallback(async (row: ReportCardGridRow) => {
    setNotice("");
    const result = await publishReportCardAction(row.id);
    setNotice(result.success ? `Rapor ${row.students?.nis ?? "santri"} dipublikasikan.` : result.message ?? "Publikasi gagal.");
    if (result.success) router.refresh();
  }, [router]);

  const visibleRows = useMemo(
    () => statusFilter === "all" ? rows : rows.filter((row) => row.status === statusFilter),
    [rows, statusFilter],
  );
  const statusFilters: Array<{ value: typeof statusFilter; label: string }> = [
    { value: "all", label: "Semua" },
    { value: "draft", label: "Draft" },
    { value: "verified", label: "Terverifikasi" },
    { value: "published", label: "Terpublikasi" },
  ];
  const columns = useMemo(() => [
    column.accessor((row) => row.students?.nis ?? "-", { id: "nis", header: "NIS" }),
    column.accessor((row) => row.students?.full_name ?? "-", { id: "name", header: "Santri" }),
    column.display({ id: "tahfidz", header: "Capaian Tahfidz", cell: ({ row }) => {
      const current = row.original;
      const data = current.tahfidz_data ?? {};
      const disabled = !canEdit || current.status !== "draft";
      return <div className="grid min-w-48 gap-2">
        <label className="text-xs">Target juz<input aria-label={`Target juz ${current.students?.full_name ?? "santri"}`} type="number" min="0" max="30" step="0.5" disabled={disabled} value={String(data.target_juz ?? "")} onChange={(event) => update(current.id, { tahfidz_data: { ...data, target_juz: event.target.value === "" ? null : Number(event.target.value) } })} className="mt-1 h-9 w-full rounded border border-input bg-background px-2" /></label>
        <label className="text-xs">Capaian juz<input aria-label={`Capaian juz ${current.students?.full_name ?? "santri"}`} type="number" min="0" max="30" step="0.5" disabled={disabled} value={String(data.achieved_juz ?? "")} onChange={(event) => update(current.id, { tahfidz_data: { ...data, achieved_juz: event.target.value === "" ? null : Number(event.target.value) } })} className="mt-1 h-9 w-full rounded border border-input bg-background px-2" /></label>
        <label className="text-xs">Predikat tajwid<select aria-label={`Predikat tajwid ${current.students?.full_name ?? "santri"}`} disabled={disabled} value={String(data.tajwid_grade ?? "")} onChange={(event) => update(current.id, { tahfidz_data: { ...data, tajwid_grade: event.target.value } })} className="mt-1 h-9 w-full rounded border border-input bg-background px-2"><option value="">Pilih predikat</option>{GRADES.slice(0, 4).map((grade) => <option key={grade}>{grade}</option>)}</select></label>
      </div>;
    } }),
    column.display({ id: "diniyah", header: "Nilai Diniyah / Kitab", cell: ({ row }) => {
      const current = row.original;
      const currentScores = scores(current);
      const disabled = !canEdit || current.status !== "draft";
      return <div className="grid min-w-56 gap-2">{rubric.diniyah.subjects.map((subject) => {
        const item = currentScores.find((score) => score.subject === subject);
        return <label key={subject} className="text-xs">{subject}<input aria-label={`${subject} ${current.students?.full_name ?? "santri"}`} type="number" min="0" max="100" disabled={disabled} value={item?.score ?? ""} onChange={(event) => {
          const next = currentScores.filter((score) => score.subject !== subject);
          if (event.target.value !== "") {
            const score = Number(event.target.value);
            next.push({ subject, score, grade: gradeFromScore(score) });
          }
          update(current.id, { diniyah_scores: next });
        }} className="mt-1 h-9 w-full rounded border border-input bg-background px-2" /></label>;
      })}{!rubric.diniyah.subjects.length && <span className="text-xs text-muted-foreground">Mata pelajaran belum diatur pada rubrik.</span>}</div>;
    } }),
    column.display({ id: "adab", header: "Adab & Akhlak", cell: ({ row }) => {
      const current = row.original;
      const disabled = !canEdit || current.status !== "draft";
      return <div className="grid min-w-52 gap-2">{rubric.adab.aspects.map((aspect) => <label key={aspect} className="text-xs">{aspect}<select aria-label={`${aspect} ${current.students?.full_name ?? "santri"}`} disabled={disabled} value={String(current.adab_scores[aspect] ?? "")} onChange={(event) => update(current.id, { adab_scores: { ...current.adab_scores, [aspect]: event.target.value } })} className="mt-1 h-9 w-full rounded border border-input bg-background px-2"><option value="">Belum dinilai</option>{GRADES.map((grade) => <option key={grade}>{grade}</option>)}</select></label>)}</div>;
    } }),
    column.display({ id: "attendance", header: "Rekap Kedisiplinan", cell: ({ row }) => {
      const summary = row.original.attendance_summary ?? {};
      return <div className="min-w-40 space-y-1 text-xs"><p>Hadir: {summaryValue(summary, "present")}</p><p>Terlambat: {summaryValue(summary, "late")}</p><p>Izin/sakit: {summaryValue(summary, "excused")}</p><p>Pelanggaran: {summaryValue(summary, "violations_count")} · {summaryValue(summary, "violations_points")} poin</p><p>Tugas selesai: {summaryValue(summary, "tasks_completed")}</p><p>Laporan: {summaryValue(summary, "reports_submitted")}</p>{summary.source !== "auto_idaroh" && <p className="text-muted-foreground">Belum sinkron otomatis</p>}</div>;
    } }),
    column.display({ id: "status", header: "Status / tindakan", cell: ({ row }) => {
      const current = row.original;
      const saveState = saveStates[current.id];
      const savePending = Boolean(saveState && saveState !== "Tersimpan");
      const isOwnDraft = current.status === "draft" && current.updated_by === actorId;
      return <div className="min-w-36 space-y-2"><span className="inline-flex rounded-full bg-muted px-2 py-1 text-xs">{reportCardStatusLabel(current.status)}</span><p role="status" className="text-xs text-muted-foreground">{saveState ?? ""}</p>{canAdvanceReportCard(current.status, "verify") && canVerify && !isOwnDraft && <button type="button" onClick={() => void verify(current)} disabled={savePending} className="block rounded border border-border px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50">Verifikasi</button>}{isOwnDraft && <p className="text-xs text-warning">Pembuat draft tidak dapat memverifikasi sendiri.</p>}{canAdvanceReportCard(current.status, "publish") && canPublish && <button type="button" onClick={() => void publish(current)} className="block rounded border border-border px-2 py-1 text-xs">Publikasikan</button>}</div>;
    } }),
  ], [rubric, update, saveStates, canVerify, canPublish, canEdit, actorId, verify, publish]);
  const table = useReactTable({ data: visibleRows, columns, getCoreRowModel: getCoreRowModel() });
  return <div className="space-y-3">
    {notice && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{notice}</p>}
    <div role="tablist" aria-label="Filter status rapor" className="flex gap-2 overflow-x-auto pb-1">
      {statusFilters.map((filter) => {
        const count = filter.value === "all" ? rows.length : rows.filter((row) => row.status === filter.value).length;
        return <button key={filter.value} type="button" role="tab" aria-selected={statusFilter === filter.value} onClick={() => setStatusFilter(filter.value)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${statusFilter === filter.value ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}>{filter.label} <span className="ml-1 tabular-nums opacity-75">{count}</span></button>;
      })}
    </div>
    <div className="max-w-full overflow-x-auto rounded-xl border border-border">
      <table className="min-w-[1300px] text-sm"><thead className="bg-muted/50"><tr>{table.getHeaderGroups()[0].headers.map((header) => <th key={header.id} className={`px-3 py-3 text-left align-top ${header.column.id === "nis" ? "sticky left-0 z-20 bg-muted/50" : ""}`}>{flexRender(header.column.columnDef.header, header.getContext())}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">{table.getRowModel().rows.map((row) => <tr key={row.id} className="align-top">{row.getVisibleCells().map((cell) => <td key={cell.id} className={`px-3 py-3 ${cell.column.id === "nis" ? "sticky left-0 z-10 bg-card" : ""}`}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}
          {!visibleRows.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">{rows.length ? "Tidak ada rapor pada status ini." : "Belum ada rapor dalam scope semester ini."}</td></tr>}
        </tbody>
      </table>
    </div>
  </div>;
}
