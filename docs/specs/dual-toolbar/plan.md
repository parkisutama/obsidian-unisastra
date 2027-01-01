# Rencana toolbar ganda

PLAN disetujui maintainer pada 31 Desember 2026. [TASKS](tasks.md) disetujui untuk implementasi.
[Spesifikasi](spec.md) · [ADR-010](../../reference/decisions/ADR-010-dual-toolbar.md)

## Pilihan produk

- Tempatkan dock di bawah editor, di atas status bar. Gunakan panel tertambat
  untuk migrasi dan sediakan gaya unibody. Pertahankan tombol berlabel mode
  efektif saat auto-hide. Buka aksi saat pointer masuk atau fokus keyboard
  masuk. Sembunyikan saat mengetik atau keluar jika tidak ada fokus kontrol
  maupun menu terbuka, tanpa penundaan tambahan. Escape menutup menu dan
  mengembalikan fokus ke pemicu yang masih valid.
- Gunakan delapan item `TOOLBAR_ITEMS` sebagai katalog awal dan salin urutan
  lama untuk setiap mode, termasuk Manual (`none`) dengan daftar sendiri.
  Usulkan pin untuk mengubah aktivasi dock saja, tanpa mengubah seleksi.
- Kandidat mobile adalah lima ID `set-writing-mode-*` lama dan 16 ID
  `floaty-*` yang terdaftar sekarang. Bekukan daftar eksplisit saat disetujui.
  Command baru tidak otomatis masuk. Uji keterlihatan dan eksekusi native
  sebelum mendokumentasikan dukungan.

## Urutan integrasi dan batas modul

1. **Migrasi (TB-01/02).** Di `src/capabilities/features/toolbar/settings.ts`
   dan `src/capabilities/settings.ts`, baca data mentah sebelum penggabungan
   default. Tanpa flag baru, `enabled: false` mematikan keduanya. Jika aktif,
   `dockAlwaysVisible` atau mode dock memilih dock saja, selain itu seleksi
   saja. Untuk data parsial, gunakan flag boolean baru per bidang bila ada,
   termasuk false. Ikuti proyeksi ADR saat menyimpan. Normalisasi urutan lama
   seperti sekarang. Untuk daftar per mode, hapus duplikat tanpa mengisi
   kembali item yang dihapus. Gunakan salinan default hanya bila daftar
   hilang atau rusak. Simpan ID opsional yang dikenal meski penyedianya
   belum aktif, sembunyikan saat render. Pertahankan smart URL dan timer.
   Buktikan hasil stabil setelah dua siklus simpan dan muat.
2. **Target (TB-02/03).** Setelah [02](../editor-scoped-writing-modes/spec.md),
   hubungkan `src/lib.ts`, `src/cm6/toolbar-selection.ts` dan
   `toolbar/controller.ts` ke konteks editor. Tangkap identitas ADR saat
   membuka menu atau memulai aksi. Periksa ulang sebelum callback, termasuk
   A→B→A. Jangan mencari editor pengganti. Untuk clipboard, batalkan saat
   target aktif, dokumen, rentang atau izin berubah. Pertahankan dukungan
   membalik arah seleksi pada rentang sama. Uji pembatalan sebelum memasang UI.
3. **Desktop (TB-01/02).** Pisahkan render di `components/floaty-toolbar/toolbar.ts`
   dan `styles/ui/_floaty-toolbar.scss`. Pakai kelas lama, ukur ruang dock
   dan pindahkan toolbar seleksi ke sisi lain seleksi bila bertabrakan.
   Pisahkan kelayakan pemilih mode dari izin edit Hemingway. Di
   `components/typewriter-settings.ts` dan `toolbar-button-order.ts`,
   sediakan tambah, hapus dan pindah per mode dengan keyboard. Ikat gesture
   reorder ke mode awal dan batalkan saat mode berubah. Saat detach,
   reconfigurasi, penutupan popout atau unload, invalidasi callback dahulu,
   lalu lepaskan menu, listener, gesture dan DOM melalui document/window
   pemilik. Batalkan frame bersama bila tidak ada editor tersisa.
4. **Mobile (TB-03).** Setelah target stabil, jalur ini dapat diuji paralel
   dengan desktop. Di `capabilities/commands/toolbar-actions.ts` dan
   `set-writing-mode.ts`, selaraskan pemeriksaan ketersediaan dan eksekusi
   dengan daftar yang disetujui. Pisahkan larangan render mobile dari izin
   command pada controller. Gunakan `toolbar/executor.ts` untuk formatting
   dan 02 untuk mode. Dokumentasikan ID, prasyarat seleksi atau kursor,
   pemasangan dan urutan manual di panduan pengguna workspace.

Sesuai [peta inisiatif](../writing-initiative.md), gunakan penyedia uji untuk
Journaling di 03. Komposisi memasok mode dan aksi opsional dari 04 dan 05
saat tersedia. Ulangi integrasi nyata di sana tanpa impor balik dari toolbar.

## Bukti yang diperlukan

| Kriteria | Vitest di tests/ | Acceptance native di vault uji |
| --- | --- | --- |
| TB-AC-01/02 | toolbar-controller.test.ts menguji kombinasi flag, gaya, persistensi dan pemilih saat Hemingway | Desktop dan popout, empat kombinasi, kedua gaya × kedua visibilitas, pointer dan Tab saat mengetik atau tanpa seleksi, keluar Hemingway tanpa edit |
| TB-AC-03/04 | settings.test.ts, toolbar-reorder.test.ts dan commands.test.ts menguji migrasi, isolasi daftar, daftar kosong dan ID lama | Dua leaf dengan mode berbeda, ubah urutan satu mode lalu reload, ulangi empat profil lama dan hotkey |
| TB-AC-05 | toolbar-actions.test.ts menguji opt-out, platform, Reading Mode, read-only, Hemingway, multiseleksi, batas outliner, clipboard tertunda dan undo | Desktop dan popout, pindah editor saat clipboard dibaca, cek kedua catatan, folding dan satu undo per edit |
| TB-AC-06 | commands.test.ts menguji daftar mobile, target dan penolakan platform | Perangkat mobile, pasang dan urutkan tiap command, jalankan pada target sah dan terlarang, pastikan UI desktop absen |
| TB-AC-07 | toolbar-controller.test.ts dan toolbar-elapsed.test.ts menguji callback usang, frame dan timer | Ganti file saat menu terbuka, tutup popout dan unload, periksa fokus, seleksi serta respons editor lain |

Saat implementasi, jalankan uji terkait dan `pnpm run check` per bagian,
lalu `pnpm run verify`. Tinjau arah dependensi secara manual. Perbarui
baseline dan current state sesuai bukti, lalu catat hasil otomatis dan
acceptance tiap platform secara terpisah di development status.
