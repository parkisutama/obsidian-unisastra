# Peta spesifikasi Unisastra

SPECIFY disetujui · 31 Desember 2026 · baseline `b5ee102`.
Maintainer menyetujui lima PLAN dan ADR-009 sampai ADR-012 pada 31 Desember 2026. TASKS disetujui untuk IMPLEMENT.
Progres dan bukti eksekusi ada di setiap tasks.md.

| Urutan dan kontrak | Cakupan | Bergantung pada |
| --- | --- | --- |
| 01 [dependency-health](dependency-health/spec.md) | Keamanan dan kompatibilitas toolchain | Mandiri, dipisahkan dari perubahan produk |
| 02 [editor-scoped-writing-modes](editor-scoped-writing-modes/spec.md) | Mode aktif dan preferensi catatan | Mandiri dari toolbar |
| 03 [dual-toolbar](dual-toolbar/spec.md) | Dock dan aksi seleksi | 02 untuk target editor |
| 04 [journaling-mode](journaling-mode/spec.md) | Identitas daily note, timestamp dan preset | 02 untuk aktivasi, 03 untuk kontrol |
| 05 [journal-entry-extraction](journal-entry-extraction/spec.md) | Pemindahan satu entri | 04 untuk identitas dan batas entri |
| 06 [journal-flow](journal-flow/spec.md) | Alur Mulai, Selesai dan jam otomatis. Usulan, menunggu persetujuan | 04 untuk entri dan daily note, 03 untuk dock |

Dock dapat menampilkan aksi yang tersedia. Penerimaan 03 tidak bergantung pada tersedianya
Journaling atau Extract. Perilaku kedua aksi tersebut dinilai di 04 dan 05.
Jika persyaratan bertentangan, gunakan kontrak pemilik area dan catat konflik sebelum implementasi.

## Rencana yang disetujui

| PLAN | Keputusan dan batas integrasi |
| --- | --- |
| [01 Dependensi](dependency-health/plan.md) | Pulihkan audit high lebih dahulu. Pertahankan pin standar. Audit harian direncanakan. |
| [02 Mode editor](editor-scoped-writing-modes/plan.md) · [ADR-009](../reference/decisions/ADR-009-editor-scoped-writing-modes.md) | Sesi per leaf, simpan eksplisit per path, Writing Focus global hanya melalui command. |
| [03 Toolbar](dual-toolbar/plan.md) · [ADR-010](../reference/decisions/ADR-010-dual-toolbar.md) | Dua permukaan independen, switcher tetap terlihat saat auto-hide, mobile melalui command native. |
| [04 Journaling](journaling-mode/plan.md) · [ADR-011](../reference/decisions/ADR-011-journaling.md) | Custom dapat diuji mandiri. Integrasi Core dan Navigator memerlukan bukti tersendiri. |
| [05 Ekstraksi](journal-entry-extraction/plan.md) · [ADR-012](../reference/decisions/ADR-012-journal-entry-extraction.md) | Pembuatan tanpa overwrite wajib dibuktikan. Undo memulihkan sumber dan mempertahankan event. |

Jalur integrasi produk mengikuti 02 → 03 → 04 → 05. Uji kontrak 02 memakai hasil
deteksi tiruan sebelum JM-04 tersedia. Ulangi WM-A3 dengan provider nyata pada 04.
Pemeriksaan provider, fixture parser dan pembuktian konflik pembuatan file dapat berjalan
paralel setelah otorisasi implementasi. Satu penanggung jawab menyelaraskan perubahan
settings, registry command dan komposisi. Jangan mencampur PR dependensi dan fitur.

Pada fase PLAN, Astra menyusun 02, 03 dan 05. Opus meninjau kelima spesifikasi dari
teks tanpa akses source. Peninjauan mencakup identitas editor, batas API kalender,
perlindungan referensi serta pemulihan operasi lintas file. Hasilnya berupa usulan,
bukan bukti QA. Agen utama menyusun 01 dan 04 serta menyelaraskan kontrak bersama.

## Kontrak bersama

- Pertahankan ID `unisastra`, command, settings, kelas CSS, frontmatter dan block ID lama.
  Perubahan kontrak settings, batas modul atau Markdown memerlukan ADR sebelum implementasi.
- Gunakan TypeScript, CodeMirror 6 dan API Obsidian sesuai
  [baseline](../reference/code-architecture-baseline.md). Pertahankan pembagian
  `src/capabilities`, `src/cm6` dan komposisi. Runtime mobile bebas dependensi Node.
- Setiap perubahan perilaku mempunyai uji regresi dengan ID kebutuhan. Periksa
  `pnpm run check` dan `pnpm run verify` pada Node 24 dengan pnpm sesuai `packageManager`.
  Catat hasil audit terpisah karena verify tidak menjalankan audit.
- Catat penerimaan native desktop, mobile dan popout secara terpisah, termasuk skenario
  yang belum diuji. Periksa fokus, selection, folding, undo, pergantian file dan unload.
  Gunakan vault uji. Commit lokal mengikuti [aturan per task](../../AGENTS.md#commit-per-task-dan-pelacakan). Push, deploy dan rilis di luar cakupan.
- PLAN dan TASKS masing-masing memiliki checkpoint manusia.
  [AGENTS.md](../../AGENTS.md) mengatur urutan dan pembaruan dokumentasi.

## TASKS dan penugasan deterministik

| Antrean | Mulai | Selesai | Jumlah termasuk pemeriksaan akhir |
| --- | --- | --- | --- |
| [01 Dependensi](dependency-health/tasks.md) | DH-T01 | DH-END | 15 |
| [02 Mode editor](editor-scoped-writing-modes/tasks.md) | WM-T01 | WM-END | 8 |
| [03 Toolbar](dual-toolbar/tasks.md) | TB-T01 | TB-END | 11 |
| [04 Journaling](journaling-mode/tasks.md) | JM-T01 | JM-END | 14 |
| [05 Ekstraksi](journal-entry-extraction/tasks.md) | JE-T01 | JE-END | 7 |

Total 50 tugas dan 5 pemeriksaan akhir, termasuk TB-T09 dan TB-T10 yang ditambahkan kemudian. Alokasi awal mencakup 6 Luna, 34 Sol dan
13 Astra. Angka tersebut menghitung penugasan, tanpa mengasumsikan harga atau jumlah token.
Sejak 31 Desember 2026 maintainer memakai subagen Claude dan OpenCode Free. Baca kolom Model
sebagai berikut: Luna menjadi OpenCode Free atau Haiku, Sol menjadi Sonnet, Astra menjadi Opus.

1. Semua ID mulai sebagai pending. Setelah validasi TASKS pilih ID terkecil yang
   prasyaratnya lulus, menurut urutan tabel. Satu agen menangani satu ID aktif.
   Jalankan paralel hanya jika area tulis dan checkout tidak bertabrakan.
   Koordinator memegang registry bersama, lockfile dan hasil integrasi.
2. Kirim hanya baris tugas, bagian spesifikasi dan ADR terkait, sumber serta tes
   relevan, dan bukti prasyarat. Jangan meneruskan riwayat chat lengkap.
   Nama area relatif mengacu ke modul pada PLAN. Resolusi path ambigu dikembalikan
   ke koordinator sebelum menulis. Pertahankan perubahan lokal.
3. Untuk perubahan perilaku, buktikan tes gagal sesuai alasan, lalu perbaiki dan
   jalankan ulang dengan `pnpm run test tests/<nama>.test.ts` sesuai fixture.
   Jalankan `pnpm run check` untuk tiap irisan implementasi dan `pnpm run verify`
   pada hasil gabungan setiap END. Pemeriksaan dokumen memakai lint Markdown.
   Verifikasi otomatis dan QA native dilaporkan terpisah.
4. Agen mengembalikan ID, SHA dasar, file berubah, perintah, exit code, hasil
   dibanding harapan, bukti native, risiko dan blocker. Koordinator mencatat
   status running, blocked atau passed di bagian bukti tasks.md terkait.
   Status passed memerlukan review diff dan bukti sesuai baris. Hasil tanpa
   perubahan hanya sah bila bukti menunjukkan tujuan sudah terpenuhi.
5. Bila gagal, diagnosis penyebab sebelum mengulang. Jika kontrak ambigu, data
   berisiko atau file di luar batas diperlukan, hentikan tugas itu dan eskalasi
   dengan reproduksi minimal. Teruskan pekerjaan independen. Jangan menurunkan
   standar uji atau mengganti model hanya untuk mengulang percobaan yang sama.
6. Setiap 2–3 tugas tinjau hasil bersama. Jalankan ulang pengujian terdampak
   setelah integrasi. END mencatat perubahan pengguna, panduan, status, baseline,
   changelog sesuai kebijakan Release Please dan bukti yang belum tersedia.
   Jangan mengubah versi atau membuat release. Koordinator membuat satu commit per ID
   setelah review dan gate, dengan trailer `Task: <ID>`.

## Pembagian tinjauan dan eksekusi

Satu penanggung jawab integrasi memeriksa konflik antarkontrak. Untuk serah terima berikutnya,
sertakan ID kebutuhan, file yang boleh diubah, bukti uji dan pertanyaan terbuka.
Model dipilih sesuai ketersediaan saat eksekusi. Jangan meneruskan isi vault atau kredensial.

| Jenis pekerjaan | Kandidat sesuai permintaan maintainer |
| --- | --- |
| Tinjauan keputusan arsitektur, kompatibilitas dan risiko kehilangan data | Opus atau peninjau utama |
| Perilaku editor lintas modul dan migrasi yang sudah dispesifikasikan | Sonnet atau Sol |
| Perubahan terbatas dengan contoh input dan output serta uji yang jelas | Sol atau DeepSeek Free bila tersedia dan sesuai izin data |
| Pemeriksaan tautan, tabel, fixture dan kelengkapan bukti | Haiku atau Luna |

Untuk mempercepat pemeriksaan independen, gunakan Claude Haiku atau OpenCode
Free (DeepSeek V4.1 Flash) sebagai alternatif Luna untuk input terbatas. Keduanya
berhasil menjawab uji paralel dengan pertanyaan umum pada 31 Desember 2026.
Uji tersebut tidak membuktikan akses repo atau kelulusan tugas implementasi.
Gunakan satu model per tugas, tanpa menduplikasi prompt. Berikan hanya fakta
yang diperlukan dan hindari data privat. Verifikasi keluaran agen dengan bukti lokal.
Jika layanan gratis dibatasi, alihkan tugas rutin ke Haiku tanpa menahan jalur lain.

Agen pelaksana tidak menetapkan kebijakan produk
atau mengubah acceptance untuk meloloskan uji.
