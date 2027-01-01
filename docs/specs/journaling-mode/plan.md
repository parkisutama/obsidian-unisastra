# PLAN 04 — Journaling Mode

PLAN disetujui maintainer pada 31 Desember 2026. [TASKS](tasks.md) disetujui untuk implementasi.
[JM-01–06](spec.md) · [ADR-011](../../reference/decisions/ADR-011-journaling.md)
· [gate bersama](../writing-initiative.md).

## Batas modul dan urutan

**Identitas (JM-04, JM-06).** Di capability Journaling, pisahkan pembacaan konfigurasi
sumber dari fungsi murni pencocokan. Validasi folder relatif terhadap root vault.
Tolak traversal, pola ambigu, path absolut, dan tanggal yang tidak valid. Parse tanggal
secara ketat menurut pola sumber, format kembali seluruh path termasuk folder dan
ekstensi, lalu cocokkan dengan file. Dukung literal dan subfolder berulang seperti
`timeline/YYYY/YYYY-MM/YYYY-MM-DD` dengan memeriksa konsistensi semua token.
Jangan mengonversi tanggal lokal melalui UTC. Untuk pola yang tidak dapat dibalik
dengan aman, gunakan resolver resmi jika ada atau laporkan batas pola.

| Sumber | Bukti untuk membuka integrasi |
| --- | --- |
| Custom | Fixture folder yang sudah ada, ISO, pola bersarang, leap day dan tabrakan nama event. Tampilkan pratinjau path sebelum pengguna mengaktifkan otomatisasi. |
| Core | Periksa API host dan implementasi [library kandidat](https://github.com/liamcain/obsidian-daily-notes-interface), termasuk akses internal, lisensi, audit dan dukungan mobile. Validasi folder, format kustom dan template di vault uji. Jangan menambah dependency tanpa evaluasi DH. |
| Notebook Navigator | Periksa versi terpasang dan [API publik](https://github.com/johansan/notebook-navigator/blob/main/docs/api-reference.md). Belum ditemukan resolver day terdokumentasi. Uji [dua sumber kalender](https://github.com/johansan/notebook-navigator/blob/main/FAQ.md) secara native. Bukti path Custom atau Core saja tidak meluluskan API Navigator. |
| Unimian | Cocokkan fixture pola day dengan resolver periodic lokal Unimian. Jangan impor source repo sebelah atau menganggap fungsi internal API publik. |

Auto menggabungkan hasil dari sumber terverifikasi yang tersedia. Jika tanggal dan
path sama, gunakan satu identitas. Bila source aktif berbeda untuk tanggal yang sama,
minta pengguna memilih. Laporkan sumber yang tidak dapat diperiksa. Jangan mengklaim
konflik dapat dideteksi dengan penyedia yang tidak terbaca. Sumber pilihan eksplisit
yang gagal tidak boleh berpindah diam-diam. Manual tetap tersedia.

**Editor (JM-01–03).** Secara paralel dengan validasi sumber, buat fixture parser
dari contoh spec dan [list-service](../../../src/cm6/list-service.ts). Rentang list
saja belum membuktikan kepemilikan baris lanjutan dan blok kode. Periksa struktur
Markdown dan batas sibling. Jika ambigu, tolak mutasi. Berikan hasil parser yang
sama ke [05](../journal-entry-extraction/plan.md), tanpa mengimpor modul ekstraksi.

New Entry memakai jam yang dapat dikendalikan di tes, menulis satu bullet tingkat
atas tepat setelah subtree induk atau di baris kosong tingkat atas. Pada paragraf
biasa, minta pengguna memilih baris kosong. Jangan membuka fold atau memotong IME.
Duration mengganti token saja. Jalankan satu transaksi CM6 yang dapat di-undo,
tanpa mengubah selection lain. Tunda dekorasi timeline sampai parser stabil.
Untuk IME aktif, multiseleksi, rentang tersembunyi, read-only, Hemingway atau target
di luar outline, batalkan aksi yang tidak aman.

**Integrasi (JM-01, JM-05).** Setelah 02 dan 03 siap, komposisi di `src/lib.ts`
memasok hasil deteksi ke resolver mode, menghubungkan Settings dan mendaftarkan
aksi di registry command dan dock. Pastikan preset baru tidak mengubah resep lama.
Usulan awal memakai Outliner dan Current Line, tanpa Hemingway dan Writing Focus.
Periksa token leaf, view, file, generasi, path dan revisi konfigurasi setelah operasi
asinkron. Abaikan hasil lama setelah navigasi, rename, pergantian sumber atau unload.
Pilihan manual menang. Pertahankan baseline pertama dari daily A ke daily B.
Aksi mobile native dan dock memakai pemeriksaan perubahan yang sama.
Tambahkan command ADR-011 yang lulus QA ke daftar izin 03 secara eksplisit.
Dock Journaling menawarkan New Entry, Duration dan Open Today. Extract baru muncul
setelah 05 tersedia. Jangan mengisi ulang daftar yang sengaja dikosongkan pengguna.

**Open Today (JM-06).** Pisahkan navigasi dari pembuatan file. Hitung ulang tanggal
ketika dipanggil. Buka file yang sudah ada. Jika belum ada, minta konfirmasi sebelum
memakai satu jalur pembuatan resmi yang mempertahankan template. Untuk Custom,
usulkan file Markdown kosong di folder yang sudah ada. Satukan permintaan bersamaan
menurut path di semua window. Periksa ulang tanggal, sumber dan tujuan setelah dialog.
Jangan menimpa file atau mencoba penyedia kedua saat terjadi konflik. Jika pembuatan
eksklusif belum terbukti, batasi ke navigasi file yang sudah ada.

## Verifikasi dan pemulihan

- JM-A1/A5 memakai Vitest untuk parser, whitespace, checkbox, jam 00:00 dan 23:59,
  durasi lintas hari, satu langkah undo dan penolakan tanpa mutasi. Uji keyboard nyata,
  IME, fold, Enter dan Tab di desktop, popout, Android serta iOS.
- JM-A2/A3 memakai resolver tiruan dan promise terkendali untuk sumber hilang, pergantian
  tengah malam, dua klik dan konflik file. Ulangi pada versi nyata masing-masing plugin.
  Ketiadaan API dicatat sebagai blocker integrasi, bukan hasil lulus.
- JM-A4 menguji dua split untuk file sama, override, navigasi kembali dan hasil deteksi
  usang. Nonaktifkan otomatisasi dan plugin untuk memeriksa cleanup serta keterbacaan
  Markdown. Bila integrasi gagal, hentikan provider bermasalah, pertahankan catatan
  dan pilihan pengguna. Laporkan hasil per sumber sebelum mengaktifkan 05.
