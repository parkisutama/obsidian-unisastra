# Journaling Mode

SPECIFY 04 disetujui maintainer pada 31 Desember 2026 sebagai dasar [PLAN](plan.md). Keputusan lanjutan tercatat dalam PLAN.
Bergantung pada [mode per editor](../editor-scoped-writing-modes/spec.md)
dan [dock](../dual-toolbar/spec.md).

## Tujuan dan pengalaman menulis

Saat berpindah kegiatan, penulis dapat mencatat waktu dan beberapa baris refleksi
tanpa meninggalkan daily note. [Interstitial](https://interstitial.app/) menginspirasi
alur kronologis dan [Ness Labs](https://nesslabs.com/interstitial-journaling) memberi
contoh mencampur aktivitas, tugas dan refleksi pada saat transisi.
Tidak ada kebutuhan timer berjalan, layanan eksternal atau database baru.

Contoh usulan untuk `Daily/2026-12-31.md` sesudah dua transisi dan satu kegiatan berdurasi.

```markdown
- 08:15 Menyiapkan draf
  - Periksa sumber kutipan
- [ ] 08:50 Kirim draf untuk ditinjau
- 09:00–09:45 Diskusi pengembangan
  - Tinjau progres dan risiko
```

## Kontrak perilaku

- **JM-01** Journaling tersedia sebagai preset yang bisa dikonfigurasi bersama empat
  preset lama dan pilihan Manual. Pengguna bisa masuk dan keluar lewat dock atau
  command. Pilihan manual tidak memerlukan plugin kalender. Pergantian mode tidak
  menyisipkan teks. Opsi deteksi otomatis terpisah dari cara memasukkan waktu.
- **JM-02** Dalam konfigurasi Hybrid, Enter dan Tab mempertahankan perilaku editor
  termasuk daftar bertingkat. Hanya New Entry melalui dock, command atau hotkey
  pilihan pengguna yang menambahkan satu bullet dengan jam lokal saat aksi dijalankan.
  Usulan format `- HH:mm` diikuti satu spasi dan memakai jam 24 jam. Kursor siap menulis setelah spasi.
  Usulan posisi di bawah seluruh subtree aktif, atau pada baris kosong aktif.
  Aksi tidak menimpa seleksi, menyisipkan ke code fence atau keluar dari fokus outline.
- **JM-03** Waktu dan rentang dapat diedit sebagai teks. Aksi Duration mengubah
  bagian waktu entri yang dituju tanpa mengubah checkbox, isi atau turunan.
  Usulan satu entri adalah satu bullet berwaktu beserta semua turunannya hingga
  saudara berikutnya atau berakhirnya daftar. Jam dalam paragraf atau blok kode
  bukan batas entri. [Ekstraksi](../journal-entry-extraction/spec.md) memiliki
  kontrak tersendiri. Tampilan timeline opsional tidak mengubah sumber Markdown.
- **JM-04** Pengenalan daily note mencocokkan path lengkap dengan satu tanggal
  kalender valid menurut sumber yang dipilih. Dukung tanggal selain hari ini,
  subfolder dan pola kustom. Pola mandiri yang diusulkan adalah
  `Daily/YYYY-MM-DD.md`. File event dengan akhiran waktu di folder yang sama
  tidak memicu Journaling. Deteksi hanya membaca identitas file.
- **JM-05** Jika deteksi aktif, hanya leaf yang membuka daily note yang beralih.
  Pilihan manual bertahan saat fokus kembali. Usulan saat berpindah langsung
  antardaily adalah mempertahankan mode awal sebelum otomatisasi, kemudian
  memulihkannya saat keluar kecuali ada preferensi eksplisit untuk file tujuan.
  Prioritas mengikuti WM-04. Jika deteksi dimatikan, pilihan manual tetap tersedia.
- **JM-06** Open Today membuka file yang cocok tanpa menduplikasi catatan.
  Jika belum ada file, usulan meminta tindakan eksplisit untuk membuatnya melalui
  satu sumber yang mendukung pembuatan. Jangan menulis jika sumber ambigu, folder
  tidak valid atau tujuan sudah terisi. Tanggal nama event mengikuti daily sumber.

## Sumber dan batas kompatibilitas

| Sumber | Bukti dan persyaratan |
| --- | --- |
| Core Daily Notes | Ikuti folder dan format Core. [daily-notes-interface](https://github.com/liamcain/obsidian-daily-notes-interface) adalah kandidat komunitas yang belum dipilih. |
| Notebook Navigator | Wajib diuji dengan sumber Core dan pola day milik Navigator sesuai [FAQ](https://github.com/johansan/notebook-navigator/blob/main/FAQ.md). [API publik](https://github.com/johansan/notebook-navigator/blob/main/docs/api-reference.md) yang diperiksa belum mendokumentasikan resolver daily. Verifikasi versi target dan bukti API diperlukan sebelum menyatakan integrasi otomatis lulus. |
| Unimian | Uji opsional terhadap pola day periodic notes di workspace. Keberadaan fungsi internal tidak menjamin kontrak publik. |
| Custom | Folder dan pola eksplisit tetap dapat digunakan tanpa ketiga plugin. Tampilkan contoh path hasil konfigurasi. |

Usulan untuk Auto adalah menerima satu hasil yang tidak ambigu. Jika Core dan Navigator
merujuk path sama, perlakukan sebagai satu tujuan. Jika bertentangan, tampilkan pilihan
sumber dan hindari pergantian atau pembuatan otomatis. Jika API tidak tersedia, jelaskan
keterbatasan dan tawarkan Custom. Kecocokan manual belum memenuhi syarat integrasi API.
Jangan membaca konfigurasi privat tanpa keputusan maintainer.
Keputusan 1 Januari 2027 mengizinkan akses internal read-only untuk Core dan Navigator.
Batasnya ada di [ADR-011](../../reference/decisions/ADR-011-journaling.md).

## Skenario penerimaan

| ID | Uji dan hasil wajib |
| --- | --- |
| JM-A1 · 01–03 | Pada jam uji 08:15 tekan New Entry sekali, ketik isi, Enter dan Tab. Hanya ada satu timestamp. Undo tidak merusak baris sebelumnya. Edit durasi, lalu nonaktifkan plugin dan baca Markdown biasa. |
| JM-A2 · 04 | Uji setiap sumber dengan tanggal kemarin, hari ini, pola subfolder kustom dan tahun kabisat. Tolak 2026-02-29, nama berawalan tanggal, file di folder salah, catatan pekanan dan 2026-12-31T0900.md. |
| JM-A3 · 04–06 | Simulasikan sumber sejalan, bertentangan, hilang dan dinonaktifkan saat editor terbuka. Tidak ada penciptaan file saat deteksi, fallback diam-diam atau daily ganda setelah dua aksi Open Today. |
| JM-A4 · 01, 05 | Di split dan popout buka daily dan manuskrip. Pilih Editing secara manual pada daily, pindah fokus lalu kembali. Manuskrip dan override tidak berubah. Ulangi tanpa override untuk menguji pemulihan. |
| JM-A5 · 01–03 | Di Android dan iOS jalankan command dari toolbar native. Pastikan input IME, checkbox, indentasi dan selection tetap utuh. Reading Mode dan Hemingway tidak dapat dilewati lewat command. |

Uji otomatis memakai jam terkendali, contoh path dan pergantian leaf. Penerimaan plugin
eksternal memerlukan versi dan konfigurasi nyata yang dicatat terpisah.
Pertahankan arah [ADR-008](../../reference/decisions/ADR-008-native-smart-lists-and-outline-ops.md)
tanpa mengasumsikan perubahan Smart Lists sudah dikirim.

## Keputusan untuk validasi

Konfirmasi fallback jika API Navigator tidak tersedia, aturan konflik sumber, posisi New Entry,
rentang melintasi tengah malam dan pembuatan file yang belum ada. Mode Session, timestamp
otomatis setiap Enter, sinkronisasi dua salinan dan parsing bahasa alami ditunda.
