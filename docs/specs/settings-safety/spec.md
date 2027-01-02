# Keamanan settings di disk

Status: disetujui maintainer (G2) pada 2 Januari 2027, termasuk kedua rekomendasi di bawah. Dasar: QR-T11, QR-N11 dan QR-N15 pada
[plan kualitas](../quality-roadmap/plan.md).

## Masalah

- **Berkas rusak ditimpa (QR-N15).** `src/lib.ts` selalu menyimpan setelah memuat. Jika `data.json` tidak dapat dibaca,
  plugin memuat nilai bawaan lalu menulisnya ke disk. Terbukti di Obsidian 1.16.3: isi lama hilang tanpa pemberitahuan.
- **Perubahan dari luar tertimpa (QR-N11).** Plugin tidak memuat ulang `data.json` yang berubah karena sinkronisasi.
  Simpanan berikutnya, termasuk posisi kursor, menulis seluruh settings lama dari memori. Ini hasil pembacaan kode.

## Perilaku yang diminta

1. Jika `data.json` ada tetapi tidak terbaca, salin isinya ke `data.json.bak` sebelum tulisan pertama.
   Plugin tetap aktif dengan nilai bawaan dan menampilkan satu notice yang menyebut nama cadangan.
2. Cadangan yang sudah ada tidak ditimpa. Jika cadangan gagal dibuat, atau cadangan lama berisi data lain, plugin
   tidak menulis settings pada sesi itu dan menampilkan notice.
3. Jika `data.json` berubah dari luar, plugin memuat settings baru dan menerapkannya ke fitur aktif tanpa restart.
4. Simpanan yang masih antre saat perubahan datang dibuang. Settings dari disk yang dipakai.
5. Jika isi baru dari luar tidak terbaca, settings di memori tetap dipakai dan aturan 1 dan 2 berlaku.

Instalasi baru tanpa `data.json`, migrasi settings lama dan bentuk data yang tersimpan tidak berubah.

## Kriteria penerimaan

- Tes mencakup kelima perilaku serta instalasi baru dan migrasi pra-1.2.0.
- Di `univault`, berkas rusak menghasilkan cadangan dengan isi yang sama persis.
- Di `univault`, perubahan satu nilai di disk tetap ada setelah kursor dipindahkan dan disimpan.

## Keputusan maintainer

1. Saat settings berubah di dua tempat, apakah versi disk selalu menang? Rekomendasi: ya. Paling buruk, perubahan lokal
   yang belum tersimpan hilang. Penggabungan per nilai lebih rumit dan belum terbukti perlu.
2. Apakah cadangan cukup satu berkas? Rekomendasi: ya, agar folder plugin tidak terus bertambah.
