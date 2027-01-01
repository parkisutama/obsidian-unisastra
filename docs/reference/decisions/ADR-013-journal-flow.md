# ADR-013: Keadaan alur jurnal dibaca dari Markdown

- Status: Accepted (2027-01-01, diimplementasikan)
- Acuan [JF-01–09](../../specs/journal-flow/spec.md) dan [ADR-011](ADR-011-journaling.md)

## Konteks

Dock perlu mengetahui apakah ada kegiatan berjalan. Menyimpan timer di luar catatan membuat
dua sumber yang bisa berbeda setelah restart, sync, atau penyuntingan manual.

## Keputusan

- Kegiatan berjalan adalah entri tingkat atas terakhir pada catatan hari ini dengan checkbox
  kosong dan satu jam mulai yang tidak melewati jam sekarang. Tidak ada timer yang disimpan.
- Satu pembaca murni memakai parser entri dari ADR-011. Dock, command, dan agenda nanti
  memakai pembaca yang sama. Struktur ambigu menghasilkan penolakan.
- Tombol Mulai atau Selesai tampil tetap di samping pemilih mode Journaling. Ia tidak masuk daftar
  aksi pengguna, sehingga daftar tersimpan tidak perlu dimigrasikan.
- Jam ditulis dan ditampilkan dalam format 24 jam `HH:mm` di semua permukaan, termasuk popup.
  Kolom jam bawaan sistem tidak dipakai karena formatnya mengikuti bahasa perangkat.

## Konsekuensi

Tugas berjam yang direncanakan di masa depan tidak dianggap berjalan sampai jamnya lewat.
Mengubah teks langsung mengubah keadaan tombol. Catatan tetap terbaca tanpa plugin.

## Amendemen 1 Januari 2027

Kegiatan berjalan kini dapat berada di tingkat mana pun (JF-10–17). Keadaan tetap dibaca dari teks.
Waktu satu tugas adalah jumlah sesi di bawahnya, dihitung saat ditampilkan dan tidak ditulis.
