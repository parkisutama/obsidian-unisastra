# Spesifikasi delta toolbar ganda

SPECIFY 03 disetujui maintainer pada 31 Desember 2026 sebagai dasar [PLAN](plan.md). Keputusan lanjutan tercatat dalam PLAN.

Delta ini memperluas [spesifikasi Floaty Toolbar](../floaty-toolbar/spec.md).
Batas inisiatif, dependensi antarfitur, dan gate persetujuan mengikuti
[peta inisiatif penulisan](../writing-initiative.md). Perilaku yang diterapkan
dan bukti QA dicatat di [current state](../../current-state.md).
Keputusan kompatibilitas sebelumnya ada di
[ADR-002](../../reference/decisions/ADR-002-floaty-toolbar-and-callout-management.md).

## Tujuan

Penulis dapat berpindah mode dan menjalankan tindakan yang sesuai dengan
pekerjaan di editor aktif, sambil tetap memperoleh alat formatting tepat
di dekat teks yang diseleksi. Saat menulis dengan Hemingway aktif, penulis
tetap dapat membuka pemilih mode dan keluar ke mode lain melalui dock.

## Perilaku saat ini

Toolbar desktop memilih satu permukaan melalui `toolbar.mode`, yaitu
`floating` yang mengikuti seleksi atau `dock` dengan dukungan auto-hide.
`toolbar.dockAlwaysVisible` memaksa mode dock. Delapan item mengikuti
`toolbar.buttonOrder`; normalizer mengisi kembali item lama yang hilang.
Tombol dan command formatting memakai target dan executor bersama. Command
formatting saat ini tersembunyi di mobile. Writing mode saat ini diterapkan
sebagai preset bersama. Delta ini memakai kontrak mode per editor dari
inisiatif penulisan, termasuk Journaling.

## Perilaku yang diminta

### TB-01 Dock dan toolbar seleksi

- Pengguna dapat mengaktifkan dock saja, toolbar seleksi saja, keduanya,
  atau mematikan keduanya. Mengubah salah satunya mempertahankan konfigurasi
  yang lain.
- Dock terikat pada area editor dan dapat ditampilkan dengan gaya menyatu
  dengan editor (unibody) atau panel mengambang yang tetap tertambat.
  Gaya tampilan terpisah dari pilihan persistent atau auto-hide.
- Pada auto-hide, kumpulan aksi kontekstual dapat menghilang. Pemilih mode
  tetap dapat dicapai dengan pointer dan keyboard saat aksi tersembunyi,
  sedang mengetik, seleksi kosong, atau Hemingway berlaku. Pada persistent,
  aksi tetap terlihat selama editor memenuhi kondisi aktivasi.
- Toolbar seleksi mengikuti seleksi yang memenuhi syarat. Isinya khusus
  aksi editing. Membuka toolbar seleksi dengan dock aktif mempertahankan
  akses ke pemilih mode dan ruang untuk berinteraksi dengan kedua permukaan.

### TB-02 Mode dan aksi kontekstual

- Pemilih mode tersedia pada setiap dock aktif yang memenuhi kondisi
  aktivasi. Pemilih menampilkan mode efektif editor setempat dan mengubah
  mode editor tujuan melalui kontrak writing modes. Fokus atau seleksi
  di editor lain, termasuk popout, tidak mengubah target secara diam-diam.
- Dock memuat daftar aksi sesuai mode efektif, termasuk Journaling.
  Pengguna dapat menambah, menghapus, dan mengurutkan aksi dari katalog
  yang didukung secara independen per mode. Daftar kosong sah dan tetap
  menampilkan pemilih mode. Pilihan daftar dan urutannya bertahan setelah
  plugin dimuat ulang.
- Aksi mengikuti prasyaratnya masing-masing. Pemilih mode tetap tersedia
  selama Hemingway melarang perubahan Markdown. Pergantian mode itu sendiri
  tidak mengeksekusi tindakan editing atau mengubah isi catatan.

### TB-03 Akses mobile

- Pengguna mobile dapat memilih command plugin yang didukung melalui
  konfigurasi toolbar native Obsidian. Daftar command yang layak dan
  prasyaratnya harus dapat diketahui lewat dokumentasi pengguna serta
  dibuktikan pada perangkat Obsidian mobile yang didukung.
- Pengguna menambahkan serta mengurutkan command melalui pengaturan Obsidian.
  Feature ini tidak menjanjikan pemasangan otomatis, pengubahan konfigurasi
  native, atau dock/toolbar seleksi desktop kedua di mobile.

### TB-04 Tombol fokus di dock

Diminta maintainer pada 1 Januari 2027.

- Dock memuat tombol fokus di sebelah pemilih mode. Klik menjalankan Writing Focus yang
  sudah ada pada pane dock itu, klik lagi mengembalikan tampilan semula. Layar penuh
  mengikuti pengaturan Writing Focus. Tidak ada mekanisme layar penuh kedua.
- Tombol tetap dapat dicapai dengan pointer dan keyboard saat aksi tersembunyi, saat
  mengetik dan saat Hemingway aktif, supaya selalu ada jalan keluar dari layar penuh.
- Status tombol mengikuti keadaan nyata, termasuk saat fokus dimulai atau diakhiri lewat
  command, ribbon, tombol sistem, penutupan jendela atau unload. Hanya klik eksplisit yang
  mengubah chrome, sesuai WM-06. Mode menulis dan isi catatan tidak berubah.

### TB-05 Dock meredup saat mengetik

- Saat pengguna mulai mengetik, dock di editor itu meredup tanpa menggeser tata letak.
  Dock di editor lain tidak berubah.
- Dock kembali jelas saat pointer bergerak di pane itu, saat kontrol dock mendapat fokus
  keyboard, atau saat menunya terbuka. Dock tidak meredup selama sedang dipakai.
- Peredupan berlaku pada kedua gaya dan pada persistent maupun auto-hide. Kontrol yang
  meredup tetap dapat diklik. Transisi mengikuti preferensi pengurangan gerak sistem.
- Pengaturan `toolbar.dockDimWhileTyping` mematikannya. Nilai awalnya aktif.

## Kompatibilitas

- Pertahankan ID plugin `unisastra`, command `set-writing-mode-idea`,
  `set-writing-mode-writing`, `set-writing-mode-editing`,
  `set-writing-mode-normal`, dan `set-writing-mode-none`, serta
  `manage-callouts` dan seluruh command `floaty-*` yang sudah terdaftar.
  ID itu tetap dapat dirujuk melalui namespace `unisastra:`. Daftar mode
  dari modul writing modes menjadi sumber untuk mode baru.
- Pertahankan keys `toolbar.enabled`, `toolbar.mode`,
  `toolbar.dockAlwaysVisible`, `toolbar.buttonOrder`, `toolbar.smartUrl`,
  dan `toolbar.timers.*`, beserta katalog callout dan data vault. Saat
  membaca konfigurasi lama tanpa preferensi baru, toolbar yang mati tetap
  mati. Floating lama menjadi toolbar seleksi saja. Dock lama menjadi
  dock saja, dengan persistent saat `dockAlwaysVisible` aktif dan
  auto-hide dalam kondisi lain. Presentasi dock lama menjadi acuan visual
  untuk migrasi. Pertahankan urutan lama, pengaturan smart URL dan timer.
  Preferensi baru yang tersimpan, termasuk daftar aksi kosong, bertahan pada
  pemuatan berikutnya. Penyimpanan ulang tidak boleh menggandakan item atau
  mengaktifkan permukaan tambahan.
- Pertahankan CSS publik yang relevan, termasuk `unisastra-floaty-toolbar`,
  `unisastra-floaty-toolbar-dock`,
  `unisastra-floaty-toolbar-dock-peek`, dan
  `unisastra-floaty-toolbar-status-bar-hud`.
- Aksi editing mempertahankan guard executor yang berlaku pada target,
  termasuk aktivasi plugin/platform, opt-out `unisastra: false`,
  Reading Mode, read-only, target berganti atau terlepas, rentang di luar
  fokus outliner, multiseleksi, dan Hemingway. Aksi asinkron memvalidasi
  ulang target serta seleksi sebelum menulis. Jalur mobile yang disetujui
  mengubah eligibility platform hanya untuk command yang dipilih dan tetap
  menghormati pengaturan platform plugin. Pertahankan undo terpisah per
  tindakan dan hasil Markdown yang kompatibel.
- Pelepasan editor, penutupan popout, perubahan pengaturan, serta unload
  membersihkan permukaan dan pekerjaan tertunda pada document/window
  pemilik. Semantik timer elapsed dan atribusi MIT tetap mengikuti
  spesifikasi asal.

## Kriteria penerimaan

| ID | Skenario dan hasil yang diperiksa | Bukti |
| --- | --- | --- |
| TB-AC-01 | Empat kombinasi aktivasi bekerja. Pada keduanya aktif, seleksi memunculkan toolbar editing tanpa menutup akses dock. Gaya unibody dan mengambang masing-masing mendukung persistent serta auto-hide. | Model dan Obsidian desktop |
| TB-AC-02 | Pemilih mode dapat dicapai dengan pointer dan keyboard pada dock persistent maupun auto-hide, dengan seleksi kosong, saat mengetik, dan dengan Hemingway aktif. Mengganti mode tidak mengubah catatan. | Obsidian desktop dan popout |
| TB-AC-03 | Dua editor dengan mode berbeda, termasuk satu Journaling, menampilkan kumpulan aksi sesuai editor masing-masing. Menambah, menghapus, serta mengurutkan aksi hanya mengubah daftar mode yang diedit. Daftar kosong tetap kosong setelah reload. | Model/settings dan Obsidian desktop/popout |
| TB-AC-04 | Konfigurasi lama disabled, floating, dock auto-hide, dan dock persistent mempertahankan perilaku aktivasi serta urutannya setelah load/save/reload. Aksi formatting lama tetap dapat dipanggil dengan ID yang sama. | Settings, command registry, dan Obsidian desktop |
| TB-AC-05 | Aksi melalui dock, toolbar seleksi, dan command yang didukung mematuhi guard serta undo. Bila editor/seleksi berpindah ketika clipboard sedang dibaca, aksi batal tanpa menulis ke catatan mana pun. | Target/executor dan Obsidian desktop/popout |
| TB-AC-06 | Command yang disetujui dapat dipilih, dipasang manual, dan digunakan melalui toolbar native pada perangkat mobile. Mode dan aksi mengarah ke editor aktif, guard berlaku, dan tidak muncul toolbar desktop tambahan. | Command registry dan Obsidian mobile |
| TB-AC-07 | Menutup popout, berpindah file saat menu terbuka, atau unload plugin melepaskan UI serta callback. Editor lain tetap responsif, dengan selection dan fokus yang sesuai. | Lifecycle dan Obsidian desktop/popout |
| TB-AC-08 | Tombol fokus masuk dan keluar layar penuh dari pane yang benar, juga saat aksi tersembunyi dan Hemingway aktif. Keluar lewat command atau tombol sistem memperbarui tombol. Sidebar kembali seperti semula. | Model dan Obsidian desktop/popout |
| TB-AC-09 | Mengetik meredupkan dock editor itu saja. Gerakan pointer, fokus keyboard atau menu mengembalikannya. Tata letak tidak bergeser dan pengaturan mati menghentikannya. | Model dan Obsidian desktop |

Cakupan regresi berangkat dari `toolbar-controller.test.ts`,
`toolbar-actions.test.ts`, `toolbar-reorder.test.ts`, `settings.test.ts`,
dan pengujian command/writing mode. Gate otomatis mengikuti peta inisiatif.
UI desktop, mobile, dan popout memerlukan acceptance native secara
terpisah dari hasil Vitest dan build.

## Batas cakupan dan keputusan terbuka

- Always — gunakan perilaku yang telah diterapkan dan test terkait sebagai
  baseline. Jaga workflow seleksi, fokus, folding, serta Markdown vault.
- Ask first — konfirmasi katalog aksi awal, default per mode, dan command
  mobile yang didukung. Konfirmasi pilihan posisi dock, affordance
  pemilih mode saat auto-hide, dan perlakuan Manual (`none`) dalam daftar
  kontekstual. Detail visual dan decay auto-hide mengikuti keputusan ini.
- Never — mengedit konfigurasi toolbar native atau isi catatan sebagai
  bagian migrasi settings. Registry command pihak ketiga arbitrer dan
  perubahan semantik timer elapsed berada di luar delta.
- PLAN menunggu validasi spec dan keputusan yang memengaruhi acceptance.
  Perubahan kontrak yang menggantikan bagian ADR-002 atau memperluas
  eligibility command harus dicatat sebelum implementasi.
