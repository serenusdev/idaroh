"use client";

import * as React from "react";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel,
  getSortedRowModel, useReactTable, type ColumnDef, type SortingState,
} from "@tanstack/react-table";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  searchPlaceholder?: string;
  statusTabs?: { value: string; label: string }[];
  statusFilter?: string;
  onStatusFilterChange?: (value: string) => void;
  isLoading?: boolean;
  emptyMessage?: string;
  getStatus?: (row: TData) => string;
}

export function DataTable<TData>({ columns, data, searchPlaceholder = "Cari data...", statusTabs, statusFilter = "all", onStatusFilterChange, isLoading, emptyMessage = "Belum ada data.", getStatus }: DataTableProps<TData>) {
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false);
  const [tableBodyRef] = useAutoAnimate<HTMLTableSectionElement>({ duration: 160 });
  React.useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const filteredData = React.useMemo(() => statusFilter === "all" || !getStatus ? data : data.filter((row) => getStatus(row) === statusFilter), [data, getStatus, statusFilter]);
  const table = useReactTable({ data: filteredData, columns, state: { globalFilter, sorting }, onGlobalFilterChange: setGlobalFilter, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel() });
  return <section className="space-y-3" aria-label="Tabel data">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><input value={globalFilter} onChange={(event) => setGlobalFilter(event.target.value)} placeholder={searchPlaceholder} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500 sm:max-w-sm" aria-label={searchPlaceholder} />{statusTabs && <div className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1" role="tablist">{statusTabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={statusFilter === tab.value} onClick={() => onStatusFilterChange?.(tab.value)} className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-sm", statusFilter === tab.value ? "bg-white text-emerald-700" : "text-slate-600")}>{tab.label}</button>)}</div>}</div>
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50 text-slate-600"><tr>{table.getHeaderGroups().map((group) => group.headers.map((header) => <th key={header.id} className="whitespace-nowrap px-4 py-3 font-semibold">{header.isPlaceholder ? null : <button type="button" onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1">{flexRender(header.column.columnDef.header, header.getContext())}{({ asc: "↑", desc: "↓" } as Record<string, string>)[header.column.getIsSorted() as string] ?? ""}</button>}</th>))}</tr></thead><tbody ref={prefersReducedMotion ? undefined : tableBodyRef} className="divide-y divide-slate-100">{isLoading ? Array.from({ length: 4 }, (_, index) => <tr key={index}>{columns.map((_, cell) => <td key={cell} className="px-4 py-4"><Skeleton className="h-4 w-24" /></td>)}</tr>) : table.getRowModel().rows.map((row) => <tr key={row.id} className="hover:bg-slate-50">{row.getVisibleCells().map((cell) => <td key={cell.id} className="px-4 py-3 tabular-nums">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></table>{!isLoading && table.getRowModel().rows.length === 0 && <p className="p-8 text-center text-sm text-slate-500">{emptyMessage}</p>}</div>
    <div className="flex items-center justify-between text-sm text-slate-600"><span>Halaman {table.getState().pagination.pageIndex + 1}</span><div className="flex gap-2"><button type="button" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Sebelumnya</button><button type="button" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Berikutnya</button></div></div>
  </section>;
}
