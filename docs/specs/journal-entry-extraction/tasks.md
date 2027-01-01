# Tugas ekstraksi entri jurnal — V1

TASKS disetujui 31 Desember 2026. Semua tugas
berstatus pending. Acuan [spec](spec.md), [plan](plan.md),
[ADR-012](../../reference/decisions/ADR-012-journal-entry-extraction.md) dan
[gate inisiatif](../writing-initiative.md). Nama file baru pada tabel
menunjukkan area kerja yang direncanakan.

| Tugas | Prasyarat | Model | Kebutuhan | File atau area | Perilaku dan hasil uji | Dokumentasi atau bukti |
| --- | --- | --- | --- | --- | --- | --- |
| JE-T01 | JM-END | Sol | JE-01, JE-02, JE-03, JE-08 | `src/cm6/journal-entry-extraction.ts`, `tests/journal-entry-extraction.test.ts` | Bentuk event utuh dan indeks dari snapshot. Fixture waktu tunggal/rentang memakai tanggal daily note yang berbeda dari perangkat. Fixture anak terlipat, checklist, kelanjutan, baris kosong dan blok kode mempertahankan makna saat diparse ulang, prefiks waktu indeks, sibling, heading berikutnya dan batas newline. Seleksi lintas entri, target di blok kode, induk task, konteks luar, entri kosong, indeks lama dan parse ambigu tidak menghasilkan edit. | Rekam JE-A01–02 dan batas parser 04. |
| JE-T02 | JM-END | Astra | JE-05, JE-06 | API Vault pada vault uji desktop, mobile dan popout | Buktikan create eksklusif dengan dua pemanggil dan tujuan yang muncul setelah pemeriksaan awal. File atau folder yang ada tetap utuh, hanya satu create berhasil dan penolakan dapat diamati. Jika eksklusivitas tidak terbukti pada platform sasaran, hentikan jalur tulis dan bawa batas API ke maintainer. | Catat versi Obsidian, platform, langkah dan hasil JE-A04. |
| JE-T03 | JE-T01 | Astra | JE-04 | `src/capabilities/features/journal-entry-extraction/`, `tests/journal-entry-references.test.ts` | Bandingkan target file dan subpath sebelum/sesudah pindah. Fixture folder berspasi serta link dan embed relatif harus mempertahankan target. Fragment lokal, heading berjangkar, definisi yang bergantung pada dokumen, block ID induk/anak dan backlink, cache basi atau resolusi ambigu harus ditolak sebelum tulis dengan token dan alasan. | Rekam fixture JE-A03 dan hasil resolusi native di JE-END. |
| JE-T04 | JE-T02, JE-T03 | Astra | JE-05, JE-06, JE-07 | `src/capabilities/features/journal-entry-extraction/`, `tests/journal-entry-operation.test.ts` | Kunci sumber dan tujuan per instance dan lepas pada semua hasil. Tolak tujuan daily note, file, folder atau tab dan konflik create, tanpa overwrite. Uji ulang indeks, dua operasi, gagal create dan hasil create tak pasti. Baca event tanpa cache dan cocokkan identitas, path dan isi lengkap sebelum mengizinkan edit sumber. | Rekam JE-A04–05 beserta isi kedua path dan pesan konflik. |
| JE-T05 | JE-T04 | Astra | JE-06, JE-07, JE-08 | `src/capabilities/features/journal-entry-extraction/`, `tests/journal-entry-operation.test.ts` | Setelah await terakhir, validasi ulang leaf, view, generasi, snapshot dan rentang fokus serta identitas dan isi event tanpa jeda sebelum dispatch sumber. Uji pergantian pane/file, edit serentak, rename/delete, unload, perubahan event, rentang terlarang dan filter transaksi yang menolak atau mengubah edit. Ekstraksi sukses memakai satu transaksi riwayat terisolasi, caret di akhir tautan. Undo memulihkan sumber dan Redo mengembalikan indeks tanpa membuat file. Kegagalan sebelum dispatch tidak menambah langkah Undo. Jika hasil parsial atau tak pasti, pertahankan event dan laporkan status kedua path tanpa replay, delete atau overwrite. | Rekam JE-A05–07. Bedakan hasil editor dari persistensi disk. |
| JE-T06 | JE-T05 | Sol | JE-06, JE-07, JE-08 | `src/capabilities/commands/index.ts`, dock 03, `src/main.ts`, `tests/journal-entry-command.test.ts` | Command `extract-journal-entry` dan Extract di dock memanggil operasi yang sama pada editor asal. Fixture dua view satu file, embed, read-only, generasi basi dan unload memastikan guard, fokus, caret, pesan di jendela asal dan pelepasan listener. Saat sukses, pesan menjelaskan cakupan Undo. | Rekam JE-A02 dan JE-A07. |
| JE-END | JE-T06 | Sol | JE-01–08 | Panduan pengguna dan pemulihan, `docs/current-state.md`, `docs/development-status.md`, baseline arsitektur, `CHANGELOG.md` | Jalankan verifikasi akhir dan QA JE-A01–07 pada vault uji desktop, mobile dan popout. Buka tautan di Reading View dan Live Preview, cek embed, selection, fold lain, fokus outline, dua pane dan pesan jendela asal. Setelah interupsi sebelum autosave, buka ulang kedua path dan periksa salinan sebelum tindakan manual. | Catat hasil per platform dan skenario yang belum diperiksa. Perbarui kontrak terverifikasi, panduan pemulihan dan changelog. |

## Checkpoint

- Setelah JE-T01–03, periksa snapshot Markdown, penolakan rujukan dan bukti
  create eksklusif sebelum menghubungkan jalur tulis.
- Setelah JE-T04–05, periksa konflik, interleaving, pemulihan dan riwayat
  sebelum membuka aksi di command atau dock.
- Setelah JE-T06 dan JE-END, periksa kesetaraan aksi, hasil
  `pnpm run verify`, bukti native dan pembaruan dokumentasi.

Jalankan Vitest terarah dan `pnpm run check` per irisan implementasi. Hentikan
irisan jika guard dapat dilangkahi, ada perubahan pada file yang berkonflik,
atau isi pengguna tidak dapat dipulihkan. Catat kasus, hasil aktual dan
bukti yang masih diperlukan sebelum melanjutkan.

## Bukti eksekusi

Status: pending, running, blocked atau passed. Aturan ada di [peta inisiatif](../writing-initiative.md).

| ID | Status | Bukti |
| --- | --- | --- |
| JE-T01 | pending | — |
| JE-T02 | pending | — |
| JE-T03 | pending | — |
| JE-T04 | pending | — |
| JE-T05 | pending | — |
| JE-T06 | pending | — |
| JE-END | pending | — |
