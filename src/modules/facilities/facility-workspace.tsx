"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  createFacilityAssetAction,
  createFacilityTicketAction,
  updateFacilityAssetAction,
  updateFacilityTicketAction,
} from "./actions";
import { canAdvanceFacilityTicket } from "@/modules/operations/state-machines";
import { ResponsiveDrawer } from "@/components/ui/responsive-drawer";
import { toast } from "sonner";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsString, useQueryState } from "nuqs";

type Team = { id: string; name: string };
type Asset = { id: string; asset_name: string; asset_category: string; location: string; team_id: string | null; quantity: number; condition: "baik" | "perlu_perbaikan" | "rusak"; status: "active" | "maintenance" | "retired" };
type Ticket = {
  id: string;
  asset_id: string | null;
  team_id: string | null;
  title: string;
  description: string;
  location: string;
  classification: "repair" | "procurement";
  urgency: "low" | "normal" | "high" | "urgent";
  status: "open" | "in_progress" | "resolved" | "closed" | "rejected";
  evidence_file_id: string | null;
  resolution: string | null;
  created_at: string;
};

const TICKET_STATUS: Record<Ticket["status"], string> = { open: "Terbuka", in_progress: "Dalam proses", resolved: "Selesai", closed: "Ditutup", rejected: "Ditolak" };

export default function FacilityWorkspace({
  teams,
  assets,
  tickets,
  canManageAssets,
  requireTeamScope,
}: {
  teams: Team[];
  assets: Asset[];
  tickets: Ticket[];
  canManageAssets: boolean;
  requireTeamScope: boolean;
}) {
  const router = useRouter();
  const [statusFilterRaw, setStatusFilterRaw] = useQueryState("status", parseAsString.withDefault("all"));
  const statusFilter = statusFilterRaw as Ticket["status"] | "all";
  const setStatusFilter = (value: Ticket["status"] | "all") => void setStatusFilterRaw(value);
  const [teamId, setTeamId] = React.useState(teams.length === 1 ? teams[0].id : "");
  const [assetId, setAssetId] = React.useState("");
  const [classification, setClassification] = React.useState<Ticket["classification"]>("repair");
  const [form, setForm] = React.useState({ title: "", description: "", location: "", urgency: "normal" as Ticket["urgency"] });
  const [evidence, setEvidence] = React.useState<File | null>(null);
  const [assetForm, setAssetForm] = React.useState({ name: "", category: "", location: "", teamId: "", quantity: "1" });
  const [resolution, setResolution] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [isTicketOpen, setIsTicketOpen] = React.useState(false);

  async function createTicket(event: React.FormEvent) {
    event.preventDefault();
    if (requireTeamScope && !teamId) {
      setMessage("Pilih tim yang Anda koordinasikan.");
      return;
    }
    setBusy(true);
    setMessage("");
    const result = await createFacilityTicketAction({
      ...form,
      classification,
      teamId: teamId || null,
      assetId: classification === "repair" ? assetId || null : null,
      evidence,
    });
    setBusy(false);
    result.success ? toast.success("Tiket sarpras tersimpan.") : toast.error(result.message ?? "Tiket gagal disimpan.");
    if (result.success) {
      setForm({ title: "", description: "", location: "", urgency: "normal" });
      setEvidence(null);
      setIsTicketOpen(false);
      router.refresh();
    }
  }

  async function createAsset(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await createFacilityAssetAction({
      name: assetForm.name,
      category: assetForm.category,
      location: assetForm.location,
      teamId: assetForm.teamId || null,
      quantity: Number(assetForm.quantity),
    });
    setBusy(false);
    result.success ? toast.success("Aset inventaris tersimpan.") : toast.error(result.message ?? "Aset gagal disimpan.");
    if (result.success) {
      setAssetForm({ name: "", category: "", location: "", teamId: "", quantity: "1" });
      router.refresh();
    }
  }

  async function updateTicket(ticket: Ticket, status: "in_progress" | "resolved" | "closed" | "rejected") {
    const note = resolution[ticket.id] ?? (status === "in_progress" ? "Pengerjaan dimulai." : "");
    setBusy(true);
    const result = await updateFacilityTicketAction(ticket.id, status, note);
    setBusy(false);
    result.success ? toast.success("Status tiket diperbarui.") : toast.error(result.message ?? "Perubahan tiket gagal.");
    if (result.success) router.refresh();
  }

  async function updateAsset(asset: Asset, event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    const result = await updateFacilityAssetAction(asset.id, String(data.get("condition")) as Asset["condition"], String(data.get("status")) as Asset["status"], Number(data.get("quantity")));
    setBusy(false);
    result.success ? toast.success("Inventaris diperbarui.") : toast.error(result.message ?? "Perubahan inventaris gagal.");
    if (result.success) router.refresh();
  }

  const queues: Array<{ classification: Ticket["classification"]; title: string }> = [
    { classification: "repair", title: "Perlu Diperbaiki" },
    { classification: "procurement", title: "Perlu Dibeli Kembali / Pengadaan" },
  ];
  const visibleTickets = statusFilter === "all" ? tickets : tickets.filter((ticket) => ticket.status === statusFilter);
  const statusFilters: Array<{ value: typeof statusFilter; label: string }> = [
    { value: "all", label: "Semua" },
    { value: "open", label: TICKET_STATUS.open },
    { value: "in_progress", label: TICKET_STATUS.in_progress },
    { value: "resolved", label: TICKET_STATUS.resolved },
    { value: "closed", label: TICKET_STATUS.closed },
    { value: "rejected", label: TICKET_STATUS.rejected },
  ];
  const ticketColumns: ColumnDef<Ticket>[] = [
    { accessorKey: "title", header: "Tiket" },
    { accessorKey: "location", header: "Lokasi" },
    { accessorKey: "classification", header: "Kategori" },
    { accessorKey: "status", header: "Status", cell: ({ row }) => TICKET_STATUS[row.original.status] },
  ];

  return (
    <div className="relative flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,0.8fr)] lg:items-start">
      <div className="order-1 flex flex-wrap items-center justify-between gap-3 lg:col-span-2"><div><p className="text-sm font-semibold">Antrean sarpras</p><p className="text-xs text-muted-foreground">Tiket bergerak dari Open ke In Progress lalu Resolved/Closed.</p></div><button type="button" onClick={() => setIsTicketOpen(true)} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"><span aria-hidden="true" className="material-symbols-outlined mr-1 align-middle text-[18px]">add</span>Buat tiket</button></div>
      <ResponsiveDrawer open={isTicketOpen} onOpenChange={setIsTicketOpen} title="Buat tiket sarpras" description="Pilih jalur perbaikan atau pengadaan; foto bukti disimpan privat.">
      <form onSubmit={createTicket} className="grid gap-4 md:grid-cols-2" aria-label="Form tiket sarpras">
        <label className="text-sm">Judul<input required maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Kategori tindak lanjut<select value={classification} onChange={(event) => setClassification(event.target.value as Ticket["classification"])} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="repair">Perlu diperbaiki</option><option value="procurement">Perlu dibeli kembali / pengadaan</option></select></label>
        <label className="text-sm">Lokasi<input required maxLength={160} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
        <label className="text-sm">Urgensi<select value={form.urgency} onChange={(event) => setForm({ ...form, urgency: event.target.value as Ticket["urgency"] })} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="low">Rendah</option><option value="normal">Normal</option><option value="high">Tinggi</option><option value="urgent">Darurat</option></select></label>
        <label className="text-sm">Tim penanggung jawab<select required={requireTeamScope} value={teamId} onChange={(event) => setTeamId(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="">{requireTeamScope ? "Pilih tim Anda…" : "Organisasi / pilih tim"}</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        {classification === "repair" && <label className="text-sm">Aset terkait (opsional)<select value={assetId} onChange={(event) => setAssetId(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3"><option value="">Tidak tercatat di inventaris</option>{assets.filter((asset) => asset.status !== "retired" && (teamId ? !asset.team_id || asset.team_id === teamId : !asset.team_id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.asset_name} · {asset.location}</option>)}</select></label>}
        <label className="text-sm md:col-span-2">Deskripsi<textarea required minLength={5} maxLength={4000} rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-1 w-full rounded-lg border border-input bg-background p-3" /></label>
        <label className="text-sm md:col-span-2">Foto bukti (opsional)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} className="mt-1 block w-full rounded-lg border border-border bg-background p-2" /></label>
        <button type="submit" disabled={busy || (requireTeamScope && !teamId)} className="min-h-11 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">{busy ? "Menyimpan…" : "Kirim tiket"}</button>
        {message && <p role="status" aria-live="polite" className="self-center text-sm text-muted-foreground">{message}</p>}
      </form>
      </ResponsiveDrawer>

      {canManageAssets && <section className="order-3 space-y-4 rounded-2xl border border-border bg-card p-5 lg:col-start-2 lg:row-start-2 lg:order-none">
        <div><h2 className="text-lg font-semibold">Inventaris fasilitas</h2><p className="text-sm text-muted-foreground">Pengurus mengelola aset; koordinator hanya memperbarui tiket dalam tim aktif.</p></div>
        <form onSubmit={createAsset} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm">Nama aset<input required value={assetForm.name} onChange={(event) => setAssetForm({ ...assetForm, name: event.target.value })} className="mt-1 h-10 w-full rounded border border-input bg-background px-2" /></label>
          <label className="text-sm">Kategori<input required value={assetForm.category} onChange={(event) => setAssetForm({ ...assetForm, category: event.target.value })} className="mt-1 h-10 w-full rounded border border-input bg-background px-2" /></label>
          <label className="text-sm">Lokasi<input required value={assetForm.location} onChange={(event) => setAssetForm({ ...assetForm, location: event.target.value })} className="mt-1 h-10 w-full rounded border border-input bg-background px-2" /></label>
          <label className="text-sm">Tim<select value={assetForm.teamId} onChange={(event) => setAssetForm({ ...assetForm, teamId: event.target.value })} className="mt-1 h-10 w-full rounded border border-input bg-background px-2"><option value="">Organisasi</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
          <div className="flex items-end gap-2"><input aria-label="Jumlah aset" type="number" min="0" value={assetForm.quantity} onChange={(event) => setAssetForm({ ...assetForm, quantity: event.target.value })} className="h-10 w-20 rounded border border-input bg-background px-2" /><button type="submit" disabled={busy} className="h-10 flex-1 rounded bg-primary px-3 text-primary-foreground">Tambah aset</button></div>
        </form>
        <div className="divide-y divide-border">{assets.map((asset) => <form key={asset.id} onSubmit={(event) => void updateAsset(asset, event)} className="grid gap-2 py-3 sm:grid-cols-5 sm:items-end"><div><p className="font-medium">{asset.asset_name}</p><p className="text-xs text-muted-foreground">{asset.asset_category} · {asset.location}</p></div><label className="text-xs">Kondisi<select name="condition" defaultValue={asset.condition} className="mt-1 h-9 w-full rounded border border-input bg-background px-2"><option value="baik">Baik</option><option value="perlu_perbaikan">Perlu perbaikan</option><option value="rusak">Rusak</option></select></label><label className="text-xs">Status<select name="status" defaultValue={asset.status} className="mt-1 h-9 w-full rounded border border-input bg-background px-2"><option value="active">Aktif</option><option value="maintenance">Perawatan</option><option value="retired">Pensiun</option></select></label><label className="text-xs">Jumlah<input name="quantity" type="number" min="0" defaultValue={asset.quantity} className="mt-1 h-9 w-full rounded border border-input bg-background px-2" /></label><button type="submit" disabled={busy} className="h-9 rounded border border-border px-3 text-sm">Simpan aset</button></form>)}</div>
      </section>}

      <section className={`order-1 space-y-4 rounded-2xl border border-border bg-card p-5 lg:col-start-1 lg:row-start-1 lg:order-none ${canManageAssets ? "lg:row-span-2" : ""}`}>
        <div><h2 className="text-lg font-semibold">Tiket perbaikan & pengadaan</h2><p className="text-sm text-muted-foreground">Antrean perbaikan dan pengadaan ditampilkan terpisah.</p></div>
        <DataTable columns={ticketColumns} data={visibleTickets} searchPlaceholder="Cari tiket sarpras..." emptyMessage="Belum ada tiket sarpras." getStatus={(row) => row.status} statusFilter={statusFilter} onStatusFilterChange={(value) => setStatusFilter(value as typeof statusFilter)} statusTabs={statusFilters} />
        <div role="tablist" aria-label="Filter status tiket sarpras" className="flex gap-2 overflow-x-auto pb-1">
          {statusFilters.map((filter) => {
            const count = filter.value === "all" ? tickets.length : tickets.filter((ticket) => ticket.status === filter.value).length;
            return <button key={filter.value} type="button" role="tab" aria-selected={statusFilter === filter.value} onClick={() => setStatusFilter(filter.value)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${statusFilter === filter.value ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}>{filter.label} <span className="ml-1 tabular-nums opacity-75">{count}</span></button>;
          })}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">{queues.map((queue) => {
          const queueTickets = visibleTickets.filter((ticket) => ticket.classification === queue.classification);
          const hasQueueTickets = tickets.some((ticket) => ticket.classification === queue.classification);
          return <div key={queue.classification} className="space-y-3"><h3 className="font-semibold">{queue.title} <span className="tabular-nums text-xs text-muted-foreground">({queueTickets.length})</span></h3>
            {queueTickets.length ? queueTickets.map((ticket) => <article key={ticket.id} className="space-y-3 rounded-xl border border-border p-4">
              <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{ticket.title}</p><p className="text-xs text-muted-foreground">{ticket.location} · {ticket.urgency}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{TICKET_STATUS[ticket.status]}</span></div>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{ticket.description}</p>
              {ticket.evidence_file_id && <a href={`/api/files/${ticket.evidence_file_id}`} className="inline-flex rounded-lg border border-border px-3 py-2 text-sm">Lihat bukti privat</a>}
              {ticket.resolution && <p className="rounded-lg bg-muted/40 p-3 text-sm">Tindak lanjut: {ticket.resolution}</p>}
              {(ticket.status === "open" || ticket.status === "in_progress") && <div className="flex flex-wrap gap-2"><input value={resolution[ticket.id] ?? ""} onChange={(event) => setResolution({ ...resolution, [ticket.id]: event.target.value })} placeholder={ticket.status === "open" ? "Catatan proses" : "Catatan penyelesaian"} className="min-h-10 min-w-48 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />{canAdvanceFacilityTicket(ticket.status, "in_progress") && <button type="button" disabled={busy} onClick={() => void updateTicket(ticket, "in_progress")} className="rounded-lg border border-border px-3 py-2 text-sm">Mulai</button>}{canAdvanceFacilityTicket(ticket.status, "resolved") && <button type="button" disabled={busy} onClick={() => void updateTicket(ticket, "resolved")} className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Selesaikan</button>}{canManageAssets && canAdvanceFacilityTicket(ticket.status, "rejected") && <button type="button" disabled={busy} onClick={() => void updateTicket(ticket, "rejected")} className="rounded-lg border border-border px-3 py-2 text-sm">Tolak</button>}</div>}
            </article>) : <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">{hasQueueTickets ? "Tidak ada tiket dengan status ini." : "Belum ada antrean."}</p>}
          </div>;
        })}</div>
      </section>
    </div>
  );
}
