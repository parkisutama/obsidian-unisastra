# TASKS 04 — Journaling

TASKS disetujui 31 Desember 2026. [Spec](spec.md) · [Plan](plan.md) ·
[ADR-011](../../reference/decisions/ADR-011-journaling.md) · [Aturan eksekusi](../writing-initiative.md).
J berarti direktori baru `src/capabilities/features/journaling/`. Nama uji tanpa direktori berada di `tests/`.

| ID | Prasyarat | Model | Kontrak | Area tulis | Perilaku dan bukti uji | Dokumentasi |
| --- | --- | --- | --- | --- | --- | --- |
| JM-T01 | TB-END | Sol | JM-01 | src/capabilities/settings.ts, writing-modes/, commands/index.ts, settings.test.ts | Data lama memuat preset journaling tanpa mengubah resep lama, deteksi mati, Custom default, Outliner dan Current Line aktif pada penerapan saja. Uji dua siklus load/save. | Matriks migrasi |
| JM-T02 | JM-T01 | Sol | JM-01 | src/components/settings-tab.ts, src/lib.ts, commands/set-writing-mode.ts, writing-mode-active.test.ts | Aktifkan dan keluar melalui dock, Settings dan command set-writing-mode-journaling tanpa plugin kalender. Bandingkan dua leaf, undo dan teks identik. | JM-A4 manual |
| JM-T03 | TB-END | Luna | JM-04 | Bukti saja | Catat versi target Core, Navigator dan Unimian, kontrak publik, path contoh, template, lisensi dan akses internal library kandidat. Jika API tidak ada, tulis unavailable. Jangan memasang library atau membaca konfigurasi privat. | Tabel kemampuan dan sumber |
| JM-T04 | JM-T03 | Sol | JM-04 | J/daily-path.ts, journal-path.test.ts | Uji round-trip pola Custom ISO dan subfolder Unimian. Terima 2024-02-29, tolak 2026-02-29, tahun induk salah, traversal, folder salah, event T0900 dan mingguan. | Fixture JM-A2 |
| JM-T05 | JM-T04 | Sol | JM-04 | J/core.ts, journal-core.test.ts | Dengan kontrak terverifikasi, cocokkan Core pada folder khusus dan format kustom, termasuk tanggal kemarin. Simulasikan plugin mati. Bila API privat diperlukan, batasi ke unavailable dan eskalasi. | Versi dan bukti Core |
| JM-T06 | JM-T04 | Sol | JM-04 | J/navigator.ts, journal-navigator.test.ts | Gunakan hanya API terverifikasi. Uji sumber Core dan pola day Navigator serta versi tanpa resolver. Jangan menyamakan Custom dengan lulus API. | Bukti dua konfigurasi atau blocker |
| JM-T07 | JM-T05, JM-T06 | Sol | JM-04/06 | J/resolve.ts, journal-resolution.test.ts | Provider tiruan untuk match, none, ambiguous dan unavailable. Dua sumber sama menghasilkan satu tujuan. Konflik menolak Auto. Simulasikan Unimian opsional. Tidak ada tulis. | JM-A2/A3 per sumber |
| JM-T08 | JM-T02, JM-T07 | Astra | JM-04/05 | src/lib.ts, J/activation.ts, src/components/settings-tab.ts, journal-activation.test.ts | Hubungkan pilihan sumber dan pratinjau dengan 02. Uji daily A → B → manuskrip, dua leaf, popout, override, rename, callback terlambat, unload dan sumber hilang. Pulihkan baseline pertama. | JM-A4 dan ulangi WM-A3 native |
| JM-T09 | TB-END | Sol | JM-02/03 | src/cm6/journal-entry.ts, journal-entry.test.ts | Parser bersama mengembalikan marker, checkbox, waktu, isi dan subtree. Uji anak terlipat, baris lanjutan, kode, whitespace, sibling, waktu invalid dan seleksi lintas entri. Tolak batas ambigu. | Contoh rentang untuk JE-T01 |
| JM-T10 | JM-T02, JM-T09 | Sol | JM-02 | J/new-entry.ts, commands/index.ts, journal-new-entry.test.ts | Pada 08:15 tulis satu bullet setelah subtree induk atau pada baris kosong. Cek spasi akhir, caret dan satu undo. Tolak IME, rentang tersembunyi, paragraf dan guard editor. Enter/Tab tidak menambah jam. | JM-A1 |
| JM-T11 | JM-T10 | Sol | JM-03 | J/duration.ts, commands/index.ts, journal-duration.test.ts | Ubah 09:00 ke 09:00–09:45 tanpa mengubah checkbox atau isi. 23:59–00:01 memerlukan konfirmasi, tanggal awal tetap. Batal, waktu sama atau target berubah tidak menulis. | JM-A1 dan contoh lintas hari |
| JM-T12 | JM-T08 | Astra | JM-06 | J/open-today.ts, commands/index.ts, journal-today.test.ts | Buka file yang sudah ada. Uji dua window bersamaan, pergantian hari saat dialog dan konflik. Konfirmasi sebelum create melalui provider resmi atau Custom. Tanpa bukti eksklusivitas gunakan navigasi saja. | JM-A3 dan bukti native create |
| JM-T13 | JM-T11, JM-T12 | Sol | JM-01/02/03 | toolbar/controller.ts, commands/toolbar-actions.ts, toolbar-actions.test.ts | Daftarkan aksi jurnal di dock dan command native yang lolos QA. Jangan isi ulang daftar kosong atau tampilkan Extract sebelum 05. Uji target, selection, Hemingway, IME dan Undo. | JM-A5 dan ID command |
| JM-END | JM-T13 | Sol | JM-01–06 | docs/development-status.md, docs/current-state.md, baseline, panduan dan changelog | Jalankan verify dan JM-A1–A5 di desktop, popout, Android serta iOS. Nonaktifkan plugin lalu baca Markdown. Ulangi WM-A3. Bedakan tiap bukti API dan kompatibilitas pola. | Hasil per versi, skenario dan blocker |

## Checkpoint dan batas

- Review T01–02, T03–04, T05–07, T08–09, T10–11 dan T12–13. Gunakan fixture
  untuk meneruskan pekerjaan independen ketika akses sumber belum tersedia.
  Bukti negatif T05/T06 cukup untuk menguji fallback T07. JM-END tetap tertahan
  bila dukungan wajib belum terbukti. Jangan mengubah kriteria agar lolos.
- T03 dan T09 dapat berjalan bersamaan dengan T01. Serialkan registry command,
  Settings dan integrasi pada editor. Gunakan satu parser untuk Duration dan Extract.
  Timeline dekoratif ditunda sesuai PLAN. Jangan menambahkan timer atau database.

## Bukti eksekusi

Status: pending, running, blocked atau passed. Aturan ada di [peta inisiatif](../writing-initiative.md).

| ID | Status | Bukti |
| --- | --- | --- |
| JM-T01 | passed | Dikerjakan Claude Sonnet. `settings.test.ts`: data lama mendapat preset tanpa mengubah resep lama, dua siklus muat dan simpan, nilai rusak kembali ke default per field. Deteksi mati dan sumber Custom secara default. |
| JM-T02 | passed | Dikerjakan Claude Sonnet. `writing-mode-active.test.ts`: masuk lewat command, keluar lewat Manual dan Normal, editor lain serta teks, seleksi dan undo identik. Dropdown memakai daftar yang sama dengan dock, jadi Manual pindah ke urutan terakhir. JM-A4 native belum diuji. |
| JM-T03 | passed | Dikerjakan MiMo V2.6 Flash Free, klaim kunci diperiksa ulang. Lihat [bukti API kalender](#bukti-api-kalender). |
| JM-T04 | passed | Dikerjakan DeepSeek V4.1 Flash Free, inti pencocokan diringkas saat integrasi. `journal-path.test.ts`: pola ISO dan subfolder bertingkat, tahun kabisat, tahun induk salah, traversal, event T0900 dan catatan pekanan ditolak, serta setiap hari 2023 sampai 2028 bolak-balik. |
| JM-T05 | passed | Dikerjakan DeepSeek V4.1 Flash Free, dirapikan saat integrasi. `journal-core.test.ts`: bawaan, folder dan format kustom, tahun kabisat, plugin mati, bentuk data tidak dikenal, perubahan pengaturan langsung terbaca, dan objek beku membuktikan tidak ada tulis atau pemanggilan method internal. Lihat [uji native deteksi](#uji-native-deteksi). |
| JM-T06 | passed | Dikerjakan DeepSeek V4.1 Flash Free, dirapikan saat integrasi. `journal-navigator.test.ts`: pola `timeline` bertingkat, profil aktif, mode Daily Notes mengikuti Core, setiap keadaan tidak tersedia, serta Auto saat sejalan dan bertentangan. Lihat [uji native deteksi](#uji-native-deteksi). |
| JM-T07 | passed | Dikerjakan DeepSeek V4.1 Flash Free dengan penyedia tiruan. `journal-resolution.test.ts`: sumber sejalan digabung, konflik menolak Auto, pilihan eksplisit tidak pernah pindah sumber, dan tidak ada jalur tulis. JM-A2/A3 per sumber nyata menunggu JM-T05 dan JM-T06. |
| JM-T08 | passed | Dikerjakan Claude Sonnet. `journal-activation.test.ts` dan `settings-navigation.test.ts`: daily A ke B ke manuskrip memulihkan baseline pertama, dua leaf dan popout tiruan, pilihan manual dan tersimpan menang, rename, konflik sumber, hasil terlambat dan unload. Deteksi hanya membaca path. Lihat [uji native deteksi](#uji-native-deteksi). |
| JM-T09 | passed | Dikerjakan Claude Sonnet. `journal-entry.test.ts` (100 kasus): anak, baris lanjutan, blok kode, saudara, waktu tidak valid, seleksi lintas entri, dan struktur ambigu ditolak. Uji acak terpisah atas 6.000 dokumen tidak menemukan batas yang salah. Contoh rentang ada di tes untuk JE-T01. |
| JM-T10 | passed | Dikerjakan Claude Sonnet. `journal-new-entry.test.ts` memakai guard toolbar yang nyata: jam 00:00, 08:15 dan 23:59, subtree, baris kosong, satu langkah undo, serta penolakan IME, multiseleksi, Hemingway, paragraf, kode dan rentang tersembunyi. Teks berindentasi tepat di bawah baris kosong masih menjadi bagian bullet baru. |
| JM-T11 | passed | Dikerjakan Claude Sonnet. `journal-duration.test.ts`: hanya token waktu yang berubah, lintas tengah malam perlu konfirmasi kedua, dan batal, waktu sama atau target berubah tidak menulis. Rentang dengan spasi atau tanda hubung ditolak. |
| JM-T12 | passed | Dikerjakan Claude Sonnet. `journal-today.test.ts` (48 kasus): tanggal lokal, tengah malam dan pengaturan berubah saat dialog, dua window, balapan pembuatan, folder hilang, konflik sumber, dan unload. Sepuluh pengaman dirusak satu per satu dan semuanya tertangkap. Hanya Custom yang membuat catatan, selalu lewat konfirmasi dan tanpa membuat folder. Core dan Navigator hanya navigasi. |
| JM-T13 | passed | Dikerjakan DeepSeek V4.1 Flash Free. `journal-dock.test.ts`: tombol berjalan sekali di pane yang benar, termasuk pane tidak aktif, penolakan Hemingway, multiseleksi dan IME, satu undo, serta Extract tidak pernah ditawarkan. Daftar tersimpan, termasuk yang kosong, tidak diubah. `commands.test.ts`: 25 command mobile. JM-A5 di perangkat belum diuji. |
| JM-END | pending | — |

### Keputusan urutan

TB-END masih menunggu QA mobile dan popout. Maintainer meminta 04 dimulai setelah menerima hasil
desktop, jadi prasyarat itu dianggap terpenuhi untuk implementasi. JM-END tetap menunggu bukti native.
JM-T04 dikerjakan bersamaan dengan JM-T03 karena hanya berisi fungsi murni pencocokan path.

### Bukti API kalender

Diperiksa 1 Januari 2027 dari sumber publik. Perilaku runtime tidak dijalankan.

| Sumber dan versi | Lisensi | Tanggal dari path | Buka atau buat hari ini |
| --- | --- | --- | --- |
| [Tipe Obsidian](https://registry.npmjs.org/obsidian/1.14.4) 1.14.4 | MIT | Tidak ada | Tidak ada |
| [URI Obsidian](https://obsidian.md/help/uri) | Tidak diketahui | Tidak ada | `obsidian://daily`, membuat catatan jika belum ada dan memerlukan Daily notes aktif |
| [daily-notes-interface](https://github.com/liamcain/obsidian-daily-notes-interface) 0.9.5 | MIT | `getDateFromPath` | Ada, tetapi membaca `internalPlugins` yang tidak publik |
| [Notebook Navigator](https://github.com/johansan/notebook-navigator/blob/main/docs/api-reference.md) 3.6.2, API 2.0.0 | GPL-3.0 | Tidak ada | Command pengguna saja, bukan API |

Unimian tidak diteliti di sini dan tetap opsional. Setelah riset ini, maintainer mengizinkan akses
internal read-only, dicatat sebagai amandemen ADR-011. Kode Navigator 3.6.2 dan data di `univault`
menunjukkan mode kalender sendiri dengan pola `YYYY/YYYY-MM/YYYY-MM-DD` di folder profil `timeline`.
Core di vault itu masih memakai root dan format bawaan, jadi Auto akan melaporkan konflik di sana.

### Uji native awal

1 Januari 2027 · `univault`, Obsidian 1.16.2 desktop Linux, lewat CLI pada catatan sementara yang
dihapus kembali. Ini bukan acceptance maintainer.

- Mode Journaling hanya menyalakan efek lokalnya. New Entry menulis satu bullet setelah subtree,
  caret siap setelah spasi, dan satu undo memulihkan teks serta caret. Paragraf biasa ditolak.
- Dialog Duration mendapat fokus, meminta konfirmasi kedua untuk hari berikutnya, dan hanya
  mengubah token waktu. Checkbox dan block ID utuh, fokus kembali ke editor.
- Migrasi hanya menambah grup `journaling` dan presetnya. Catatan lain tidak berubah.
- Belum diuji: keyboard dan IME nyata, Escape, fold, fokus outline, popout, dan mobile.

### Uji native deteksi

1 Januari 2027 · `univault`, Obsidian 1.16.2 desktop Linux, Notebook Navigator 3.6.2, lewat CLI.
Ini bukan acceptance maintainer.

- Navigator menghasilkan `timeline/2027/2027-01/2027-01-01.md` dan Core `2027-01-01.md` untuk hari
  yang sama. Dengan Auto, konflik itu tidak mengganti mode. Memilih Navigator mengaktifkan Journaling.
- Pada split, hanya pane yang membuka daily note berganti mode. Kembali ke manuskrip atau mematikan
  deteksi memulihkan mode awal. Pilihan manual Editing bertahan saat fokus berpindah.
- Isi catatan dan pengaturan Notebook Navigator tidak berubah.
- Mononote aktif di vault ini. Bila daily note sudah terbuka di tab lain, tab kedua ditutup atau
  kembali ke catatan sebelumnya setelah mendapat fokus.
- Belum diuji: popout, rename, mobile, screen reader, dan halaman Settings secara visual.

### Uji native Open Today

1 Januari 2027 · lingkungan yang sama, memakai folder sementara yang dihapus kembali.

- Navigator tanpa catatan hari ini dan Auto yang bertentangan hanya menampilkan penjelasan.
- Custom tanpa folder menolak dan menyebut nama foldernya. Dua panggilan beruntun membuka satu dialog.
- Fokus awal ada pada Create. Cancel tidak membuat file. Create membuat satu catatan dan membukanya,
  dan panggilan berikutnya memakai tab yang sama.
- Belum diuji: Escape dan Enter nyata, popout, dua window, dan mobile.

### Uji native dock jurnal

1 Januari 2027 · lingkungan yang sama, dengan klik simulasi pada catatan sementara.

- Dock menampilkan tiga aksi jurnal tanpa meluap. New entry dari dock pane tidak aktif menulis di
  pane itu dan mengaktifkannya. Satu undo memulihkan teks. Set duration membuka dialognya.
- Daftar aksi Journaling di `univault` sudah tersimpan oleh versi sebelumnya, jadi tidak diisi ulang.
  Pengguna menambahkannya lewat Settings.
- Belum diuji: popout, IME nyata, dan toolbar mobile.

### Umpan balik maintainer

1 Januari 2027 · Journaling di desktop dinyatakan cukup baik. Popup durasi perlu format 24 jam
dan tata letak yang lebih lapang. Perbaikan dikerjakan Claude Sonnet dengan ID JM-T11.

- Kolom jam memakai teks 24 jam. Jam selesai dan durasi saling mengikuti, dengan pilihan cepat.
- Native di `univault`: `935` menjadi `09:35`, 90 menit menjadi `10:20`, `2500` ditolak, dan akhir
  lebih awal ditandai next day. Checkbox dan block ID utuh, satu undo memulihkan teks.
- Belum diuji: keyboard angka di HP, popout, tema gelap, dan Escape nyata.
