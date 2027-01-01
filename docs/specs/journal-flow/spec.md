# Alur jurnal terpandu

SPECIFY 06 disetujui maintainer pada 1 Januari 2027 sebagai dasar [PLAN](plan.md).
Bergantung pada [Journaling Mode](../journaling-mode/spec.md) dan [dock](../dual-toolbar/spec.md).

## Masalah dan tujuan

Maintainer mencatat jurnal saat jeda: bekerja, istirahat, menulis jurnal, lalu bekerja lagi.
Entri biasanya menyusul, kadang satu kegiatan dan kadang beberapa. Refleksi ditulis langsung.
Belum ada alur tetap, dan alat ini diharapkan membentuknya.

Pola ini sejalan dengan [interstitial journaling](https://nesslabs.com/interstitial-journaling).
Karena itu dock menunjukkan satu langkah berikutnya, bukan daftar pilihan.
Berhasil berarti satu siklus selesai dengan dua klik dan mengetik, tanpa menghitung jam sendiri.

## Alur bawaan

```text
tulis tugas  →  [Mulai]  →  kerja  →  [Selesai · 32 mnt]  →  Enter, tugas berikutnya
```

```markdown
- 08:15–09:40 Menulis bab 2
- 09:42 Pembukanya terlalu panjang
- [x] 09:55–11:10 Revisi pembuka
  - Lebih lancar setelah kerangkanya dipotong
```

## Kontrak perilaku

- **JF-01 Satu tombol.** Dock Journaling menampilkan Mulai, atau Selesai beserta durasi bila ada
  kegiatan berjalan. Baru selesai ada di sebelahnya. Ketiganya juga tersedia sebagai command
  terpisah agar dapat diberi hotkey dan dipakai tanpa alur terpandu.
- **JF-02 Mulai** mengubah bullet atau tugas tingkat atas di baris kursor menjadi `- [ ] HH:mm teks`
  di tempat. Teks, sub-poin, dan letak kursor tetap. Satu jam yang sudah ada diganti jam sekarang,
  karena yang diukur adalah saat kegiatan dimulai. Di baris lain, seperti sub-poin, paragraf, atau
  entri yang sudah selesai, Mulai menulis baris baru setelah entri berwaktu terakhir. Baris baru juga
  dipakai bila catatan hari ini baru dibuka oleh aksi ini. Bila ada kegiatan berjalan, aksi ini menolak dan menunjuk
  kegiatan tersebut.
- **JF-03 Kegiatan berjalan** adalah entri tingkat atas terakhir di catatan hari ini yang berupa
  checkbox kosong dengan satu jam mulai yang tidak melewati jam sekarang. Bullet biasa dengan satu
  jam adalah catatan sesaat. Keadaan selalu dibaca dari teks, sehingga tetap benar setelah restart.
- **JF-04 Selesai** mengisi jam selesai, mencentang checkbox, tanpa memindahkan
  kursor atau menambah baris. Refleksi ditulis sendiri dengan Enter lalu Tab. Sub-poin kosong di
  akhir entri terakhir dihapus oleh Mulai atau Baru selesai. Mencentang langsung
  dengan mouse atau command Obsidian juga mengisi jam selesai. Perubahan dari sync, undo, dan
  tempel tidak.
- **JF-05 Baru selesai** menulis `- mulai–sekarang` dan satu spasi. Jam mulai diambil dari akhir entri terakhir,
  atau jam mulainya bila entri itu hanya punya satu jam. Bila belum ada entri, plugin meminta jam
  mulai. Menekannya lagi setelah jam selesai diubah akan melanjutkan dari jam tersebut, sehingga
  beberapa kegiatan dapat dicatat tanpa fitur pembagi waktu. Bila tidak ada selisih waktu,
  aksi menolak dengan penjelasan.
- **JF-06 Jam otomatis.** Huruf pertama pada bullet atau checkbox kosong tingkat atas mendapat
  jam sekarang di depannya. Ini hanya berlaku dalam mode Journaling pada catatan hari ini. Sub-poin,
  bullet berisi teks, hasil tempel, dan input IME yang belum selesai tidak diubah. Satu undo
  menghapus jam tanpa menghapus huruf. Pengguna dapat mematikannya. Enter dan Tab tetap bawaan
  Obsidian.
- **JF-07 Durasi berjalan** hanya tampil di dock dan diperbarui paling sering setiap menit.
  Catatan ditulis hanya oleh aksi pengguna.
- **JF-08 Catatan yang tepat.** Tombol di dock catatan lain membuka catatan hari ini lebih dulu
  dengan aturan Open Today, lalu menjalankan aksinya di sana. Bila catatan belum ada atau sumber
  bertentangan, tidak ada yang ditulis.
- **JF-09 Default preset** Journaling menjadi Outliner dan Typewriter aktif, Current Line mati.
  Preset yang sudah tersimpan tidak berubah.

Setiap aksi adalah satu langkah undo dan memakai guard yang sama dengan New Entry dan Duration.

## Kasus tepi

| Keadaan | Hasil |
| --- | --- |
| Lupa menekan Selesai | Plugin tidak menebak. Tombol tetap menampilkan Selesai dan jam dapat diedit. |
| Kegiatan melewati tengah malam | Tombol menunjuk entri kemarin. Pengguna mengisi jam selesai lewat Set duration. |
| Ada jeda seperti makan siang | Baru selesai menyeleksi jam mulai, sehingga jam yang benar dapat langsung diketik. |
| Beberapa checkbox berjam masih kosong | Hanya yang terakhir dianggap berjalan. |
| Jam entri terakhir melewati jam sekarang | Baru selesai meminta jam mulai. |

## Pendekatan yang dipertimbangkan

| Pilihan | Pertimbangan |
| --- | --- |
| Satu tombol terpandu, dengan command terpisah | Dipilih. Tidak perlu memutuskan langkah, dan pengguna lanjutan tetap bebas. |
| Tiga tombol setara | Lebih bebas, tetapi pengguna harus memilih tanpa alur yang jelas. |
| Menu `+` ala Notion | Ditolak untuk jurnal. Lebih lambat, dan isinya sudah ada di dock serta menu `/`. |
| Selesai membuat sub-poin refleksi | Dicabut setelah dicoba. Indent baru mengganggu orang yang masih menulis di baris itu. |
| Sub-baris `focus-session:` seperti Focus Notes | Belum dipakai. Cocok untuk beberapa sesi per tugas, tetapi satu rentang di awal baris lebih mudah dibaca. |
| Durasi ditulis ke teks setiap menit | Ditolak. Mengotori undo dan sinkronisasi. |

## Batas

- Tidak ada pengingat, target harian, skor, database, atau layanan luar.
- Agenda di sidebar menjadi spesifikasi berikutnya setelah alur ini dipakai sekitar seminggu.
- Laporan total waktu dan pemindahan blok dengan mouse tidak termasuk.

## Penerimaan

| ID | Uji dan hasil wajib |
| --- | --- |
| JF-A1 | Satu siklus Mulai, Selesai, refleksi, lalu Mulai menghasilkan Markdown seperti contoh. Setiap langkah dapat di-undo sekali. |
| JF-A2 | Dua kegiatan menyusul dicatat dengan Baru selesai dan satu perubahan jam, tanpa celah atau tumpang tindih. |
| JF-A3 | Restart Obsidian saat kegiatan berjalan. Durasi tetap benar dan isi catatan tidak berubah. |
| JF-A4 | Jam otomatis tidak muncul di sub-poin, catatan kemarin, mode lain, hasil tempel, atau saat undo. |
| JF-A5 | Android dan iOS dengan keyboard prediktif: jam muncul sekali dan huruf tidak hilang atau ganda. |

JF-A5 harus lulus di perangkat nyata sebelum JF-06 aktif secara default di mobile.
