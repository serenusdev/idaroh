"use client";

import * as React from "react";

export type StudentOption = { id: string; nis: string; full_name: string; dorm_room?: string | null; halaqah_group?: string | null };

export function StudentCombobox({
  students,
  value,
  onChange,
}: {
  students: StudentOption[];
  value: string;
  onChange: (studentId: string) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const listId = React.useId();
  const selected = students.find((student) => student.id === value);
  const normalized = query.trim().toLocaleLowerCase("id-ID");
  const matches = students.filter((student) => !normalized
    || student.full_name.toLocaleLowerCase("id-ID").includes(normalized)
    || student.nis.toLocaleLowerCase("id-ID").includes(normalized));

  return (
    <div className="relative">
      <label className="block text-sm font-medium">Cari santri berdasarkan nama atau NIS
        <input
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-label="Cari santri berdasarkan nama atau NIS"
          value={open ? query : selected ? `${selected.nis} · ${selected.full_name}` : query}
          onFocus={() => { setOpen(true); setQuery(""); }}
          onChange={(event) => { setOpen(true); setQuery(event.target.value); }}
          onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
          placeholder="Ketik nama atau NIS…"
          className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"
        />
      </label>
      {open && <div id={listId} role="listbox" aria-label="Daftar santri" className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
        {matches.map((student) => <button key={student.id} type="button" role="option" aria-selected={value === student.id} onClick={() => { onChange(student.id); setQuery(""); setOpen(false); }} className="block w-full px-3 py-2 text-left text-sm hover:bg-muted">
          <span className="font-mono">{student.nis}</span><span className="ml-2">{student.full_name}</span><span className="block text-xs text-muted-foreground">{student.dorm_room ?? "Kamar belum diisi"} · {student.halaqah_group ?? "Halaqah belum diisi"}</span>
        </button>)}
        {!matches.length && <p className="px-3 py-3 text-sm text-muted-foreground">Santri tidak ditemukan dalam scope Anda.</p>}
      </div>}
      {value && <button type="button" onClick={() => { onChange(""); setQuery(""); setOpen(false); }} className="mt-1 text-xs text-primary hover:underline">Ganti pilihan</button>}
    </div>
  );
}