# ADR-011 — Identitas daily note dan entri Markdown

- Status: Accepted (keputusan desain, 2026-12-31, belum diimplementasikan)
- Tanggal: 2026-12-31
- Acuan [JM-01–06](../../specs/journaling-mode/spec.md) dan [PLAN 04](../../specs/journaling-mode/plan.md)

## Konteks

Daily note, event hingga menit dan dokumen biasa bisa berdampingan. Membaca tanggal
dari awalan nama file akan mengaktifkan preset pada event dan dapat mengarahkan
ekstraksi ke tanggal yang salah. Mode manual juga harus berfungsi tanpa kalender.

## Keputusan

- Di `src/capabilities/features/journaling/`, pisahkan resolusi identitas read-only
  dari perintah Open Today. Hasil resolver berupa `match` dengan tanggal kalender lokal,
  path vault lengkap dan sumber, atau `none`, `ambiguous`, `unavailable` beserta alasan.
  Gunakan satu hasil tervalidasi untuk preset, navigasi dan ekstraksi. Jangan menyimpan
  hasil deteksi sebagai pilihan permanen.
- Daftarkan preset `journaling` melalui mekanisme 02. Settings baru di grup
  `journaling` menyimpan pilihan sumber, folder, pola dan sakelar otomatis.
  Default migrasi mengusulkan otomatisasi mati, Custom dengan contoh
  `Daily/YYYY-MM-DD.md`, tanpa membuat folder. Tambahkan command lokal
  `set-writing-mode-journaling`, `new-journal-entry`, `set-journal-duration`
  dan `open-journal-today`. Pemilih mode menyediakan jalan keluar.
- Hanya gunakan kontrak sumber yang telah diverifikasi. Akses pengaturan internal
  melalui library juga memerlukan keputusan. Jangan memuat plugin lain sebagai syarat
  aktivasi. Jika sumber yang dipilih hilang, beri alasan dan tawarkan Custom.
- Format entri memakai bullet Markdown dengan waktu lokal 24 jam `HH:mm` atau
  `HH:mm–HH:mm`. Terima pula checkbox Markdown sebelum jam. Usulan rentang dengan
  akhir lebih awal berarti lintas tengah malam setelah konfirmasi pengguna.
  Tanggal file mengikuti awal pada daily sumber. Waktu sama ambigu untuk durasi.
  Jangan mengubah teks lama saat membuka catatan.
- Parser bersama di `src/cm6/` menyediakan posisi marker, checkbox, token waktu,
  isi dan subtree utuh atau alasan penolakan. Duration dan Extract memakai parser
  yang sama. Ekstraksi memiliki pembatasan tambahan di [ADR-012](ADR-012-journal-entry-extraction.md).
  Pertahankan [Smart lists](ADR-008-native-smart-lists-and-outline-ops.md) tanpa
  handler Enter atau Tab baru.

## Amandemen 1 Januari 2027: akses internal read-only

Obsidian dan Notebook Navigator tidak punya API publik untuk path harian. Maintainer
mengizinkan pembacaan API internal Daily Notes serta kode Notebook Navigator.

- Core dibaca dari `options.folder` dan `options.format` milik plugin internal `daily-notes`.
  Navigator dibaca dari pengaturan yang sudah dimuat di memori: mode kalender, pola harian
  dan folder pada profil vault aktif. Jika Navigator memakai mode Daily Notes, ikuti Core.
- Hanya baca. Jangan memanggil method internal, menulis pengaturan plugin lain, atau
  membaca file `data.json` mereka. Bentuk data yang tidak dikenal, plugin mati, dan pola
  yang tidak dapat dibalik dilaporkan `unavailable` beserta alasannya.
- Akses ini hanya ada di `core.ts` dan `navigator.ts`. Tidak ada dependency baru.
- Auto menggabungkan Core dan Navigator. Custom hanya berlaku bila dipilih, karena folder
  bawaannya akan selalu bertentangan dengan sumber lain.

## Alternatif dan konsekuensi

Path berdasarkan folder saja salah mengenali event. Penanda frontmatter wajib
menambah perubahan pada vault lama. Membaca berkas konfigurasi privat plugin lain
mengikat Unisastra pada format yang dapat berubah. Kontrak eksplisit memerlukan
pengujian versi per penyedia dan dapat menunda deteksi otomatis. Markdown tetap
terbaca ketika seluruh plugin dinonaktifkan.
