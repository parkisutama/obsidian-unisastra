# TASKS 06: alur jurnal terpandu

Disetujui maintainer pada 1 Januari 2027. [Spec](spec.md) · [plan](plan.md).

| ID | Prasyarat | Kebutuhan | Area | Hasil uji |
| --- | --- | --- | --- | --- |
| JF-T01 | JM-T09 | JF-02, 03, 05 | `src/cm6/journal-day.ts` | Kegiatan berjalan, akhir terakhir, dan titik sisip dari teks. Tugas masa depan, sub-poin, kode dan struktur ambigu. |
| JF-T02 | JF-T01 | JF-02, 04, 05 | `journaling/flow.ts` | Mulai, Selesai, Baru selesai, refleksi kosong, satu undo, dan semua penolakan. |
| JF-T03 | JF-T02 | JF-01, 07 | toolbar dan dock | Label mengikuti teks, durasi per menit, dua pane, popout dan unload. |
| JF-T04 | JF-T02 | JF-01, 08 | command, Open Today | Tiga command, catatan lain, catatan belum ada, dan sumber bertentangan. |
| JF-T05 | JF-T02 | JF-04 | `src/cm6/` | Centang manual mengisi jam. Sync, undo dan tempel tidak. |
| JF-T06 | JF-T01 | JF-06 | `src/cm6/`, Settings | Huruf pertama, IME, tempel, undo, sub-poin, catatan kemarin dan sakelar. |
| JF-T07 | — | JF-09 | `settings.ts` | Default baru dan preset tersimpan utuh. |
| JF-T08 | JF-T02 | JF-10, 11 | `src/cm6/journal-day.ts` | Sesi bersarang, kegiatan berjalan, akhir terakhir, titik sisip dan total. |
| JF-T09 | JF-T08 | JF-10, 12–15 | `journaling/flow.ts` | Mulai di tiap tingkat, mulai lagi, berpindah, satu undo, teks lain utuh. |
| JF-T10 | JF-T03, T06 | JF-10, 16, 17 | dock, jam otomatis | Ikon tanpa teks, tooltip, checkbox tanpa jam otomatis. |
| JF-END | semua | JF-A1–A5 | dokumentasi | `verify`, QA desktop, popout, Android dan iOS. |

## Bukti eksekusi

Status: pending, running, blocked atau passed. Aturan ada di [peta inisiatif](../writing-initiative.md).

| ID | Status | Bukti |
| --- | --- | --- |
| JF-T01 | passed | DeepSeek V4.1 Flash Free, ditinjau. 61 tes di `tests/journal-day.test.ts`; 5.000 baris sekitar 5–17 ms. Frontmatter, kode atau komentar yang tidak ditutup ditolak. |
| JF-T02 | passed | Claude Sonnet, ditinjau. `tests/journal-flow.test.ts`: siklus penuh, satu undo, semua penolakan, prompt basi. Setelah dicoba maintainer, Mulai mengubah baris kursor di tempat dan Selesai tidak menambah sub-poin (Claude Opus). |
| JF-T03 | passed | Claude Sonnet, ditinjau. `tests/journal-guided.test.ts`: label, durasi per menit, dua pane, dua jendela, tengah malam dan unload. Obsidian 1.16.2 desktop: satu siklus, klik asli, satu tooltip, popout, tema gelap, lebar 340–900 px, durasi berganti tiap menit. |
| JF-T04 | passed | Claude Sonnet, ditinjau. `tests/journal-route.test.ts`: catatan lain, catatan belum ada, sumber bertentangan, klik ganda dan unload. Tiga command, 28 ID mobile. |
| JF-T05 | passed | Claude Sonnet, ditinjau. 61 tes di `tests/journal-tick.test.ts`; mengetik bertambah sekitar 1,2 µs per transaksi pada 5.000 baris. Obsidian 1.16.2: klik asli termasuk pane tidak aktif, command, undo, dua pane dan perubahan luar sesuai. |
| JF-T06 | passed | Claude Sonnet, ditinjau. 114 tes di `tests/journal-auto-time.test.ts`; mengetik bertambah sekitar 1 µs per ketukan pada 5.000 baris. Obsidian 1.16.2 dengan tombol asli: bullet, checkbox, Enter, undo dan redo, komposisi IME, sub-poin, angka, mode lain dan sakelar. Mobile mati sampai JF-A5. |
| JF-T07 | passed | DeepSeek V4.1 Flash Free, ditinjau. Default baru di `tests/settings.test.ts`; preset tersimpan tetap utuh, field yang hilang mengikuti default. |
| JF-T08 | passed | Claude Sonnet, ditinjau. `tests/journal-day.test.ts` dan `tests/journal-tick.test.ts`: sesi bersarang, total, sesi yang lupa ditutup. 5.000 baris sekitar 5 ms. |
| JF-T09 | passed | Claude Sonnet, ditinjau. `tests/journal-flow.test.ts`: semua kasus, 600 pohon acak, satu undo. Obsidian 1.16.2: mulai pada anak, lanjut dengan spasi dan tab, block ID, berpindah, undo, dan total di tooltip. |
| JF-T10 | passed | DeepSeek V4.1 Flash Free, ditinjau. `tests/journal-guided.test.ts` dan `tests/journal-auto-time.test.ts`. Obsidian 1.16.2: ikon tanpa teks dan tooltip dengan total. |
| JF-END | running | QA desktop dan popout lulus. Menunggu Android dan iOS (JF-A5), restart Obsidian (JF-A3), dan panduan pengguna. |
