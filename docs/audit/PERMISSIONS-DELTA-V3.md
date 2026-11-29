# Usulan Delta Matriks Izin Wave 5–8 (untuk tinjauan PO)

**Status: usulan, belum berlaku.** `PERMISSIONS.md` tetap satu-satunya sumber izin efektif dan tidak diubah oleh dokumen ini. D1–D7 tetap terkunci; keputusan final mengenai kapabilitas baru harus ditinjau dan digabung oleh PO.

## Invarian yang tidak berubah

- Evaluasi seluruh `roles[]`; izin merupakan pasangan capability dan scope, bukan urutan/hierarki peran.
- `super_admin` murni hanya memiliki fungsi teknis/sistem yang dinyatakan di `PERMISSIONS.md`; ia tidak memperoleh data operasional privat atau PII santri.
- Jangan menambahkan role `ustadz` atau `bendahara`. `ustadz`/kategori anggota bersifat deskriptif, bukan sumber otorisasi.
- `koordinator` hanya mengakses baris dalam tim aktif yang dikoordinatori; `pengurus` memperoleh scope operasional luas sesuai capability yang disetujui.
- Akses Portal Wali selalu dibatasi oleh `students.guardian_profile_id = auth.uid()` dan bersifat read-only; role lain tidak memperluas relasi tersebut.
- Contoh SQL v3 yang memberi akses operasional luas kepada `super_admin` atau `ustadz` ditolak sebagai sumber grant. Terapkan izin baru serentak di navigasi, Server Action, helper SQL, RLS, RPC, dan tes setelah disetujui.

## Matriks usulan (perlu keputusan PO)

Singkatan: `S` santri, `K` koordinator, `P` pengurus, `Y` yayasan, `SA` super_admin. `own` berarti data sendiri; `team` berarti scope tim aktif; `all` berarti scope organisasi; `aggregate` berarti ringkasan tanpa identitas/isi privat.

| Domain / capability usulan | S | K | P | Y | SA | Batas data utama |
|---|---|---|---|---|---|---|
| Analytics `team.read`/`drilldown` (existing §3.8, tidak diubah) | — | `team` | `all` | `all` | — | Drill-down mengikuti batas visibilitas modul asal; scope `team` untuk K, `all` untuk P/Y. |
| Analytics `org.read` (existing §3.8, tidak diubah) | — | — | `all` | `all` | terbatas teknis | D3: SA hanya metrik kesehatan sistem/agregat teknis tanpa PII. |
| Master santri: roster/read | — | `team` | `all` | `aggregate` eksplisit saja | — | Scope koordinator hanya melalui `student_team_assignments` yang eksplisit; jangan cocokkan `halaqah_group` teks secara implisit atau gunakan `profiles.member_type` sebagai grant. |
| Master santri: assign team (usulan) | — | — | `all` | — | — | Penetapan relasi `student_team_assignments` hanya oleh pengurus, beraudit; data yang belum ditetapkan tetap tidak terlihat oleh koordinator. |
| Rapor: baca hasil | `own` hanya `published` | `team` | `all` | arsip selesai dari rapor `published` saja | — | Usulan oversight baca/unduh untuk Y sesuai kebutuhan ZIP yayasan; generator, koreksi, verifikasi, publikasi, dan job tetap hanya P/K ber-scope; verifikasi bukan self-review. |
| Mutaba’ah/Halaqah | `own` bila capability disetujui | `team` | `all` | `aggregate` eksplisit saja | — | Catatan dan log harian tidak menjadi akses operasional SA. |
| E-Tasrih | `own` ajukan/baca status | `team` proses dan scan | `all` | ringkasan/oversight eksplisit | — | Waktu, status overdue/late, dan transisi diputuskan database; dilarang self-approval. |
| Pelanggaran/pembinaan | — untuk narasi privat | `team` | `all` | aggregate eksplisit saja | — | Bukti foto, kronologi, dan pembinaan bersifat privat; hanya hasil ringkasan yang boleh dipertimbangkan untuk rapor. |
| Sarpras: tiket / antrean | `own` buat tiket non-privat, bila disetujui | `team` baca/tindak lanjut | `all` | aggregate eksplisit saja | — | Foto bukti privat; tiket perbaikan dipisahkan dari pengadaan. |
| Sarpras: inventory write | — | — | `all` | — kecuali aggregate eksplisit | — | Koordinator hanya membaca aset dalam timnya; tambah/ubah inventory hanya Pengurus. |
| Kesehatan | `own` hanya ringkasan yang disetujui | `team` | `all` | — kecuali aggregate eksplisit | — | Log klinis/bukti privat; Gemini bukan otoritas medis dan tidak boleh memperluas akses. |
| Aspirasi anonim | kirim tanpa identitas | kategori/tim yang ditugaskan | `all` untuk tindak lanjut | aggregate eksplisit saja | — | Submission tidak menyimpan user ID/IP. Audit actorless mengisi `audit_logs.actor_name = 'Anonim'`; jangan catat isi pesan, kode tracking, atau identitas di audit/log. |
| Keuangan/syahriyah | `own` ringkasan saldo bila disetujui | — kecuali scope finance disetujui eksplisit | `all` operasional | aggregate oversight eksplisit saja | — | Bukti transfer dan mutasi privat; verifikasi lewat RPC transaksional, tanpa self-review. |
| Portal Wali | — | — | — | — | — | Akses wali/anak hanya lewat `guardian_profile_id = auth.uid()`, read-only, rapor berstatus published, dan bidang kesehatan/keuangan minimum yang disetujui; tidak ada grant berbasis role. |
| Pengumuman terarah Wave 8 | audiens yang dituju | audiens/tim yang diizinkan | `all` sesuai §3.6 | sesuai §3.6 | sesuai §3.6 | Pertahankan matriks §3.6 dan validasi audience scope existing; jangan menambah target `member_type` sebagai hak akses baru. |

## Navigasi Wave 5–8

- `/rapor`: `pengurus`/`koordinator` mengelola dalam scope; `yayasan` hanya melihat semester dan mengunduh ZIP dari job selesai yang berisi rapor published; `super_admin` murni tidak mendapat akses atau tautan.
- `/pelanggaran`, `/sarpras`, dan `/kesehatan`: tampil untuk `pengurus`/`koordinator`; aksi koordinator tetap dibatasi tim. Tidak tampil untuk santri, yayasan, atau super_admin murni.
- `/keuangan`: usulan awal hanya untuk `pengurus`; jangan memberikan akses finansial privat ke koordinator/yayasan/super_admin sebelum capability dan scope ditetapkan PO.
- `/aspirasi`: tautan hanya mengarah ke formulir pengiriman anonim; daftar dan tindak lanjut tetap memakai guard terpisah sesuai matriks di atas.
- `/wali`: navigasi tidak memberikan izin data. Query dan unduhan harus memfilter relasi `guardian_profile_id = auth.uid()` serta hanya menyajikan data yang telah disetujui.

## Perbedaan dari contoh SQL v3

Contoh SQL v3 tidak dapat diterapkan apa adanya pada jalur yang memberikan SELECT/INSERT/UPDATE kepada `super_admin` atau role `ustadz` untuk data santri, rapor, tasrih, pelanggaran, sarpras, kesehatan, aspirasi, atau keuangan. Usulan ini mempertahankan peran kanonik dan SoD yang dikunci; grant baru hanya dapat berlaku setelah PO menyetujui matriks ini dan perubahan lima lapisan diuji.