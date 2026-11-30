# Usulan Delta Matriks Izin Wave 5–8 (untuk tinjauan PO)

**Status:** usulan capability lain masih menunggu PO. Keputusan PO 2026-11-30 untuk role kanonik `wali_santri` telah disahkan dan disinkronkan ke `PERMISSIONS.md`; D1–D7 tetap terkunci.

## Invarian yang tidak berubah

- Evaluasi seluruh `roles[]`; izin merupakan pasangan capability dan scope, bukan urutan/hierarki peran.
- `super_admin` murni hanya memiliki fungsi teknis/sistem yang dinyatakan di `PERMISSIONS.md`; ia tidak memperoleh data operasional privat atau PII santri.
- Jangan menambahkan role `ustadz` atau `bendahara`. `ustadz`/kategori anggota bersifat deskriptif, bukan sumber otorisasi.
- `koordinator` hanya mengakses baris dalam tim aktif yang dikoordinatori; `pengurus` memperoleh scope operasional luas sesuai capability yang disetujui.
- `wali_santri` adalah role kanonik keenam, read-only, dan hanya membuka `/wali`, rapor `published`, serta kuitansi anak melalui `students.guardian_profile_id = auth.uid()`. Role ini tidak mewarisi akses role lain.
- Contoh SQL v3 yang memberi akses operasional luas kepada `super_admin` atau `ustadz` ditolak sebagai sumber grant. Terapkan izin baru serentak di navigasi, Server Action, helper SQL, RLS, RPC, dan tes setelah disetujui.

## Matriks usulan (perlu keputusan PO)

Singkatan: `S` santri, `K` koordinator, `P` pengurus, `Y` yayasan, `SA` super_admin, `W` wali_santri. `own` berarti data sendiri; `team` berarti scope tim aktif; `all` berarti scope organisasi; `aggregate` berarti ringkasan tanpa identitas/isi privat.

| Domain / capability usulan | S | K | P | Y | SA | W | Batas data utama |
|---|---|---|---|---|---|---|---|
| Analytics `team.read`/`drilldown` (existing §3.8, tidak diubah) | — | `team` | `all` | `all` | — | — | Drill-down mengikuti batas visibilitas modul asal; scope `team` untuk K, `all` untuk P/Y. |
| Analytics `org.read` (existing §3.8, tidak diubah) | — | — | `all` | `all` | terbatas teknis | — | D3: SA hanya metrik kesehatan sistem/agregat teknis tanpa PII. |
| Master santri: roster/read | — | `team` | `all` | `aggregate` eksplisit saja | — | — | Scope koordinator hanya melalui `student_team_assignments` yang eksplisit; jangan cocokkan `halaqah_group` teks secara implisit atau gunakan `profiles.member_type` sebagai grant. |
| Master santri: assign team (usulan) | — | — | `all` | — | — | — | Penetapan relasi `student_team_assignments` hanya oleh pengurus, beraudit; data yang belum ditetapkan tetap tidak terlihat oleh koordinator. |
| Rapor: baca hasil | `own` hanya `published` | `team` | `all` | arsip selesai dari rapor `published` saja | — | — | Generator, koreksi, verifikasi, publikasi, dan job tetap hanya P/K ber-scope; verifikasi bukan self-review. |
| Mutaba’ah/Halaqah | `own` bila capability disetujui | `team` | `all` | `aggregate` eksplisit saja | — | — | Catatan dan log harian tidak menjadi akses operasional SA. |
| E-Tasrih | `own` ajukan/baca status | `team` proses dan scan | `all` | ringkasan/oversight eksplisit | — | — | Waktu, status overdue/late, dan transisi diputuskan database; dilarang self-approval. |
| Pelanggaran/pembinaan | — untuk narasi privat | `team` | `all` | aggregate eksplisit saja | — | — | Bukti foto, kronologi, dan pembinaan bersifat privat; hanya hasil ringkasan yang boleh dipertimbangkan untuk rapor. |
| Sarpras: tiket / antrean | `own` buat tiket non-privat, bila disetujui | `team` baca/tindak lanjut | `all` | aggregate eksplisit saja | — | — | Foto bukti privat; tiket perbaikan dipisahkan dari pengadaan. |
| Sarpras: inventory write | — | — | `all` | — kecuali aggregate eksplisit | — | — | Koordinator hanya membaca aset dalam timnya; tambah/ubah inventory hanya Pengurus. |
| Kesehatan | `own` hanya ringkasan yang disetujui | `team` | `all` | — kecuali aggregate eksplisit | — | — | Log klinis/bukti privat; Gemini bukan otoritas medis dan tidak boleh memperluas akses. |
| Aspirasi anonim | kirim tanpa identitas | kategori/tim yang ditugaskan | `all` untuk tindak lanjut | aggregate eksplisit saja | — | — | Submission tidak menyimpan user ID/IP. Audit actorless mengisi `audit_logs.actor_name = 'Anonim'`; jangan catat isi pesan, kode tracking, atau identitas di audit/log. |
| Keuangan/syahriyah | `own` ringkasan saldo | — | `all` operasional | aggregate | — | `child` baca saja | Bukti dan mutasi privat; Wali tidak mengunggah bukti atau memutasi pembayaran. Verifikasi Pengurus beraudit. |
| Portal Wali | — | — | — | — | — | `child` | Hanya akun W; child relation wajib cocok. Ringkasan status minimum, rapor `published`, dan kuitansi anak terkait. |
| Pengumuman terarah Wave 8 | audiens yang dituju | audiens/tim yang diizinkan | `all` sesuai §3.6 | sesuai §3.6 | sesuai §3.6 | — | Pertahankan matriks §3.6 dan validasi audience scope existing; jangan menambah target `member_type` sebagai hak akses baru. |

## Navigasi Wave 5–8

- `/rapor`: `pengurus`/`koordinator` mengelola dalam scope; `yayasan` hanya melihat semester dan mengunduh ZIP dari job selesai yang berisi rapor published; `super_admin` murni tidak mendapat akses atau tautan.
- `/pelanggaran`, `/sarpras`, dan `/kesehatan`: tampil untuk `pengurus`/`koordinator`; aksi koordinator tetap dibatasi tim. Tidak tampil untuk santri, yayasan, atau super_admin murni.
- `/keuangan`: pada implementasi Wave 8 hanya `pengurus`; `koordinator` dan `super_admin` tidak melihat baris transaksi. `yayasan` hanya dapat memakai RPC ringkasan agregat per bulan, tanpa student ID atau rincian individual.
- `/aspirasi`: tautan hanya mengarah ke formulir pengiriman anonim; daftar dan tindak lanjut tetap memakai guard terpisah sesuai matriks di atas.
- `/wali`: satu-satunya rute internal role W. Query/unduhan tetap mensyaratkan `students.guardian_profile_id = auth.uid()`; halaman bersifat read-only dan hanya rapor `published`/kuitansi anak dapat diunduh.

## Matriks Implementasi Wave 8

Matriks berikut mencatat kontrak yang ditegakkan oleh migrasi `202612040010` dan role guard `202612040011` pada branch ini. Keputusan role W telah disetujui PO dan disinkronkan ke `PERMISSIONS.md`.

| Capability | Santri | Koordinator | Pengurus | Yayasan | Super Admin | W (`wali_santri`) |
|---|---|---|---|---|---|---|
| Baca buku kas individual | `own` | — | `all` | — | — | `child` |
| Catat titipan/penarikan | — | — | `all` | — | — | — |
| Baca pembayaran syahriyah individual | `own` | — | `all` | — | — | `child` |
| Ajukan bukti pembayaran | — | — | `all` | — | — | — |
| Verifikasi/tolak pembayaran | — | — | `all` | — | — | — |
| Baca ringkasan pembayaran bulanan | — | — | `all` | `aggregate` | — | — |
| Portal hafalan, tasrih, UKS, dan rapor | — | — | — | — | — | `child` |

Scope `child` selalu diturunkan dari `students.guardian_profile_id = auth.uid()`, tidak dari parameter atau ID anak yang dipercaya dari klien. RPC portal hanya mengembalikan status perawatan tanpa gejala/triase, status tasrih tanpa `qr_token`, hafalan tanpa catatan internal, dan rapor dengan status `published`. Role Wali tidak menulis; bukti pembayaran diajukan melalui Pengurus. Bukti/kuitansi memakai metadata `private_sensitive` di Google Drive. `super_admin` murni tidak memiliki akses baris individual maupun mutasi.

**Keputusan PO 2026-11-30:** `wali_santri` disahkan sebagai role kanonik keenam, tidak mewarisi izin operasional, dan dapat masuk langsung ke `/wali`. Sumber izin serta SQL/RLS/RPC telah diselaraskan; akses Wali bersifat read-only.

## Perbedaan dari contoh SQL v3

Contoh SQL v3 tidak dapat diterapkan apa adanya pada jalur yang memberikan SELECT/INSERT/UPDATE kepada `super_admin` atau role `ustadz` untuk data santri, rapor, tasrih, pelanggaran, sarpras, kesehatan, aspirasi, atau keuangan. Usulan ini mempertahankan peran kanonik dan SoD yang dikunci; grant baru hanya dapat berlaku setelah PO menyetujui matriks ini dan perubahan lima lapisan diuji.