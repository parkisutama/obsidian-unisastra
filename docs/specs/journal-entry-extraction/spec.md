# Spesifikasi ekstraksi entri jurnal — V1

SPECIFY 05 disetujui maintainer pada 31 Desember 2026 sebagai dasar [PLAN](plan.md). Keputusan lanjutan tercatat dalam PLAN.

## Tujuan

Penulis yang mencatat kegiatan di daily note dapat memindahkan satu entri
berwaktu beserta isi turunannya ke catatan event tersendiri. Daily note tetap
menjadi indeks kronologis. Penulis dapat mengikuti tautan di samping waktu dan
melanjutkan penyuntingan di file event. Isi entri tersimpan sekali setelah
pemindahan berhasil.

Unisastra sudah dapat menentukan rentang subtree list di editor dan menyediakan
tautan blok serta persistensi fold. Ketiganya memberi konteks untuk menentukan
batas entri dan melindungi rujukan yang sudah ada. Source dan tests yang diperiksa
belum menunjukkan alur ekstraksi jurnal lintas file. Lihat
[kontrak saat ini](../../current-state.md),
[batas validasi](../../development-status.md),
[layanan list](../../../src/cm6/list-service.ts), dan
[test rentang list](../../../tests/list-service.test.ts).

## Kebutuhan

| ID | Kontrak |
| --- | --- |
| JE-01 | Pengguna menjalankan aksi eksplisit untuk tepat satu bullet berwaktu pada editor Markdown utama daily note yang dapat diedit. Aksi mengenali satu waktu atau rentang waktu pada bullet dan menentukan batas subtree dari isi editor terkini, termasuk anak yang terlipat dan baris lanjutan yang masih menjadi bagian entri. Jika target atau batasnya ambigu, beri tahu pengguna dan hentikan tanpa menulis. |
| JE-02 | Buat satu file Markdown event di folder yang sama dengan daily note. Nama memakai tanggal yang dikenali dari daily note dan menit mulai entri, tanpa bergantung pada tanggal atau zona waktu perangkat saat aksi dijalankan. Bentuk yang diusulkan adalah `YYYY-MM-DDTHHmm.md`, dengan menit awal rentang sebagai `HHmm`. |
| JE-03 | Di posisi semula, pertahankan marker dan indentasi bullet serta teks waktu asli, termasuk kedua ujung rentang. Ganti isi yang dipindah dengan tautan Markdown relatif ke file event. File event membawa isi entri dan seluruh turunannya dalam Markdown yang tetap berfungsi, termasuk hierarki, status checklist, baris lanjutan, dan spasi yang memengaruhi makna. Pertahankan isi di luar subtree dan urutan entri lain. |
| JE-04 | Pertahankan tujuan tautan dan embed dalam isi yang dipindah maupun rujukan masuk yang menunjuk entri atau turunannya, termasuk rujukan dari daily note sendiri. Link relatif antarfile tetap mengarah ke file semula. Fragment lokal, block ID, dan definisi tautan yang bergantung pada daily note memerlukan hasil resolusi yang sama. Jika identitas atau target rujukan belum dapat dipertahankan dengan pasti, batalkan sebelum menulis dan jelaskan alasannya. |
| JE-05 | File atau folder yang sudah menempati path tujuan adalah konflik, termasuk tab lain yang membuka file tersebut atau tujuan yang muncul selama operasi. Beri tahu pengguna tentang path yang berkonflik dan akhiri operasi tanpa menimpa, menggabungkan, atau mengganti nama diam-diam. Aksi ulang pada entri yang sudah menjadi indeks tidak membuat file kedua atau memindahkan indeks itu sendiri. |
| JE-06 | Aksi memakai editor, file, dan snapshot sumber yang memicunya. Sebelum mengganti bullet, pastikan target sumber masih sama dan file event yang berisi entri lengkap sudah berhasil dibuat. Perubahan target, konflik tulis, perpindahan pane/file, atau kegagalan tulis menghasilkan pembatalan atau status pemulihan yang jelas. Perubahan pengguna yang terjadi selama operasi tetap aman. |
| JE-07 | Jika penulisan berhenti di tengah, pertahankan salinan isi yang dapat dipulihkan dan laporkan status daily note serta path file event yang tersisa. Pembersihan otomatis hanya boleh menyentuh file yang dibuat oleh operasi tersebut dan masih terbukti sama. Jika kondisi itu tak dapat dipastikan, pertahankan file untuk pemulihan. Gunakan aksi pemulihan yang konsisten dengan riwayat editor dan jelaskan batas Undo lintas file. |
| JE-08 | Jalur aksi dan umpan balik dapat digunakan di desktop, mobile, dan popout. Caret atau selection setelah berhasil tetap valid, dan folding, focus outliner, serta riwayat yang tidak terkait tetap mengikuti kontrak editor. Aksi pada konteks embed, editor read-only, atau rentang edit yang tidak mengizinkan seluruh perubahan dibatalkan dengan aman. |

Contoh hasil untuk daily note `2026-12-31.md`. Teks indeks mempertahankan
rentang yang diketik pengguna.

```markdown
- 09:30–10:15 [Buka event](./2026-12-31T0930.md)
```

Label contoh bersifat ilustratif. Bentuk markup di file event masih perlu
diputuskan, termasuk apakah waktu ikut dicatat di file tersebut.

## Kompatibilitas dan batas

- **Selalu** pertahankan plugin ID, command ID yang ada, key settings dan
  frontmatter, format block ID, serta makna whitespace Markdown. Gunakan
  konteks App Obsidian dan editor asal, termasuk saat panel utama dan popout
  menampilkan file yang sama.
- **Minta keputusan maintainer** untuk kontrak baru format nama dan isi Markdown,
  format input waktu yang didukung, perilaku rujukan blok serta Undo lintas
  file, dan setiap perubahan dependency direction atau versi minimum Obsidian.
  Catat perubahan kontrak dalam ADR sesuai aturan repo sebelum implementasi.
- **Dilarang** menimpa file, menghapus satu-satunya salinan, mengubah catatan
  lain secara otomatis, atau mengandalkan API filesystem Node untuk runtime.
  Pengujian penulisan menggunakan vault uji yang diotorisasi.

Ekstraksi batch, migrasi entri historis, integrasi kalender, pembuatan daily
note, dan penulisan ulang backlink di seluruh vault berada di luar V1.

## Kriteria penerimaan

| ID | Skenario dan hasil yang harus dibuktikan |
| --- | --- |
| JE-A01 | Bullet berwaktu tunggal dan bullet dengan rentang menghasilkan masing-masing satu file di folder daily note yang relevan. Waktu, rentang, serta marker dan indentasi indeks tetap sama. Path memakai tanggal daily note sekalipun berbeda dari tanggal perangkat. Tautan dapat diikuti di Reading View dan Live Preview. JE-01–JE-03. |
| JE-A02 | Entri memiliki anak berlapis, checklist, baris lanjutan, baris kosong, dan blok kode milik entri. Pindahkan hanya subtree yang terpilih, termasuk anak terlipat, tanpa mengubah makna Markdown atau mengubah sibling dan heading berikutnya. Input ambigu, teks di blok kode, target read-only, dan seleksi yang melintasi entri tidak menulis. JE-01, JE-03, JE-08. |
| JE-A03 | Uji folder dengan spasi, tautan dan embed relatif ke file lain, fragment lokal ke heading atau blok pada daily note, tautan yang memakai definisi di luar subtree, serta backlink ke block ID induk dan anak. Resolver mencapai target yang sama atau aksi ditolak sebelum penulisan dengan alasan yang dapat ditindaklanjuti. JE-04. |
| JE-A04 | Target dengan menit sama sudah ada, termasuk jika dibuat setelah pemeriksaan awal, atau pengguna menjalankan aksi ulang pada indeks. Sumber dan target yang sudah ada tetap utuh, tanpa file event tambahan. JE-05. |
| JE-A05 | Simulasikan gagal membuat file, gagal mengganti bullet setelah file dibuat, perubahan isi di pane lain, serta pengguna mengganti file atau mengedit file event sambil operasi berjalan. Catatan pengguna tetap utuh, duplikasi yang tersisa dilaporkan, dan percobaan ulang tidak menimpa pekerjaan pengguna. JE-06, JE-07. |
| JE-A06 | Jalankan Undo dan Redo setelah ekstraksi berhasil dan setelah kegagalan parsial. Riwayat mencerminkan kontrak yang disetujui. Undo tidak menghapus file event yang telah diedit atau membuat referensi putus. Bila Undo hanya memulihkan daily note, file event tetap tersedia dan cara menangani salinan dijelaskan kepada pengguna. JE-07. |
| JE-A07 | Jalankan aksi pada desktop, mobile, dan popout, termasuk dengan file yang sama terbuka di dua pane dan dengan fold aktif. Hanya editor sumber yang menjadi sasaran. Sesudah aksi caret/selection valid, fold yang tidak terkait dapat digunakan, dan pesan hasil dapat dibaca pada jendela yang memicu aksi. JE-06, JE-08. |

Vitest di `tests/` membuktikan parsing, batas rentang, serialisasi Markdown,
dan perubahan state saat kegagalan atau interleaving. Acceptance Obsidian
native di vault uji membuktikan resolusi tautan dan embed, riwayat,
selection, folding, serta perilaku antarjendela dan mobile. Gunakan
`pnpm run check` dan `pnpm run verify` pada fase implementasi. Pembagian
tanggung jawab mengikuti
[baseline arsitektur](../../reference/code-architecture-baseline.md).
Gate inisiatif mengikuti [spesifikasi bersama](../writing-initiative.md).

## Keputusan terbuka untuk validasi

1. Bagaimana daily note dikenali, termasuk folder, format tanggal kustom,
   serta situasi ketika plugin Daily Notes nonaktif? Bentuk nama event yang
   diusulkan memakai tanggal ISO hasil pengenalan.
2. Format waktu, pemisah rentang, dan level bullet mana yang memenuhi syarat?
   Putuskan juga cara menangani rentang yang berakhir setelah tengah malam,
   bullet induk bertipe task, serta isi yang bergantung pada konteks induk.
3. Apa isi dan judul tampilan event serta label tautan indeks? Putuskan apakah
   timestamp juga dicatat di event dan bagaimana hierarchy tetap berfungsi
   di luar daily note. Bentuk fallback untuk rujukan ke block ID perlu
   disetujui bila tujuan asli dan makna rujukan masuk tidak dapat dipertahankan.
4. Di mana aksi disediakan dan bagaimana pengguna memulihkan ekstraksi?
   Kandidat yang perlu divalidasi adalah aksi dari editor dengan Undo native
   untuk daily note dan file event yang tetap tersedia. Jika perlu membalik
   pemindahan lintas file, tentukan syarat yang membuktikan file event masih
   aman untuk dihapus dan cara menampilkan konflik.
