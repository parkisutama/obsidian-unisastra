# ADR-012: Ekstraksi entri jurnal ke file event

- Date: 2026-12-31.
- Status: Accepted (keputusan desain, 2026-12-31, belum diimplementasikan).
- Kontrak [JE-01–08](../../specs/journal-entry-extraction/spec.md) dan
  [rencana verifikasi](../../specs/journal-entry-extraction/plan.md).

## Konteks

Editor menyimpan riwayat daily note sementara Vault membuat file terpisah.
Keduanya tidak berbagi transaksi. Perubahan lokasi juga dapat mengubah makna
tautan meski teks Markdown tetap persis sama.

## Keputusan

Command baru `extract-journal-entry` dan aksi Extract di dock memakai satu operasi.
Terima satu bullet berwaktu tingkat teratas yang berdiri sendiri menurut parser
04. Tolak induk task, ketergantungan pada konteks luar dan entri tanpa isi.
Tanggal daily note dan menit mulai menentukan nama `YYYY-MM-DDTHHmm.md` di
folder yang sama. Ikuti aturan rentang 04 tanpa menghitung ulang tanggal.

Simpan subtree asli termasuk marker, waktu dan anak sebagai seluruh isi event.
Nama file menjadi judul tanpa heading atau frontmatter tambahan. Misalnya
untuk daily note bertanggal 31 Desember 2026, isi event tetap seperti berikut.

```markdown
- 09:30–10:15 Rapat
  - [ ] Kirim catatan
```

Daily note mempertahankan prefiks asli hingga akhir waktu serta satu spasi
sebelum tautan baru.

```markdown
- 09:30–10:15 [Buka event](./2026-12-31T0930.md)
```

Tolak sebelum menulis jika subtree membawa block ID, heading yang menjadi
jangkar, fragment lokal atau definisi yang bergantung pada konteks dokumen.
Terapkan aturan sama bila tujuan link atau embed, termasuk rujukan masuk,
tidak dapat dibuktikan tetap sama. Jangan memindahkan ID ke indeks karena
embed lama akan menampilkan indeks alih-alih isi. Jangan mengedit backlink.

Buat tujuan secara eksklusif, verifikasi isi, lalu ganti sumber dalam satu
transaksi editor. Setiap konflik menghentikan operasi. Pertahankan event
pada kegagalan parsial, Undo dan Redo. Undo hanya memulihkan sumber.
Laporkan kedua path dan keadaan terakhir yang dapat diverifikasi.

## Alternatif dan konsekuensi

- Menghapus sumber dahulu berisiko kehilangan isi jika pembuatan gagal.
  Menghapus event saat rollback atau Undo berisiko membuang edit baru.
  Urutan pilihan dapat meninggalkan dua salinan yang perlu diperiksa pengguna.
- Mengubah bullet menjadi prosa memerlukan penulisan ulang indentasi, checklist
  dan kode. Salinan utuh mempertahankan struktur dengan biaya pengulangan waktu.
- Menambah sufiks saat konflik mengaburkan identitas entri saat mencoba ulang.
  Pengguna perlu menyelesaikan konflik menit yang sama secara eksplisit.
- Cakupan V1 lebih sempit untuk entri dengan rujukan atau induk kompleks.
  Tidak ada migrasi, perubahan ID lama, versi minimum baru atau dependensi Node.
