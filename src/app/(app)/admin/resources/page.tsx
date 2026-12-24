"use client";

import * as React from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { UnauthorizedState } from "@/components/ui/unauthorized-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useIdentity } from "@/components/auth/identity-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cacheKeys, invalidateResources } from "@/lib/cache-keys";
import {
  getResourceAdminListAction,
  getResourceCategoryOptionsAction,
  getResourceRevisionsAction,
  getResourceRuleOptionsAction,
  getResourceVisibilityRulesAction,
  importResourcesCsvAction,
  restoreResourceRevisionAction,
  saveResourceAction,
  uploadResourceDocumentAction,
  setResourceArchiveAction,
  setResourceVisibilityRulesAction,
} from "@/modules/library/actions";
import type { ResourceAdminInput, ResourceRevisionItem, ResourceRuleOptions } from "@/modules/library/types";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

const EMPTY_FORM: ResourceAdminInput = {
  name: "",
  slug: "",
  description: "",
  categoryId: null,
  officialUrl: null,
  visibility: "internal",
  status: "draft",
  tags: [],
  accessSetup: "",
  howToUse: "",
  workflowExamples: "",
  limitationsCautions: "",
  officialSources: "",
  documentationStatus: "",
};

export default function AdminResourcesPage() {
  const { user } = useIdentity();
  // CACHE-01 Batch 3: the admin console read `admin:resources-list` from a global Map, so a second
  // account opening this page in the same browser could be served the first one's rows.
  const queryClient = useQueryClient();
  const listQuery = useQuery({ queryKey: cacheKeys.adminResources(user), queryFn: getResourceAdminListAction });
  const categoriesQuery = useQuery({
    queryKey: cacheKeys.adminResourceCategories(user),
    queryFn: getResourceCategoryOptionsAction,
  });
  const resources = listQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const [form, setForm] = React.useState<ResourceAdminInput>(EMPTY_FORM);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [revisions, setRevisions] = React.useState<ResourceRevisionItem[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [importCsv, setImportCsv] = React.useState("");
  const [importFileName, setImportFileName] = React.useState("resources.csv");
  const [importFeedback, setImportFeedback] = React.useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<(ResourceAdminInput & { id: string; updatedAt: string }) | null>(null);
  const [archiving, setArchiving] = React.useState(false);
  const [ruleOptions, setRuleOptions] = React.useState<ResourceRuleOptions | null>(null);
  const [ruleRoleKeys, setRuleRoleKeys] = React.useState<string[]>([]);
  const [ruleTeamIds, setRuleTeamIds] = React.useState<string[]>([]);
  const [rulesSaving, setRulesSaving] = React.useState(false);
  const [documentUploading, setDocumentUploading] = React.useState(false);

  const loading = listQuery.isLoading || categoriesQuery.isLoading;
  const loadError = listQuery.error ?? categoriesQuery.error;
  React.useEffect(() => {
    if (loadError) setNotice("Data resource belum dapat dimuat. Silakan coba lagi.");
  }, [loadError]);

  const invalidateUserResources = () => {
    // Only the santri-facing keys go here: this console's own list is re-read explicitly after a
    // save because the form re-selects the saved row out of that result.
    void invalidateResources(queryClient, user);
  };

  if (loading) return <div className="min-h-[360px] grid place-items-center"><LoadingSpinner size="lg" /></div>;
  if (!hasAnyRole(user, ["super_admin", "yayasan", "pengurus"])) {
    return <UnauthorizedState requiredRole="Super Admin / Yayasan / Pengurus" />;
  }

  // PERMISSIONS.md §3.2: library.import.run is exclusive to super_admin, while
  // the rest of this admin surface stays shared with yayasan and pengurus.
  const canRunImport = hasAnyRole(user, ["super_admin"]);

  const loadRules = async (resourceId: string) => {
    try {
      const [options, rules] = await Promise.all([
        ruleOptions ? Promise.resolve(ruleOptions) : getResourceRuleOptionsAction(),
        getResourceVisibilityRulesAction(resourceId),
      ]);
      setRuleOptions(options);
      setRuleRoleKeys(rules?.roleKeys ?? []);
      setRuleTeamIds(rules?.teamIds ?? []);
    } catch {
      setNotice("Aturan visibilitas resource belum dapat dimuat.");
    }
  };

  const selectResource = async (resource: ResourceAdminInput & { id: string; updatedAt: string }) => {
    setEditingId(resource.id);
    setForm(resource);
    setRuleRoleKeys([]);
    setRuleTeamIds([]);
    try {
      setRevisions(await getResourceRevisionsAction(resource.id));
    } catch {
      setRevisions([]);
      setNotice("Riwayat revisi belum dapat dimuat.");
    }
    if (resource.visibility === "restricted") await loadRules(resource.id);
  };

  const updateField = <K extends keyof ResourceAdminInput>(key: K, value: ResourceAdminInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveResourceAction(editingId, { ...form, tags: form.tags });
      setNotice(result.message);
      if (result.success) {
        // The old refresh() handed the rows back and the form re-selected from them; refetch()
        // hands back the query result, so the dereference has to be explicit.
        const listResult = await listQuery.refetch();
        const items = listResult.data;
        setEditingId(result.id || editingId);
        if (result.id) {
          const saved = items?.find((item) => item.id === result.id);
          if (saved) setForm(saved);
          setRevisions(await getResourceRevisionsAction(result.id));
          if (form.visibility === "restricted") await loadRules(result.id);
        }
        invalidateUserResources();
      }
    } catch {
      setNotice("Resource belum dapat disimpan. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const uploadDocument = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setDocumentUploading(true);
    try {
      const payload = new FormData(); payload.set("file", file); if (editingId) payload.set("resourceId", editingId); payload.set("visibility", form.visibility);
      const result = await uploadResourceDocumentAction(payload);
      setNotice(result.message);
      if (result.success && result.url) updateField("officialUrl", result.url);
    } catch { setNotice("Dokumen belum dapat diunggah. Silakan coba lagi."); }
    finally { setDocumentUploading(false); event.target.value = ""; }
  };

  const archive = (resource: ResourceAdminInput & { id: string; updatedAt: string }) => {
    setArchiveTarget(resource);
  };

  const saveRules = async () => {
    if (!editingId || rulesSaving) return;
    setRulesSaving(true);
    try {
      const result = await setResourceVisibilityRulesAction(editingId, ruleRoleKeys, ruleTeamIds);
      setNotice(result.message);
      if (result.success) {
        await loadRules(editingId);
        invalidateUserResources();
      }
    } catch {
      setNotice("Aturan visibilitas resource belum dapat disimpan.");
    } finally {
      setRulesSaving(false);
    }
  };

  const toggleRule = (current: string[], value: string) =>
    current.includes(value) ? current.filter((item) => item !== value) : [...current, value];

  const confirmArchive = async () => {
    if (!archiveTarget || archiving) return;
    setArchiving(true);
    try {
      const result = await setResourceArchiveAction(archiveTarget.id, archiveTarget.status !== "archived");
      setNotice(result.message);
      if (result.success) {
        await listQuery.refetch();
        invalidateUserResources();
      }
    } catch {
      setNotice("Status arsip belum dapat diubah. Silakan coba lagi.");
    } finally {
      setArchiving(false);
      setArchiveTarget(null);
    }
  };

  const restoreRevision = async (revision: ResourceRevisionItem) => {
    if (!editingId) return;
    try {
      const result = await restoreResourceRevisionAction(editingId, revision.id);
      setNotice(result.message);
      if (result.success) {
        const listResult = await listQuery.refetch();
        const items = listResult.data;
        const saved = items?.find((item) => item.id === editingId);
        if (saved) setForm(saved);
        setRevisions(await getResourceRevisionsAction(editingId));
        invalidateUserResources();
      }
    } catch {
      setNotice("Revisi belum dapat dipulihkan. Silakan coba lagi.");
    }
  };

  const importCsvResources = async () => {
    setImportFeedback(null);
    try {
      const result = await importResourcesCsvAction(importFileName, importCsv);
      setImportFeedback(`${result.message}${result.errors.length ? ` ${result.errors.slice(0, 3).join(" ")}` : ""}`);
      if (result.importedRows > 0) {
        await listQuery.refetch();
        setImportCsv("");
        invalidateUserResources();
      }
    } catch {
      setImportFeedback("Impor CSV belum dapat diproses. Silakan coba lagi.");
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-20">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">LIB-ADMIN · Resource Library</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface mt-1">Kelola Resource Library</h1>
        <p className="text-sm text-muted-foreground mt-1">Buat, ubah, publikasikan, arsipkan, dan pulihkan resource tanpa menghapus riwayat revisi.</p>
      </header>
      {notice && <div className="rounded-xl border border-primary/30 bg-accent/30 p-3 text-sm" aria-live="polite">{notice}</div>}

      {canRunImport && (
      <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div><h2 className="font-semibold">Impor Everything Library dari CSV</h2><p className="text-xs text-muted-foreground mt-1">Gunakan header: <code>name,slug,description,category_slug,tags,access_setup,how_to_use,workflow_examples,limitations_cautions,official_sources,documentation_status</code>. Pisahkan banyak tag dengan koma atau <code>|</code>.</p></div>
        <input value={importFileName} onChange={(event) => setImportFileName(event.target.value)} placeholder="Nama file" className="h-10 w-full rounded-lg border border-border bg-surface-container-low px-3 text-sm" />
        <textarea value={importCsv} onChange={(event) => setImportCsv(event.target.value)} rows={5} placeholder="name,slug,description,category_slug,tags\nSupabase,supabase,Database,database-backend,Postgres|RLS" className="w-full rounded-lg border border-border bg-surface-container-low px-3 py-2 font-mono text-xs" />
        <div className="flex items-center gap-3"><button type="button" disabled={!importCsv.trim()} onClick={() => void importCsvResources()} className="h-10 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50">Validasi &amp; impor</button>{importFeedback && <p className="text-xs text-muted-foreground" aria-live="polite">{importFeedback}</p>}</div>
      </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(360px,1.1fr)] gap-5 items-start">
        <section className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between gap-3">
            <div><h2 className="font-semibold">Daftar resource</h2><p className="text-xs text-muted-foreground mt-1">{resources.length} resource terdaftar</p></div>
            <button type="button" onClick={() => { setEditingId(null); setForm(EMPTY_FORM); setRevisions([]); }} className="h-9 px-3 rounded-lg bg-primary text-on-primary text-xs font-semibold">Resource baru</button>
          </div>
          <div className="divide-y divide-border">
            {resources.map((resource) => (
              <div key={resource.id} className={`p-4 flex items-start justify-between gap-3 ${editingId === resource.id ? "bg-accent/30" : ""}`}>
                <button type="button" onClick={() => void selectResource(resource)} className="text-left min-w-0 flex-1">
                  <p className="font-medium text-sm truncate">{resource.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">{resource.slug} · {resource.status} · {resource.visibility}</p>
                </button>
                <button type="button" onClick={() => void archive(resource)} className="text-xs text-error hover:underline whitespace-nowrap">
                  {resource.status === "archived" ? "Jadikan draft" : "Arsipkan"}
                </button>
              </div>
            ))}
            {resources.length === 0 && <p className="p-5 text-sm text-muted-foreground">Belum ada resource di database.</p>}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-3 mb-4"><div><h2 className="font-semibold">{editingId ? "Edit resource" : "Resource baru"}</h2><p className="text-xs text-muted-foreground mt-1">Setiap simpan membuat snapshot revisi.</p></div>{editingId && <span className="text-[11px] font-mono text-muted-foreground">{editingId.slice(0, 8)}</span>}</div>
          <form onSubmit={save} className="space-y-3">
            <input required value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Nama resource" className="w-full h-10 rounded-lg border border-border bg-surface-container-low px-3 text-sm" />
            <input required value={form.slug} onChange={(e) => updateField("slug", e.target.value)} placeholder="slug-resource" className="w-full h-10 rounded-lg border border-border bg-surface-container-low px-3 text-sm font-mono" />
            <RichTextEditor value={form.description} onChange={(value) => updateField("description", value)} placeholder="Deskripsi resource" />
            <div className="grid grid-cols-2 gap-3"><select value={form.categoryId || ""} onChange={(e) => updateField("categoryId", e.target.value || null)} className="h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm"><option value="">Tanpa kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select><input value={form.officialUrl || ""} onChange={(e) => updateField("officialUrl", e.target.value)} placeholder="URL resmi" className="h-10 rounded-lg border border-border bg-surface-container-low px-3 text-sm" /></div>
            <div className="grid grid-cols-2 gap-3"><select value={form.status} onChange={(e) => updateField("status", e.target.value as ResourceAdminInput["status"])} className="h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm"><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select><select value={form.visibility} onChange={(e) => updateField("visibility", e.target.value as ResourceAdminInput["visibility"])} className="h-10 rounded-lg border border-border bg-surface-container-low px-2 text-sm"><option value="internal">Internal</option><option value="restricted">Restricted</option></select></div>
            <label className="block rounded-lg border border-dashed border-border bg-surface-container-low p-3 text-xs text-muted-foreground">Dokumen/PDF resource <input type="file" accept="application/pdf,.doc,.docx,.xlsx" onChange={(event) => void uploadDocument(event)} disabled={documentUploading} className="mt-2 block w-full text-sm text-on-surface" />{documentUploading ? "Mengunggah…" : form.officialUrl?.startsWith("/api/files/") ? <span className="mt-1 block text-success">Dokumen tersimpan sebagai lampiran aman.</span> : "Maksimal 10 MB; disimpan melalui Google Drive."}</label>
            <input value={form.tags.join(", ")} onChange={(e) => updateField("tags", e.target.value.split(","))} placeholder="Tag, pisahkan dengan koma" className="w-full h-10 rounded-lg border border-border bg-surface-container-low px-3 text-sm" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{(["accessSetup", "howToUse", "workflowExamples", "limitationsCautions", "officialSources", "documentationStatus"] as const).map((field) => <textarea key={field} value={form[field] || ""} onChange={(e) => updateField(field, e.target.value)} placeholder={field} rows={3} className="w-full rounded-lg border border-border bg-surface-container-low px-3 py-2 text-sm" />)}</div>
            <button disabled={saving} type="submit" className="h-10 px-4 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-50">{saving ? "Menyimpan…" : "Simpan resource"}</button>
          </form>
          {editingId && form.visibility === "restricted" && (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Aturan akses restricted</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Resource <code>restricted</code> hanya terbuka bagi peran atau tim yang didaftarkan di sini. Tanpa satu aturan pun, tidak ada peran yang dapat membacanya — termasuk Super Admin.
              </p>
              {!ruleOptions ? (
                <button type="button" onClick={() => void loadRules(editingId)} className="mt-3 h-9 px-3 rounded-lg border border-border text-xs font-semibold">Muat aturan</button>
              ) : (
                <div className="mt-3 space-y-4">
                  <fieldset>
                    <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Peran</legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ruleOptions.roles.map((role) => (
                        <label key={role.key} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${ruleRoleKeys.includes(role.key) ? "border-primary bg-accent/40" : "border-border"}`}>
                          <input type="checkbox" className="accent-primary" checked={ruleRoleKeys.includes(role.key)} onChange={() => setRuleRoleKeys((current) => toggleRule(current, role.key))} />
                          {role.name}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Tim</legend>
                    {ruleOptions.teams.length === 0 ? (
                      <p className="mt-2 text-xs text-muted-foreground">Belum ada tim aktif untuk dijadikan aturan.</p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {ruleOptions.teams.map((team) => (
                          <label key={team.id} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${ruleTeamIds.includes(team.id) ? "border-primary bg-accent/40" : "border-border"}`}>
                            <input type="checkbox" className="accent-primary" checked={ruleTeamIds.includes(team.id)} onChange={() => setRuleTeamIds((current) => toggleRule(current, team.id))} />
                            {team.name}
                          </label>
                        ))}
                      </div>
                    )}
                  </fieldset>
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => void saveRules()} disabled={rulesSaving} className="h-10 px-4 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-50">{rulesSaving ? "Menyimpan…" : "Simpan aturan"}</button>
                    <span className="text-[11px] text-muted-foreground">{ruleRoleKeys.length + ruleTeamIds.length} aturan aktif · {ruleRoleKeys.length} peran · {ruleTeamIds.length} tim</span>
                  </div>
                </div>
              )}
            </div>
          )}
          {editingId && revisions.length > 0 && <div className="mt-6 border-t border-border pt-4"><h3 className="text-sm font-semibold">Riwayat revisi</h3><div className="mt-2 space-y-2">{revisions.map((revision) => <div key={revision.id} className="flex items-center justify-between gap-2 text-xs"><span>Revisi {revision.revisionNo} · {new Date(revision.changedAt).toLocaleString("id-ID")}</span><button type="button" onClick={() => void restoreRevision(revision)} className="text-primary hover:underline">Pulihkan</button></div>)}</div></div>}
        </section>
      </div>
      <ConfirmDialog
        isOpen={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void confirmArchive()}
        title={archiveTarget?.status === "archived" ? "Jadikan resource ini draft?" : "Arsipkan resource ini?"}
        description={archiveTarget ? `Resource "${archiveTarget.name}" akan ${archiveTarget.status === "archived" ? "dikembalikan ke draft" : "diarsipkan dan disembunyikan dari pengguna"}. Riwayat revisi tetap tersimpan.` : undefined}
        confirmLabel={archiveTarget?.status === "archived" ? "Jadikan Draft" : "Arsipkan"}
        variant="warning"
        isLoading={archiving}
      />
    </div>
  );
}
