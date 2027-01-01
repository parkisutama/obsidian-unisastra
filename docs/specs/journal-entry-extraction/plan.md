# Rencana ekstraksi entri jurnal — V1

PLAN disetujui maintainer pada 31 Desember 2026. [TASKS](tasks.md) disetujui untuk implementasi.
Acuan [spec](spec.md), [inisiatif](../writing-initiative.md) dan
[ADR-012](../../reference/decisions/ADR-012-journal-entry-extraction.md).

## Urutan dan batas modul

1. Validasi kontrak 02 untuk leaf, view, file dan generasi serta 04 untuk
   path, tanggal, token waktu dan rentang subtree lengkap. Di
   `src/cm6/journal-entry-extraction.ts`, bentuk perubahan murni dari snapshot
   dokumen dan selection. [resolveListItem](../../../src/cm6/list-service.ts)
   berhenti pada baris tanpa node list. Jangan jadikan hasilnya bukti bahwa
   baris lanjutan, baris kosong atau kode sudah tercakup. Uji hasil parse ulang
   event dan indeks terhadap struktur asli, termasuk batas newline terakhir.
2. Secara paralel dengan fixture Markdown, buktikan di vault uji bahwa API
   pembuatan tujuan menolak benturan saat tulis, termasuk dua pemanggil.
   Pemeriksaan keberadaan lalu `Vault.create` saja belum membuktikan eksklusivitas.
   Jika jaminan ini tidak tersedia pada platform sasaran, blokir jalur tulis
   dan bawa batas API ke maintainer. Jangan memakai adapter overwrite.
3. Setelah dua bukti tersebut, tempatkan koordinasi dan akses App di
   `src/capabilities/features/journal-entry-extraction/`. Pisahkan pemeriksaan
   rujukan dan akses Vault agar kegagalan tiap tahap dapat disimulasikan.
   CM6 tidak mengimpor capability. Hubungkan `src/capabilities/commands/index.ts`
   dan dock 03 melalui komposisi yang sama di `src/main.ts` setelah pengujian
   konflik dan pemulihan lulus. Lepaskan listener dan batalkan operasi saat unload.

## Protokol operasi

- Tangkap identitas 02, versi dokumen, path, selection dan batas fokus.
  Tolak embed, read-only, seleksi lintas entri, indeks lama, parse ambigu dan
  rentang yang tidak seluruhnya dapat diedit. Kunci sumber dan path tujuan
  selama operasi dalam satu instance. Lepaskan kunci pada semua hasil.
- Periksa Markdown snapshot, termasuk rujukan dari luar subtree. Bandingkan
  tujuan file dan subpath link serta embed dari kedua lokasi dengan resolver
  Obsidian. Tolak konteks berisiko menurut ADR, cache basi, hasil ambigu atau
  definisi yang terpisah. Sebutkan token dan alasan pembatalan. Tolak path event yang juga teridentifikasi sebagai daily note. Cek konflik
  file, folder dan tab tujuan. Validasi ulang sumber sebelum membuat event.
- Buat sekali, baca kembali tanpa cache dan cocokkan identitas, path serta
  seluruh isi event. Pantau perubahan, rename dan delete kedua file. Setelah
  penantian terakhir, ulangi guard sumber dan tujuan tanpa jeda sebelum
  dispatch. Jangan beralih ke file aktif global. Gunakan satu transaksi CM6
  terisolasi dalam riwayat, caret di akhir tautan, tanpa mengganti dokumen
  penuh. Verifikasi hasil aktual jika filter transaksi menolak atau mengubah edit.
- Jika pembuatan gagal atau hasilnya tidak pasti, jangan sentuh sumber.
  Jika dispatch gagal, jangan mengulang atau menghapus event. Laporkan keadaan
  kedua path termasuk bila belum diketahui, lewat jendela asal. Bedakan hasil
  editor dari persistensi disk. Setelah crash sebelum autosave, buka ulang
  kedua path dan bandingkan isi. Jika masih ada dua salinan, pengguna dapat
  mempertahankan sumber dan memindahkan event secara manual setelah pemeriksaan.
  Percobaan ulang tetap memeriksa konflik. Tidak ada replay otomatis.
- Jelaskan saat sukses bahwa Undo hanya mengembalikan daily note. Redo
  menerapkan kembali indeks melalui riwayat native tanpa membuat file baru.
  Kegagalan sebelum dispatch tidak menambah langkah Undo.

## Bukti yang diperlukan

| Kebutuhan dan acceptance | Vitest yang direncanakan di `tests/` |
| --- | --- |
| JE-01–03, JE-08 · JE-A01–02 | `journal-entry-extraction.test.ts` membandingkan snapshot sumber dan event, waktu tunggal dan rentang, tanggal berbeda dari perangkat, anak terlipat, kode, checklist, whitespace, sibling, seleksi dan konteks terlarang. |
| JE-04 · JE-A03 | `journal-entry-references.test.ts` menguji folder berspasi, embed relatif, fragment, definisi eksternal, backlink induk dan anak serta nol tulis saat ditolak. |
| JE-05–07 · JE-A04–06 | `journal-entry-operation.test.ts` menyisipkan konflik menit, aksi ulang, pergantian pane, edit serentak, unload dan kegagalan pada setiap batas async. Periksa kedua isi, pesan dan riwayat Undo/Redo. |
| JE-06–08 · JE-A07 | `journal-entry-command.test.ts` membandingkan command dan dock, dua view satu file, guard generasi, caret, fokus dan pelepasan listener. |

Jalankan `pnpm run check` per irisan dan `pnpm run verify` sebelum integrasi.
Di vault uji desktop, mobile dan popout, ulangi JE-A01–07 termasuk membuka
tautan di Live Preview dan Reading View, memeriksa embed, fold lain, fokus
outline, pesan di jendela asal dan membuka ulang vault setelah interupsi.
Catat hasil tiap platform dan batas yang belum terbukti di development-status.
Perbarui current-state, baseline serta panduan pengguna dan pemulihan setelah
verifikasi. Keputusan format, cakupan dan Undo mengikuti ADR-012.
