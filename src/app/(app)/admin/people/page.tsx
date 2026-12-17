"use client";

import * as React from "react";
import { useIdentity } from "@/components/auth/identity-context";
import { getPeopleAction, getTeamsAction, addTeamMemberAction, removeTeamMemberAction, assignReviewerAction, setTeamCoordinatorAction } from "@/modules/people/actions";
import type { PersonProfile, TeamStructureItem } from "@/modules/people/types";
import { UnauthorizedState } from "@/components/ui/unauthorized-state";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { cacheKeys, invalidateDirectory } from "@/lib/cache-keys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable } from "@/components/ui/data-table";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsString, useQueryState } from "nuqs";

export default function AdminPeoplePage() {
  const { user } = useIdentity();
  const queryClient = useQueryClient();
  // PPL-01 / CACHE-01 Batch 3: `people:list` and `teams:structure` were global Map entries shared by
  // every account in the browser. They now carry this session and its active role, which is what
  // /tim reads under the same key.
  const peopleQuery = useQuery({ queryKey: cacheKeys.people(user), queryFn: getPeopleAction });
  const teamsQuery = useQuery({ queryKey: cacheKeys.teams(user), queryFn: getTeamsAction });
  const people = React.useMemo<PersonProfile[]>(() => peopleQuery.data ?? [], [peopleQuery.data]);
  const teams = React.useMemo<TeamStructureItem[]>(() => teamsQuery.data ?? [], [teamsQuery.data]);
  const loading = peopleQuery.isLoading || teamsQuery.isLoading;
  const loadError = peopleQuery.error?.message || teamsQuery.error?.message || null;
  const [notice, setNotice] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [memberForm, setMemberForm] = React.useState({ teamId: "", userId: "", teamRole: "member" as "member" | "coordinator" | "assistant" });
  const [reviewerForm, setReviewerForm] = React.useState({ revieweeId: "", reviewerId: "" });
  const [peopleSearch, setPeopleSearch] = useQueryState("q", parseAsString.withDefault(""));

  React.useEffect(() => {
    if (peopleQuery.data && teamsQuery.data) {
      const peopleData = peopleQuery.data;
      const teamsData = teamsQuery.data;
      setMemberForm((current) => ({ ...current, teamId: current.teamId || teamsData[0]?.id || "", userId: current.userId || peopleData[0]?.id || "" }));
      setReviewerForm((current) => ({ ...current, revieweeId: current.revieweeId || peopleData[0]?.id || "", reviewerId: current.reviewerId || peopleData[1]?.id || "" }));
    }
  }, [peopleQuery.data, teamsQuery.data]);

  const reload = () => {
    void invalidateDirectory(queryClient, user);
  };
  const visiblePeople = React.useMemo(() => {
    const query = peopleSearch.trim().toLocaleLowerCase("id-ID");
    if (!query) return people;
    return people.filter((person) => [
      person.name,
      person.memberTypeLabel,
      person.teamName,
      person.primaryReviewerName,
    ].some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(query)));
  }, [people, peopleSearch]);
  const peopleColumns: ColumnDef<PersonProfile>[] = [
    { accessorKey: "name", header: "Nama" },
    { accessorKey: "memberTypeLabel", header: "Kategori" },
    { accessorKey: "teamName", header: "Tim", cell: ({ row }) => row.original.teamName || "Belum ditempatkan" },
    { accessorKey: "primaryReviewerName", header: "Reviewer", cell: ({ row }) => row.original.primaryReviewerName || "Belum ditetapkan" },
  ];

  if (loading) return <div className="min-h-[360px] grid place-items-center"><LoadingSpinner size="lg" /></div>;
  // PPL-01: §3.7 grants yayasan team.member.manage / team.coordinator.set /
  // reviewer.assign, and a grant can live in roles[] instead of the primary role.
  const heldRoles = new Set<string>([user.role, ...(user.roles || [])].filter(Boolean) as string[]);
  if (!["super_admin", "yayasan", "pengurus"].some((role) => heldRoles.has(role))) {
    return <UnauthorizedState requiredRole="Super Admin / Yayasan / Pengurus" />;
  }

  const submitMember = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const selectedPerson = people.find((person) => person.id === memberForm.userId);
      const result = memberForm.teamRole === "coordinator"
        ? await setTeamCoordinatorAction(memberForm.teamId, memberForm.userId, selectedPerson?.name || "Anggota")
        : await addTeamMemberAction(memberForm);
      setNotice(result.message);
      result.success ? toast.success(result.message) : toast.error(result.message);
      if (result.success) reload();
    } catch {
      setNotice("Gagal menyimpan keanggotaan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };
  const removeMember = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await removeTeamMemberAction(memberForm.teamId, memberForm.userId);
      setNotice(result.message);
      result.success ? toast.success(result.message) : toast.error(result.message);
      if (result.success) reload();
    } catch {
      setNotice("Gagal mengakhiri keanggotaan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };
  const submitReviewer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await assignReviewerAction(reviewerForm);
      setNotice(result.message);
      result.success ? toast.success(result.message) : toast.error(result.message);
      if (result.success) reload();
    } catch {
      setNotice("Gagal menetapkan reviewer. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-page mx-auto grid w-full max-w-6xl gap-6 pb-20 lg:grid-cols-[minmax(0,1.25fr)_minmax(19rem,0.85fr)] lg:items-start">
      <header className="lg:col-span-2"><h1 className="text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">Kelola anggota, tim, dan reviewer</h1><p className="mt-1 text-sm text-muted-foreground">Setiap perubahan keanggotaan ditutup secara historis, bukan menghapus catatan lama.</p></header>
      {notice && <div className="rounded-xl border border-primary/30 bg-accent/30 p-3 text-sm text-on-surface lg:col-span-2" aria-live="polite">{notice}</div>}
      {loadError && <div className="rounded-xl border border-error/30 bg-error-container/30 p-3 text-sm text-error lg:col-span-2" role="alert">{loadError} <button type="button" className="ml-2 underline" onClick={reload}>Coba lagi</button></div>}
      <div className="order-2 grid grid-cols-1 gap-5 lg:col-start-2 lg:grid-cols-1">
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4"><div><h2 className="font-semibold text-on-surface">Kelola keanggotaan tim</h2><p className="text-xs text-muted-foreground mt-1">Koordinator utama hanya dapat dikelola satu per tim melalui aturan atomik. Pengakhiran menyimpan riwayat.</p></div><form onSubmit={submitMember} className="space-y-3"><label className="block text-xs text-muted-foreground">Anggota<select value={memberForm.userId} onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })} className="mt-1 w-full h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm">{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label className="block text-xs text-muted-foreground">Tim<select value={memberForm.teamId} onChange={(e) => setMemberForm({ ...memberForm, teamId: e.target.value })} className="mt-1 w-full h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm">{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label><label className="block text-xs text-muted-foreground">Peran tim<select value={memberForm.teamRole} onChange={(e) => setMemberForm({ ...memberForm, teamRole: e.target.value as typeof memberForm.teamRole })} className="mt-1 w-full h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm"><option value="member">Anggota</option><option value="assistant">Asisten</option><option value="coordinator">Koordinator</option></select></label><div className="flex flex-wrap gap-2"><button type="submit" disabled={submitting} className="h-10 px-4 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-50">Simpan keanggotaan</button><button type="button" onClick={removeMember} disabled={submitting} className="h-10 px-4 rounded-lg border border-border text-xs font-semibold text-error hover:bg-error-container/30 disabled:opacity-50">Akhiri keanggotaan</button></div></form></section>
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4"><div><h2 className="font-semibold text-on-surface">Tetapkan reviewer utama</h2><p className="text-xs text-muted-foreground mt-1">Assignment baru menutup assignment aktif sebelumnya tanpa kehilangan riwayat.</p></div><form onSubmit={submitReviewer} className="space-y-3"><label className="block text-xs text-muted-foreground">Reviewee<select value={reviewerForm.revieweeId} onChange={(e) => setReviewerForm({ ...reviewerForm, revieweeId: e.target.value })} className="mt-1 w-full h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm">{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label className="block text-xs text-muted-foreground">Reviewer<select value={reviewerForm.reviewerId} onChange={(e) => setReviewerForm({ ...reviewerForm, reviewerId: e.target.value })} className="mt-1 w-full h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm">{people.filter((person) => person.id !== reviewerForm.revieweeId).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><button type="submit" disabled={submitting} className="h-10 px-4 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-50">Tetapkan reviewer</button></form></section>
      </div>
      <section className="order-1 min-w-0 overflow-hidden rounded-2xl border border-border bg-card lg:col-start-1">
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-semibold text-on-surface">Daftar anggota aktif</h2><p className="mt-1 text-xs text-muted-foreground">{visiblePeople.length} dari {people.length} profil sesuai scope akun.</p></div>
          <label className="w-full text-xs text-muted-foreground sm:max-w-xs">Cari anggota
            <input type="search" value={peopleSearch} onChange={(event) => setPeopleSearch(event.target.value)} placeholder="Nama, tim, atau reviewer" className="mt-1 h-10 w-full rounded-lg border border-border bg-surface-container-low px-3 text-sm text-on-surface placeholder:text-muted-foreground" />
          </label>
        </div>
        <div className="p-5"><DataTable columns={peopleColumns} data={visiblePeople} searchPlaceholder="Cari anggota..." emptyMessage="Tidak ada anggota yang cocok." /></div>
        <div className="divide-y divide-border lg:max-h-[68vh] lg:overflow-y-auto">
          {visiblePeople.map((person) => <div key={person.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-sm font-medium text-on-surface">{person.name}</p><p className="text-xs text-muted-foreground">{person.memberTypeLabel} · {person.teamName || "Belum ditempatkan"} · Reviewer: {person.primaryReviewerName || "Belum ditetapkan"}</p></div><span className="shrink-0 rounded-full bg-surface-container px-2 py-1 text-[11px] text-muted-foreground">{person.dutyFlags.reportRequired ? "Wajib lapor" : "Tanpa laporan"}</span></div>)}
          {visiblePeople.length === 0 && <p className="px-5 py-8 text-center text-sm text-muted-foreground" role="status">Tidak ada anggota yang cocok dengan pencarian.</p>}
        </div>
      </section>
    </div>
  );
}
