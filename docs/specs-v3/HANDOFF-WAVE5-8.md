# Handoff Wave 5–8 — IDAROH

## Snapshot

- Checkpoint ditulis 2026-11-29 pada branch `feat/idaroh-v3-wave5-8-overhaul`.
- Repo berada di worktree terisolasi; tidak ada push ke `origin/main`, `supabase db push --remote`, atau pemanggilan endpoint produksi.
- Tujuan checkpoint ini menghentikan implementasi setelah satu unit kerja stabil dan memberi sesi berikutnya bukti serta titik lanjut yang presisi.

## Status Git & Branch

- Branch aktif: `feat/idaroh-v3-wave5-8-overhaul`.
- Base kerja: `711331b` (`Merge pull request #27 from serenusdev/perf/dub1-region-batch-queries-and-auth-chain`).
- Commit kode: `b36fa90 feat: checkpoint Wave 5-7 scoped workflows` — 98 file, 11.676 insertions, 2.192 deletions; trailer co-author Junie sudah disertakan.
- `git status --short` bersih setelah commit kode; dokumen handoff ini dibuat sebagai commit dokumentasi terpisah.
- Tidak ada berkas `.bak`/`.zip` yang di-stage atau diubah.
- `PERMISSIONS.md`, `src/modules/reports/actions.ts`, `src/lib/db/reader.ts`, migrasi lama, dan trigger/rollback append-only `audit_logs` tidak disentuh.

## Progres terhadap `plan.md` dan `docs/specs-v3/`

| Step | Status di plan | Progres aktual | Bukti / batas verifikasi |
|---|---|---|---|
| Step 1 — fondasi storage, izin, telemetry | **Selesai & Teruji** (plan marker `✓`) | Drive OAuth2 refresh token pemilik + service-account Shared Drive fallback; avatar `public_cached`; date-key WIB; analytics menggunakan reader read-only dengan scope; menu Wave 5–8 dan delta izin. | TypeScript dan Vitest lulus. Gate lint wrapper dan DB lokal tetap terhalang sebagaimana dicatat di bawah. |
| Step 2 — Master Santri, Rapor, Mutaba’ah | **Sedang Berjalan (Parsial)** (plan marker `!`) | Assignment eksplisit `student_team_assignments`; NIS database-generated dan `profile_id` nullable; rubrik/empat blok, roster, auto-save, Smart Scan preview/konfirmasi, Auto-Sync melalui `ReadonlyKysely`, PDF empat blok dengan QR grafis, verifikasi publik minimal, worker Inngest durable + `batch_jobs`, Mutaba’ah search/filter/riwayat. Yayasan hanya mengunduh ZIP completed berisi rapor published. | TypeScript/Vitest/build lulus; pgTAP, replay migrasi dan rollback belum dapat dijalankan karena Supabase lokal tidak tersedia. |
| Step 3 — E-Tasrih, Pelanggaran, Sarpras | **Sedang Berjalan (Parsial)** (plan marker `!`) | E-Tasrih P/K scope, approval tanpa self-review, QR kamera + fallback; Pelanggaran dengan poin DB-generated, tindak lanjut dan bukti Drive; Sarpras dengan inventaris P-only, antrean perbaikan/pengadaan, bukti Drive privat. | TypeScript/Vitest/build lulus. PgTAP/rollback replay dan Playwright belum dijalankan. |
| Step 4 — Kesehatan Gemini, Aspirasi Anonim | **Sedang Berjalan (Parsial)** (plan marker `*`) | RPC/log kesehatan berscope, exception presensi sakit WIB, Gemini server-only dengan timeout/structured output/red flags/disclaimer dan fallback manual; aspirasi tanpa kolom sender/IP, hash tracking, limit harian, audit actorless `actor_name='Anonim'`, queue review dan ringkasan Gemini. | TypeScript/Vitest/build lulus; AI provider tidak dipanggil live, pgTAP belum dapat dijalankan. |
| Step 5 — Keuangan & Portal Wali | **Belum Dikerjakan** (plan pending) | Belum ada ledger/syahriyah, halaman `/keuangan`, halaman `/wali`, query/unduhan wali, atau pengumuman terarah Wave 8. `guardian_profile_id` dan pembatasan report-card published sudah tersedia dari schema/migrasi sebelumnya, tetapi portal belum dibuat. | Belum diuji karena implementasi belum dimulai. |

**Kondisi dokumen spesifikasi:** enam dokumen `docs/specs-v3/` pernah ditinjau dalam konteks sesi, tetapi direktori tersebut tidak ada pada worktree branch ini (`glob_search docs/specs-v3/*.md` tidak menemukan file sebelum handoff dibuat). File handoff ini menjadi file pertama di direktori tersebut; sesi lanjutan perlu memastikan dokumen sumber tersedia kembali sebelum menafsirkan detail yang belum tercatat di bawah.

## File, Route, Modul, dan Migrasi

### Fondasi, navigasi, dan izin

- `src/lib/storage/gdrive.ts`, `.env.example`: OAuth2 refresh token pemilik sebagai mode utama, service account fallback, parameter Shared Drive, dan visibility avatar publik-cache.
- `src/lib/db/live-telemetry-queries.ts`, `src/modules/live-telemetry/actions.ts`, `src/modules/live-telemetry/realtime.ts`, `src/modules/operations/actions.ts`, `src/lib/db/analytics-drilldown-queries.ts`, `src/lib/db/schema.ts`: date-key WIB, guard multi-role/scope, query coordinator hanya untuk tim aktif, dan limit PII.
- `src/components/layout/desktop-sidebar.tsx`, `src/components/layout/mobile-nav.tsx`, `src/components/layout/more-sheet.tsx`, `src/components/layout/wave-module-navigation.ts`, `src/components/layout/route-titles.ts`: enam menu baru dan verifikasi publik; modul privat tidak ditawarkan ke `super_admin` murni.
- `docs/audit/PERMISSIONS-DELTA-V3.md`: matriks usulan (bukan sumber izin efektif) untuk ditinjau PO; `PERMISSIONS.md` tetap tidak berubah.

### Master Santri, Rapor, Mutaba’ah, PDF, dan job

- Modul: `src/modules/students/*`, `src/modules/report-cards/*`, `src/modules/mutabaah/*`, `src/lib/inngest/*`.
- Routes: `/rapor`, `/rapor/[termId]`, `/api/report-cards`, `/api/report-cards/ingest`, `/api/inngest`, `/verify/rapor/[hash]`, `/mutabaah`.
- Auto-Sync membaca presensi, exceptions, tugas, laporan, dan poin pelanggaran via `ReadonlyKysely` setelah role/roster scope; simpan melalui RPC ber-scope.
- Inngest dipin eksak ke `4.27.0`; tanpa `INNGEST_EVENT_KEY`, local/CI queue action fail-closed tanpa membuat job. `INNGEST_DEV=1` secara eksplisit mengaktifkan Dev Server lokal.

### E-Tasrih, Pelanggaran, dan Sarpras

- Modul: `src/modules/gate-pass/*`, `src/modules/violations/*`, `src/modules/facilities/*`, `src/lib/storage/private-evidence.ts`.
- Routes: `/tasrih`, `/pelanggaran`, `/sarpras`.
- File bukti/PDF/ZIP menggunakan `StorageAdapter`/Google Drive dan metadata `private_sensitive`; tidak menggunakan Supabase Storage.

### Kesehatan dan Aspirasi

- Modul: `src/lib/ai/gemini.ts`, `src/modules/health/*`, `src/modules/feedback/*`.
- Routes: `/kesehatan`, public `/aspirasi` (di luar authenticated app layout), dan protected `/aspirasi/review`.
- Aspirasi tidak menyimpan user ID/IP; tracking memakai hash, audit submission actorless dengan nama statis `Anonim`, dan halaman publik hanya mengembalikan status/tanggapan dengan kode.

### Migrasi baru dan rollback

| Migration | Rollback | Isi | Status replay/pgTAP |
|---|---|---|---|
| `supabase/migrations/202612040007_wave5_7_student_team_scope_report_workflow.sql` | `supabase/rollback/202612040007_wave5_7_student_team_scope_report_workflow_down.sql` | `student_team_assignments`, status rapor/self-review, batch idempotent/team scope, Mutaba’ah WIB, stored-file policy, master-santri/RPC. | Ditulis dan memiliki pgTAP; belum diterapkan/replay diuji karena local DB tidak hidup. Rollback sengaja mempertahankan hardening/schema dan hanya melepas RPC command baru. |
| `supabase/migrations/202612040008_wave6_2_violations_facilities_gatepass_scope.sql` | `supabase/rollback/202612040008_wave6_2_violations_facilities_gatepass_scope_down.sql` | Pelanggaran, poin, inventaris/tiket, scope bukti, gate pass P/K dan status dihitung DB. | Ditulis dan memiliki pgTAP; belum diterapkan/replay diuji. Rollback mempertahankan tabel/data/RLS dan E-Tasrih yang sudah diperketat. |
| `supabase/migrations/202612040009_wave7_health_anonymous_feedback.sql` | `supabase/rollback/202612040009_wave7_health_anonymous_feedback_down.sql` | Kesehatan, quota Gemini, exception sakit, feedback anonim, tracking hash dan rate-limit. | Ditulis dan memiliki pgTAP; belum diterapkan/replay diuji. Rollback mempertahankan data anon, quota, schema dan RLS. |

Test SQL baru: `supabase/tests/wave5_7_student_team_scope_report_workflow.sql`, `supabase/tests/wave6_2_violations_facilities_gatepass_scope.sql`, `supabase/tests/wave7_1_health_anonymous_feedback.sql`. Ini hanya file test yang ditulis; hasil eksekusi pgTAP **belum terverifikasi**.

## Gerbang Verifikasi Terakhir

| Gate | Hasil faktual |
|---|---|
| `npx tsc --noEmit` | Lulus, exit 0 pada checkpoint sebelum commit. |
| `npm test` | Lulus: 117 file test, 1.461 passed, 6 skipped, 0 failed. Termasuk test parser, scope, PDF/QR, Gemini fallback, anonimitas, dan kontrak migrasi. |
| `npm run lint` | Gagal sebelum lint berjalan: Next mendeteksi dua salinan `@next/eslint-plugin-next` karena lockfile parent dan worktree nested. Direct ESLint dengan `--config .eslintrc.json` juga gagal memuat legacy JSON config di ESLint `9.39.5` (`ERR_IMPORT_ATTRIBUTE_MISSING`). |
| `npm run build` | Exit 0 dengan Supabase URL/key sintetis di domain `.invalid`; kompilasi dan 37 halaman selesai. Build tetap mencetak warning konflik ESLint dan `resolveIdentity` errors karena service URL sengaja tidak dapat dijangkau. Tidak menghubungi produksi. |
| `npm ci --dry-run` | Lulus dengan `.npmrc` (`legacy-peer-deps=true`) yang digunakan untuk menyelaraskan tree peer optional saat Inngest dipin. |
| `supabase test db` | Gagal karena local Postgres belum hidup: `ECONNREFUSED 127.0.0.1:54322`. Docker tidak tersedia/berjalan, sehingga pgTAP, migration replay, dan rollback replay belum diuji. |
| `git diff --check` | Lulus sebelum commit; working tree bersih setelah commit kode. |
| Playwright / runtime | Tidak dijalankan; belum ada session Supabase/akun test lokal untuk validasi UI dan RPC end-to-end. |

## Catatan Teknis, Keputusan, dan Risiko

- Role operasional yang dipakai tetap `pengurus` dan `koordinator` dengan scope `student_team_assignments`; `super_admin` murni tidak mendapat akses privat operasional. `yayasan` hanya membaca rapor published dan arsip ZIP completed. Perubahan izin usulan dicatat di `PERMISSIONS-DELTA-V3.md`, belum digabung ke `PERMISSIONS.md`.
- Santri tanpa akun tidak diberi assignment otomatis berdasarkan teks `halaqah_group`; sampai Pengurus menetapkan tim eksplisit, Koordinator tidak melihat rekornya.
- `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `INNGEST_DEV`, `GEMINI_API_KEY`, dan GDrive OAuth vars ditambahkan ke `.env.example`. AI dan Inngest dapat tidak dikonfigurasi untuk local/CI; manual health/feedback tetap berfungsi, sedangkan generator batch mengembalikan pesan konfigurasi tanpa membuat job.
- `.npmrc` menetapkan `legacy-peer-deps=true`; `package-lock.json` dinormalisasi oleh NPM saat memasang Inngest dan berubah cukup besar. Jangan menghapus `.npmrc` tanpa menguji ulang `npm ci` di CI.
- `StorageAdapter.createArchive` saat ini mengumpulkan file ZIP di memory. PDF dirender 10 per durable step, tetapi final ZIP besar masih berpotensi tinggi memakai memory; evaluasi streaming/chunk archive sebelum produksi massal berskala besar.
- `src/app/(app)/tasrih/page.tsx` memakai server `requireRole` dan workspace baru; blok legacy tersisa sebagai komentar di akhir file dan dapat dibersihkan saat refactor route berikutnya.
- Menu `/keuangan` dan `/wali` sudah muncul sesuai helper role/relationship, tetapi halaman/modul Step 5 belum ada sehingga link tersebut belum dapat dipakai dan perlu dituntaskan sebelum release.
- `supabase/rollback/202612040007..009` tidak menghapus data atau mencabut hardening; rollback hanya menjatuhkan RPC command baru. Rollback ini sengaja fail-safe dan belum pernah diuji replay.
- Tidak ada perubahan pada migration lama, private report actions Wave 1–4, `ReadOnlyGuardPlugin`, trigger append-only, atau remote database.

## Prompt Lanjutan Siap Pakai

```text
Lanjutkan IDAROH Wave 5–8 pada branch `feat/idaroh-v3-wave5-8-overhaul` dari commit `b36fa90`. Baca `docs/specs-v3/HANDOFF-WAVE5-8.md`, status `.junie/plans/idaroh-v3-wave5-8.md`, serta `PERMISSIONS.md` dan `docs/audit/PERMISSIONS-DELTA-V3.md`. Selesaikan Step 4/5 sesuai urutan; jangan mengubah `PERMISSIONS.md`, `src/modules/reports/actions.ts`, `src/lib/db/reader.ts`, migrasi lama, atau audit append-only. Pertama bereskan tes/build baru jika berubah, kemudian lanjutkan Step 4. Sebelum mengklaim migrasi siap, jalankan pgTAP dan replay/rollback di stack lokal yang aktif; jangan push ke `origin/main` atau menjalankan `supabase db push --remote`.
```