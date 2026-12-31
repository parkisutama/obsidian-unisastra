# Task breakdown toolbar ganda

TASKS disetujui 31 Desember 2026. Gunakan
[spec](spec.md), [plan](plan.md), [ADR-010](../../reference/decisions/ADR-010-dual-toolbar.md)
dan [gate bersama](../writing-initiative.md). Kolom model menunjukkan usulan
pelaksana. Lokasi source dan nama uji baru memandu implementasi.

## Urutan task

| ID | Prasyarat | Model | Kebutuhan | File atau area | Perilaku dan uji yang diharapkan | Dokumentasi atau bukti |
| --- | --- | --- | --- | --- | --- | --- |
| TB-T01 | WM-END | Sol | TB-01, TB-02 | `src/capabilities/settings.ts`, `toolbar/settings.ts`, `tests/settings.test.ts` | Migrasikan data mentah sebelum merge default. Uji “migrasi empat profil lama” untuk disabled, floating, dock auto-hide dan dock persistent. Uji “dua putaran load save reload” dengan flag parsial false, kedua flag mati, daftar kosong, duplikat, ID opsional dikenal, daftar rusak serta urutan lama. Proyeksikan flag ke `enabled` dan `mode` sesuai ADR, pertahankan smart URL dan timer. | TB-AC-03/04, tabel input dan output serta batas downgrade |
| TB-T02 | TB-T01 | Astra | TB-02, TB-03 | `src/lib.ts`, `src/cm6/toolbar-selection.ts`, `toolbar/controller.ts`, `toolbar/executor.ts`, `tests/toolbar-actions.test.ts` | Ikat callback ke leaf, view, file dan generasi WM. Fixture A→B→A dan clipboard tertunda membuktikan menu lama kehilangan target, serta perubahan target aktif, dokumen, rentang atau izin menghasilkan nol edit. Pembalikan arah pada rentang yang sama tetap sah. Matriks guard mencakup platform, opt-out, Reading Mode, read-only, detach, outliner, multiseleksi dan Hemingway. Dua edit sah menghasilkan dua langkah undo. | TB-AC-05, bukti target, undo dan kompatibilitas Markdown |
| TB-T03 | TB-T02 | Astra | TB-01, TB-02 | `toolbar/controller.ts`, `src/components/floaty-toolbar/toolbar.ts`, `src/styles/ui/_floaty-toolbar.scss`, `tests/toolbar-controller.test.ts` | Pasangkan dock dan toolbar seleksi per EditorView. Uji “empat kombinasi permukaan” dan “dua leaf satu document” dengan mode berbeda. Dock di bawah editor dan di atas status bar, gaya unibody atau panel tertambat. Pindah sisi toolbar seleksi saat bertabrakan dengan dock. Pertahankan kelas CSS publik. | TB-AC-01, matriks flag serta gaya × visibilitas |
| TB-T04 | TB-T03 | Sol | TB-01, TB-02 | `toolbar/controller.ts`, `src/components/floaty-toolbar/toolbar.ts`, `tests/toolbar-controller.test.ts` | Uji “pemilih tetap tersedia saat aksi tersembunyi” untuk typing, seleksi kosong dan Hemingway. Pointer masuk atau fokus menampilkan aksi. Typing atau keluar menyembunyikan aksi tanpa tunda saat kontrol kehilangan fokus dan menu tertutup. Persistent menahan aksi. Escape memulihkan fokus ke pemicu valid. Ganti mode melalui WM pada editor dock, tanpa edit Markdown. Tampilkan aksi per mode termasuk Manual dan provider Journaling tiruan, dengan ID opsional tersembunyi saat provider absen. | TB-AC-02/03, rekam verifikasi desktop dan popout |
| TB-T05 | TB-T04 | Sol | TB-01, TB-02 | `src/components/typewriter-settings.ts`, `src/components/toolbar-button-order.ts`, `src/components/floaty-toolbar/reorder.ts`, toggle toolbar, `tests/toolbar-reorder.test.ts` | Kontrol dock dan seleksi independen, pin mengubah aktivasi dock saja, gaya independen dari persistent. Tambah, hapus dan pindahkan aksi dengan keyboard. Uji “isolasi daftar Manual dan Writing” serta “perubahan mode membatalkan reorder” dengan fake timer. Daftar kosong bertahan setelah reload. | TB-AC-01/03/04, contoh pengaturan dan reload |
| TB-T06 | TB-T05 | Astra | TB-01, TB-02 | `toolbar/controller.ts`, `src/components/floaty-toolbar/toolbar.ts`, `tests/toolbar-controller.test.ts`, `tests/toolbar-elapsed.test.ts` | Uji “callback usang setelah detach” dengan dua document/window, reconfigurasi saat menu aktif, pergantian file, penutupan popout dan unload. Invalidasi callback dahulu, lalu bersihkan menu, gesture, listener dan DOM pemilik. Batalkan frame bersama saat editor terakhir terlepas. Hitung frame dan interval ketika kedua permukaan mati. Buktikan editor lain tetap aktif serta semantik timer/HUD bertahan. | TB-AC-07, laporan lifecycle, timer, kelas CSS dan atribusi MIT |
| TB-T07 | TB-T02 | Sol | TB-03 | `src/capabilities/commands/toolbar-actions.ts`, `src/capabilities/commands/set-writing-mode.ts`, `toolbar/controller.ts`, `tests/commands.test.ts` | Uji “allowlist mobile tepat 21 ID” memakai daftar di bawah, “checking tanpa edit” dan “eksekusi hanya pada target aktif yang memenuhi guard”. Formatting melalui executor dan mode melalui WM. Pastikan tidak ada UI desktop di mobile. ID lama serta `manage-callouts` tetap terdaftar. | TB-AC-04/06, bukti registry dan daftar uji native |
| TB-T08 | TB-T06, TB-T07 | Luna | TB-01, TB-02, TB-03 | Panduan pengguna workspace, `CHANGELOG.md`, `docs/current-state.md`, `docs/reference/code-architecture-baseline.md` | Tinjau dokumen terhadap implementasi. Jelaskan dock, toolbar seleksi, migrasi dan downgrade. Setelah dukungan mobile terbukti, dokumentasikan ID, prasyarat kursor/seleksi serta pemasangan dan pengurutan melalui pengaturan Obsidian. | Tautkan panduan, catatan kompatibilitas dan changelog |
| TB-T09 | TB-T06, JM-T11 | Sonnet | TB-04 | `src/capabilities/commands/writing-focus/`, `toolbar/controller.ts`, `toolbar/surface.ts`, `src/components/floaty-toolbar/toolbar.ts`, `tests/writing-focus.test.ts`, `tests/toolbar-controller.test.ts` | Tombol memanggil Writing Focus yang ada pada pane dock. Uji keadaan tombol untuk mulai dan akhir dari setiap jalur, pane tidak aktif, dock peek, Hemingway, popout dan unload. | TB-AC-08 |
| TB-T10 | TB-T09 | Sonnet | TB-05 | `toolbar/settings.ts`, `toolbar/controller.ts`, `src/components/floaty-toolbar/toolbar.ts`, `src/styles/ui/_floaty-toolbar.scss`, `tests/toolbar-controller.test.ts`, `tests/settings.test.ts` | Mengetik meredupkan dock editor itu saja. Uji pemulihan oleh pointer, fokus dan menu, dua editor, pengaturan mati, data lama, serta listener yang dilepas saat detach. | TB-AC-09 |
| TB-END | TB-T08, TB-T10 | Sol | TB-01, TB-02, TB-03 | `docs/development-status.md`, task ledger, diff implementasi | Jalankan `pnpm run verify`, tinjau dependency direction dan cocokkan TB-AC-01–07 dengan hasil otomatis serta bukti native. Catat skenario yang belum diuji dan blocker. | Hasil gate, matriks QA, tautan ke spec dan ADR |

## Daftar uji command mobile

Gunakan ID berikut dengan namespace `unisastra:` di Obsidian.

- Mode: `set-writing-mode-idea`, `set-writing-mode-writing`, `set-writing-mode-editing`,
  `set-writing-mode-normal`, `set-writing-mode-none`.
- Formatting: `floaty-bold`, `floaty-italic`, `floaty-strikethrough`, `floaty-inline-code`,
  `floaty-highlight`, `floaty-insert-link`.
- Heading: `floaty-heading-1`, `floaty-heading-2`, `floaty-heading-3`,
  `floaty-heading-4`, `floaty-heading-plain`.
- Callout: `floaty-callout-note`, `floaty-callout-tip`, `floaty-callout-warning`,
  `floaty-callout-important`, `floaty-callout-caution`.

Komposisi memakai penyedia Journaling tiruan pada TB-T04. Uji mode efektif,
isolasi dua editor dan tampilan aksi opsional dengan fixture provider aktif
dan absen. Integrasi provider nyata dilakukan pada 04/05 sesuai peta inisiatif.

## Checkpoint dan kondisi berhenti

- TB-T01–02. Jalankan uji settings/target terfokus dan `pnpm run check`.
  Lanjutkan setelah round-trip stabil dan fixture clipboard lintas editor
  membuktikan nol edit pada target usang.
- TB-T03–05. Jalankan uji controller/reorder, `pnpm run check`, dan QA desktop
  untuk kombinasi permukaan, mode picker, setting dan reload.
- TB-T06–08. Jalankan uji lifecycle/elapsed/commands dan `pnpm run check`.
  Catat QA desktop, popout dan mobile sebelum TB-END.

Hentikan slice ketika kontrak WM belum tersedia atau hasil uji menunjukkan
target keliru, kebocoran callback, migrasi mengubah preferensi/data, atau
perubahan ID publik. Catat reproduksi dan selesaikan konflik kontrak bersama
maintainer sebelum melanjutkan. Bila native mobile tidak menyediakan command
yang telah ditetapkan, catat perangkat, versi dan ID gagal. Dukungan ID tersebut
tetap pending sampai ada bukti atau keputusan maintainer.

## Acceptance native

- Desktop, TB-AC-01–05/07. Di vault uji, coba empat kombinasi surface,
  gaya × visibilitas, seleksi menghindari dock, klik dan Tab ketika aksi
  tersembunyi, serta keluar Hemingway tanpa mengubah Markdown. Ulangi empat
  profil lama dan hotkey, reload daftar aksi mode, dan periksa seleksi/folding
  serta satu undo per edit. Pindah leaf saat operasi clipboard tertunda.
- Popout, TB-AC-02/03/05/07. Pakai dua editor dengan mode berbeda, pindah target
  saat clipboard tertunda, lalu periksa kedua catatan. Ganti file saat menu
  aktif, tutup popout dan unload. Periksa fokus serta respons editor lain.
- Mobile, TB-AC-06. Catat versi Obsidian dan perangkat. Temukan tiap ID,
  pasang serta urutkan manual melalui toolbar native. Uji target sah dan
  terlarang, arah editor aktif dan absennya UI desktop.

## Bukti eksekusi

31 Desember 2026 · Linux, Node 24.24.0, pnpm 12.10.1, basis b5ee102.
Tes untuk TB-T02–T07 ditulis setelah implementasi, bukan sebelumnya. Sebagai pengganti
fase gagal, 14 guard dirusak satu per satu. Empat lolos pada putaran pertama, lalu tes
ditambah sampai seluruhnya tertangkap.

| ID | Status | Bukti |
| --- | --- | --- |
| TB-T01 | passed | `settings.test.ts`: empat profil lama, flag parsial, dua siklus muat dan simpan. `save-settings.test.ts`: proyeksi `enabled` dan `mode` sebelum setiap penulisan. |
| TB-T02 | passed | `toolbar-controller.test.ts`: menu terbuka dan clipboard tertunda menghasilkan nol edit setelah pergantian file, leaf, dokumen, rentang, izin atau platform. Dua edit menjadi dua langkah undo. |
| TB-T03 | passed | Empat kombinasi permukaan, dua leaf satu document, gaya × visibilitas, penempatan menghindari dock. Tata letak panel, unibody dan peek dirender di Chromium headless dengan HTML tiruan. |
| TB-T04 | passed | Pemilih tetap ada saat mengetik, tanpa seleksi dan saat Hemingway. Escape memulihkan fokus. Penyedia aksi opsional tiruan. Perbaikan review: aksi menu yang ditolak mengembalikan fokus ke pemicu. |
| TB-T05 | passed | Daftar per mode terisolasi, daftar kosong bertahan, perubahan mode membatalkan reorder. Halaman Settings belum punya uji DOM. Perbaikan review: klik pertama setelah drag tidak lagi tertelan pada pemilih mode dan pin. |
| TB-T06 | passed | Penutupan popout, detach, pergantian file, unload, editor yang pindah window, frame bersama dan interval. |
| TB-T07 | blocked: QA native | `commands.test.ts`: tepat 21 ID, checking tanpa edit, guard target dan platform. Perbaikan review: command mode juga mematuhi pengaturan platform. |
| TB-T08 | passed | Baseline, current state, status dan panduan workspace diperbarui. `CHANGELOG.md` dibuat Release Please dari judul PR, jadi tidak diedit. |
| TB-T09 | passed | Dikerjakan Claude Sonnet. `writing-focus.test.ts` dan `toolbar-controller.test.ts`: tombol mengikuti setiap jalur mulai dan akhir fokus, pane tidak aktif, dua dock satu jendela, popout, dock peek dan Hemingway. Semua dock di jendela yang fokus menampilkan tombol keluar. Native 1 Januari 2027, Obsidian 1.16.2 Linux di `univault`: masuk dan keluar lewat tombol, command dan kontrol jendela bekerja pada panel dan unibody, termasuk layar penuh; sidebar kembali seperti semula. Popout dan pane tidak aktif belum diuji native. |
| TB-T10 | passed | Dikerjakan Claude Sonnet. `toolbar-controller.test.ts` dan `settings.test.ts`: hanya editor yang diketik yang meredup, pemulihan oleh pointer, fokus dan menu, gerakan pointer semu diabaikan, pengaturan mati, data lama, dan listener kembali nol. Aksi jurnal tidak dihitung sebagai mengetik. Native pada versi yang sama dengan ketikan dan pointer simulasi: opacity 0,25 saat mengetik, tetap redup saat pointer diam, kembali 1 oleh gerakan pointer dan fokus keyboard. Dua pane, sel tabel, reduced motion dan tema lain belum diuji native. |
| TB-END | blocked: QA mobile dan popout | `pnpm run verify` keluar 0 setelah commit dan perbaikan review (461 tes, 20 conformance). Acceptance native desktop, popout dan mobile belum dijalankan. Maintainer menyatakan uji desktop di `univault` aman pada 31 Desember 2026, tanpa rincian per skenario, dan meminta 04 dilanjutkan. Popout dan mobile belum dilaporkan. |

### Keputusan saat implementasi

- Dock hanya memakai editor miliknya. Klik aksi di dock pane lain mengaktifkan pane itu dahulu.
- Toolbar seleksi disembunyikan saat Hemingway atau multiseleksi, karena semua aksinya akan ditolak.
- Command mobile tidak bergantung pada sakelar dock dan toolbar seleksi, yang hanya berlaku di desktop.
  Pengaturan platform plugin, opt-out catatan dan guard lain tetap berlaku.
- `dockAlwaysVisible` tidak lagi menyalakan dock, sesuai ADR-010. Penolakan melepas pin dihapus.
- Aksi toolbar sendiri tidak dihitung sebagai mengetik, sehingga dock tidak tertutup di bawah pointer.
- Tick timer hanya memperbarui HUD. Dock dirender ulang oleh event editor, layout dan metadata.

### Uji native awal

31 Desember 2026 · `univault`, Obsidian 1.16.2 desktop Linux, tema gelap, satu pane.
Dijalankan agen lewat CLI Obsidian tanpa mengubah catatan. Ini bukan acceptance maintainer.

- Plugin dimuat ulang tanpa error. Migrasi menambah key baru dan mempertahankan nilai lama.
- Unibody menyusutkan editor tanpa menutupi teks. Panel berada di atas status bar.
- Aksi tersembunyi setelah mengetik (disimulasikan), pemilih mode tetap terlihat, lima mode
  tampil, dan Escape mengembalikan fokus ke pemilih.
- Belum diuji: toolbar seleksi, edit dan undo, Hemingway, dua pane, popout, pane sempit,
  tema pihak ketiga, halaman Settings, dan mobile.

### Review independen

31 Desember 2026 · Claude Opus sebagai subagen, hanya membaca. Delapan temuan, tidak ada edit
yang masuk ke catatan salah. Tes regresi gagal lebih dulu untuk setiap temuan, lalu diperbaiki
pada WM-T02, WM-T03, WM-T07, TB-T04, TB-T05 dan TB-T07.

- Kelas jendela tetap aktif selama ada editor yang memakainya, dan editor opt-out dikecualikan
  sendiri. Mengikuti editor aktif saja akan melanggar WM-01 saat fokus berpindah.
- Diuji ulang di `univault` lewat CLI: toggle Hemingway pada mode Idea, opt-out dan pemulihannya
  (metadata disimulasikan), serta guard platform. Dua pane, drag dan fokus menu baru diuji otomatis.

### Prioritas QA native

- Dock dipasang di container leaf. Periksa unibody pada tema bawaan dan tema pihak ketiga.
- Periksa dock terhadap status bar, pane sempit, sidebar, drawer dan tab yang dipindah ke popout.
- Periksa apakah klik dock di pane tidak aktif memindahkan fokus dengan benar.
