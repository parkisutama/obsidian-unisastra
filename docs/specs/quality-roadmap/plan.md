# Rencana perbaikan quality roadmap

Status: disetujui untuk dilanjutkan oleh maintainer, 2 Januari 2027. Lihat [tasks.md](tasks.md).
Tanggal: 2 Januari 2027. Basis: `5896e25` (`codex/univeritas-standard`). Branch plan: `claude/quality-roadmap-plan`.

Plan ini menyimpan pendekatan dan acceptance. Status tiap task dicatat di `tasks.md`.
Ikuti [AGENTS.md](../../../AGENTS.md) dan pilih metode lewat [univeritas-route](../../../skills/univeritas-route/SKILL.md).

**Tujuan:** menutup Q3b dan Q6, lalu menyiapkan bukti untuk temuan lain yang menyangkut Unisastra.

**Pendekatan:** integrasikan baseline bersama lebih dahulu. Perbaiki kegagalan async dengan
regression test, rapikan lint, lalu selaraskan CodeMirror dalam PR terpisah. Bukti native dicatat terpisah dari gate otomatis.

**Stack:** TypeScript 6.0.3, CodeMirror 6, Obsidian API 1.14.4, Vitest 5.1.2, Node 24, pnpm 12.10.1.

**Spec:** [Univeritas quality roadmap](https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/quality-roadmap.md)
(salinan workspace: `../docs/quality-roadmap.md`) dan
[engineering standard](https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/obsidian-plugin-engineering-standard.md).
Di worktree lain, cari Univeritas dari checkout utama lewat `git worktree list`.

## Baseline terukur

Dijalankan 2 Januari 2027 di Linux, Node 24.24.0, pada `5896e25`. Hasil lokal, bukan hosted CI atau native.

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm run verify` | Lulus: 1.444 tes, 24 conformance |
| Coverage S/B/F/L | 63,06 / 66,85 / 58,37 / 62,61 (ambang 63 / 66 / 58 / 62) |
| `pnpm peers check`, `pnpm audit --audit-level high` | Bersih |
| REUSE 3.3, `apply-doc-sections --check`, `toolchain --check`, cross-link | Lulus |
| ESLint gate | 0 error, 6 warning |
| Biome | 1 warning, di `conformance/standard.test.mjs` (milik Univeritas) |
| Preset Obsidian penuh, di luar `obsidianmd/*` | 40 error, 7 warning |

Rincian 40 error: 16 assertion tidak perlu, 8 nilai unsafe, 7 pesan dari 3 directive usang,
6 floating promise, 3 unbound method. Ketujuh warning adalah API deprecated.

Keadaan GitHub pada tanggal yang sama: CI dan Release di `main` (`9ed4de1`) lulus, 0.0.3 terbit dengan empat aset,
ketiga check wajib aktif di `main`, dan belum ada ruleset tag. Branch baseline belum di-push, jadi belum punya hasil CI.

## Temuan dan prioritas

Urutan mengikuti prioritas roadmap, lalu risiko terhadap data dan editor.

| Prioritas | ID | Keadaan di repo ini | Tindak lanjut |
| --- | --- | --- | --- |
| P0 | Q1, LNT-02/03/04, REL-01/03/05 | Selesai lokal, belum di `main` | T01 |
| P0 | COV-01 | Ambang baru lulus lokal, belum di CI | T01, T07 |
| P0 | Q2 | Laporan baseline di atas tersedia. Pemetaan rule milik Univeritas | T06 memasok hasil |
| P1 | Q3b | 6 floating promise terkonfirmasi, 3 directive usang | T02–T06 |
| P1 | Q6 | Pin CodeMirror tertinggal dari peer API minimum | T08 |
| P1 | VER-01, VER-02, VER-05, VER-12, VER-17 | Belum ada bukti native | T09 |
| P1 | VER-03 | Lima skrip Electron belum dijalankan | T09 |
| P2 | VER-22, VER-24 | Aset 0.0.3 ada. Workflow rilis yang direvisi belum pernah berjalan | T10, maintainer |
| P2 | TMP-04 | Terkonfirmasi: belum ada ruleset tag | T10, maintainer |
| P2 | Q7, D1 | Menunggu keputusan distribusi | Tidak dikerjakan di sini |
| Luar | Q4, Q5, DEP-06, VER-06 | Milik Univeritas, ditunda atau terblokir upstream | Tidak dikerjakan di sini |

DEP-01–04, WRK-03, ERR-01/02/04, VER-07/19/26, DOC-05/08–11, LIC-01/02 dan TMP-01/05/08
sudah ditutup atau digantikan di register. Tidak ada pekerjaan baru untuk ID tersebut.

### Temuan tambahan saat verifikasi

| ID | Bukti | Dampak |
| --- | --- | --- |
| QR-N1 | `outline-view.ts:1095` menangani rejection, tetapi notice sukses tetap tampil. Roadmap hanya menyebut dua command. | Pengguna mengira referensi tersalin |
| QR-N2 | `copy-block-link.ts` dan `copy-block-embed.ts` menyisipkan block ID sebelum memeriksa file | Catatan dapat berubah walau tidak ada yang disalin |
| QR-N3 | `outline-view.ts` `onClose` membatalkan timer simpan collapse 200 ms | Collapse terakhir hilang jika panel segera ditutup |
| QR-N4 | `callout-manager.ts` `saveAndRerender` hanya menulis kegagalan ke console | UI tampak tersimpan padahal tidak |
| QR-N5 | `click-on-bullet.ts:32` memakai `instanceof HTMLElement`. Pola serupa ada di `gfm-anchor/live-preview.ts:139`, `gfm-anchor/navigation.ts:21,39` dan `outline-view.ts:503` | Bukan defect di Obsidian 1.16.3: host membuat `instanceof` bekerja lintas jendela, dan klik bullet di popout lulus native. Belum diuji di 1.14.4 |
| QR-N6 | `obsidian@1.14.4` mendeklarasikan peer state 6.7.6 dan view 6.43.13. Override menahan 6.5.0 dan 6.38.6, sehingga `peers check` tetap bersih | Q6 tidak memerlukan kenaikan API atau minimum app |
| QR-N7 | DEC-03 menyatakan plugin tidak membuat file. `open-today.ts:146` kini memanggil `vault.create` | Catatan usang. `daily-path.ts` sudah menolak `.` dan `..` |
| QR-N8 | Perintah `pnpm dlx electron scripts/fold-regression.cjs` di checklist langsung masuk cabang Electron yang membutuhkan `argv[2]` | Perintah diperkirakan gagal, lihat T09 |
| QR-N9 | PR Dependabot #46 (17 update, November 2026) masih terbuka dan berstatus konflik | Dapat bertentangan dengan pin bersama |
| QR-N10 | `tsconfig.json` tidak mengecualikan `coverage/`. Typecheck gagal dengan TS6053 saat berjalan bersamaan dengan tes coverage | Gate dapat gagal tanpa perubahan kode |
| QR-N11 | Plugin tidak mengimplementasikan `onExternalSettingsChange`, sedangkan setiap simpanan menulis seluruh settings dari memori | Settings yang disinkronkan dari perangkat lain dapat tertimpa. Belum diuji native |
| QR-N12 | `docs/handoff/current.md` berhenti di 16 November 2026. `docs/development-status.md` menyebut mode dan toolbar belum di-push, padahal sudah terbit di 0.0.3 | Sesi berikutnya dapat salah membaca keadaan |
| QR-N13 | `SettingsWriter` memakai `structuredClone`, yang membuang `anchor` dan `head` dari `SelectionRange`. Posisi kursor tersimpan sebagai `{from, to, flags}` sejak 0.0.1 | Setelah restart, kursor selalu kembali ke awal catatan. Diperbaiki di T05. Format `{anchor, head}` dipulihkan dan entri lama tetap terbaca |
| QR-N14 | Satu tes di `journal-entry.test.ts` mendekati batas 5 detik saat coverage berjalan di mesin sibuk. Di `5896e25` tercatat 4 detik | Gate dapat gagal tanpa perubahan kode. Tes itu kini memakai batas 20 detik |
| QR-N15 | `src/lib.ts` menyimpan settings tanpa syarat setelah memuat. `data.json` yang rusak ditimpa nilai bawaan | Settings pengguna hilang tanpa pemberitahuan. Terbukti native pada 1.16.3 |

### Arsitektur dan maintainability

Empat file melewati 700 baris: `outline-view.ts` (1.127), `toolbar/controller.ts` (791), `settings.ts` (778) dan `cm6/plugin.ts` (713).
Tidak ada refactor dalam plan ini. Tes di T04 dan T07 perlu tersedia dahulu sebagai pengaman.

## Batasan global

- Pertahankan plugin ID `unisastra`, command ID, settings key, block ID dan kelas CSS.
- `minAppVersion` dan `obsidian` tetap 1.14.4. TypeScript tetap 6.0.3 dan ESLint tetap 9.39.5.
- Pin bersama, `eslint.config.mjs`, `conformance/` dan workflow hanya diubah melalui Univeritas.
- Setiap temuan Q3 diselesaikan atau diberi alasan sempit yang ditinjau. Jangan menutupinya dengan type assertion.
- Semua defect dimulai dengan regression test yang gagal. Gunakan data sintetis.
- Ambang coverage hanya boleh naik. Satu PR memuat satu perubahan.
- Setiap task lulus `pnpm run check`. Setiap PR lulus `pnpm run verify`, peers check dan audit high.
- Satu commit per task dengan trailer `Task: QR-Txx`. Push, PR, merge dan rilis memerlukan izin eksplisit.

## Fokus review

1. Clipboard ditolak atau tidak tersedia: satu notice gagal, tanpa notice sukses (T02).
2. Mencoba lagi setelah gagal: block ID yang sama dipakai dan catatan tidak berubah lagi (T02).
3. Panel Outline ditutup saat render berjalan: tidak ada pembaruan UI atau timer tersisa (T04).
4. Penyimpanan kursor gagal saat berpindah file cepat: editor tetap berjalan dan simpanan berikutnya berhasil (T05).
5. Klik bullet di popout: aksinya sama dengan jendela utama (T06, lalu native T09).

## Pembagian PR

| PR | Task | Judul |
| --- | --- | --- |
| A | T01 (branch `codex/univeritas-standard`) | `chore: adopt Univeritas tooling, quality gates and shared skills` |
| B | T02–T05 | `fix: report failed saves and clipboard writes` |
| C | T06 | `refactor: clear the remaining Obsidian lint findings` |
| D | T07 | `test: cover editor lifecycle and raise coverage floors` |
| E | T08 | `chore: align CodeMirror with the Obsidian 1.14.4 peers` |
| F | T11, setelah spec disetujui | `fix: keep settings synced from another device` |

T02 mendahului T08 sesuai handoff roadmap.

## Ringkasan task

| ID | Tujuan | Bergantung pada | Bukti penyelesaian |
| --- | --- | --- | --- |
| T01 | Baseline bersama berada di `main` | Baseline Univeritas lebih dulu, izin push | URL run ketiga check wajib |
| T02 | Notice salin sesuai hasil | Persetujuan plan. Dapat dikerjakan lokal di atas `5896e25` | Tes gagal lalu lulus, `check` |
| T03 | Gagal simpan callout terlihat | T02, Keputusan 1 | Tes, peers check, audit |
| T04 | Panel Outline aman saat gagal atau ditutup | T03 | Tes lifecycle |
| T05 | Simpanan kursor tahan gagal | T04 | Tes urutan tulis |
| T06 | Sisa lint selesai | T05 | Laporan preset sebelum dan sesudah |
| T07 | Jalur editor berisiko teruji | T06 | Dua hasil coverage dan CI |
| T08 | Pin CodeMirror sesuai peer | T07 | Gate lokal, lalu native S3–S7 |
| T09 | Bukti native per revisi | T08, akses perangkat | SHA, host, platform, hasil per langkah |
| T10 | Univeritas menerima hasil | T09 | Tautan PR |
| T11 | Settings hasil sinkronisasi tidak tertimpa | T05, Keputusan 4 | Spec disetujui, tes, uji dua perangkat |

## Task

### QR-T01: Integrasikan baseline bersama

**File:** dokumen status dan handoff. Tidak ada perubahan kode.

- Pemilik perubahan lokal di `AGENTS.md`, `skills/README.md` dan `skills/univeritas-route/SKILL.md` memasukkannya ke branch baseline. Perubahan itu sinkronisasi Univeritas, bukan bagian plan ini.
- Baseline Univeritas digabung lebih dulu, karena `AGENTS.md` menaut ke dokumen di `main`.
- Periksa drift dari Univeritas: `node templates/tools/toolchain.mjs --check`. Harus tanpa selisih.
- Setelah diizinkan, push dan buka PR A. `Verify`, `Test (Windows)` dan `Commit messages` harus lulus.
- Cocokkan coverage CI dengan ambang 63/66/58/62. Jika lebih rendah, selidiki selisihnya sebelum mengubah ambang.
- Perbarui `docs/handoff/current.md` dan `docs/development-status.md` sesuai keadaan 0.0.3 (QR-N12).
- Setelah merge, maintainer menutup PR #46 atau membiarkan Dependabot membuat ulang.

**Selesai bila:** baseline ada di `main` dan tautan run CI tercatat untuk Q1 dan COV-01.

### QR-T02: Notice clipboard mengikuti hasil sebenarnya (Q3b, QR-N1, QR-N2)

**File:** buat `src/capabilities/commands/copy-reference.ts` dan `tests/copy-reference.test.ts`.
Ubah `copy-block-link.ts`, `copy-block-embed.ts` di folder yang sama dan `src/components/outline-view.ts`.

**Antarmuka:** `copyReference(win: Window, text: string): Promise<boolean>`, tidak pernah reject.
Command mengirim jendela editor. Panel Outline mengirim jendelanya sendiri, karena jendela itulah yang memegang fokus saat diklik.

- Tulis test untuk perilaku berikut, lalu pastikan gagal:
  - tulis masih tertunda: 0 notice
  - berhasil: tepat satu notice `Copied: <teks>`
  - ditolak atau clipboard tidak ada: tepat satu notice `Could not copy to the clipboard. Try again.`
  - editor di popout: clipboard milik jendela popout yang dipanggil
  - kedua command tanpa file: dokumen tidak berubah
  - gagal lalu dicoba lagi: block ID sama dan hanya ada satu perubahan dokumen
- Implementasikan. Kedua command memakai `view.file` dari callback, memeriksanya sebelum `insertBlockId`, lalu memanggil `copyReference`.
- Pakai fungsi yang sama di aksi salin Outline. Jalankan `pnpm exec vitest run tests/copy-reference.test.ts`, lalu `pnpm run check`.

### QR-T03: Kegagalan simpan callout terlihat dan dapat diulang (Q3b, QR-N4)

**File:** `src/components/callout-manager.ts`, buat `tests/callout-save.test.ts`.
Tambahkan `happy-dom` 21.0.4 ke `package.json` dan lockfile (lihat Keputusan 1).

**Antarmuka:** ekspor `saveAndRerender(tm: UnisastraCore, rerender: () => void): void`.

- Tulis test dengan `// @vitest-environment happy-dom`:
  - simpan style gagal: `entry.styling` kembali ke nilai lama, input tetap berisi draft, status `Unable to save style. Try again.`
  - simpan ulang berhasil: nilai draft tersimpan dan status `Style saved.`
  - `saveAndRerender` gagal: satu notice `Could not save callout settings. Try again.` dan `rerender` dipanggil sekali
- Tambahkan notice. Tandai `styleEditor.save()` dengan `void`, karena fungsi itu sudah menangani error sendiri.
- Jalankan test terkait, `pnpm run check`, `pnpm peers check` dan audit high.

### QR-T04: Outline aman saat gagal dibuka atau ditutup (Q3b, QR-N3)

**File:** `src/capabilities/features/outliner/outliner-sidebar.ts`, `src/components/outline-view.ts`,
buat `tests/outline-view-lifecycle.test.ts` (happy-dom).

- Tulis test:
  - `setViewState` reject: satu `console.error`, tanpa unhandled rejection
  - fitur dimatikan sebelum layout siap: panel tidak dibuka
  - `onClose` saat render tertunda: komponen dilepas, `contentEl` tidak berubah, tidak ada timer tersisa
  - pembuatan outline melempar error: error dicatat dan refresh berikutnya berhasil
  - collapse lalu tutup dalam 200 ms: state file itu tersimpan tepat sekali
- Arahkan ketiga pemanggilan `buildOutline()` ke satu metode privat yang menangkap error.
- Saat `onClose`, jalankan simpanan collapse yang tertunda. Batalkan timer hanya setelah itu.
- Jalankan test terkait dan `pnpm run check`.

### QR-T05: Simpanan posisi kursor tahan gagal (Q3b)

**File:** `src/capabilities/features/restore-cursor-position/restore-cursor-position.ts`,
`src/cm6/plugin.ts`, buat `tests/restore-cursor-position.test.ts`.

**Antarmuka:** `persistState(): void`, memanggil `saveState()` dan mencatat rejection.

- Tulis test dengan `PluginSettingsWriter` asli:
  - simpanan pertama tertunda, posisi berubah, simpanan kedua diminta: urutan tulis tetap dan hasil terakhir memuat posisi terbaru
  - simpanan pertama ditolak: tidak ada unhandled rejection dan simpanan kedua tetap ditulis
  - posisi 500 pada dokumen sepanjang 10: selection dibatasi ke 10
- Pakai `persistState` di `cm6/plugin.ts:684`, event `quit` dan `disable()`. Penyimpanan tetap tidak ditunggu agar editor tidak tertahan.
- Jalankan test terkait dan `pnpm run check`.

### QR-T06: Selesaikan sisa preset lint (Q3b, masukan Q2, QR-N5)

**File:** lokasi dalam laporan preset, `click-on-bullet.ts`,
dan `outline-view.ts`.

- Simpan laporan "sebelum" memakai skrip di bagian Lint evidence roadmap.
- Pakai `instanceOf` di `click-on-bullet.ts`, satu-satunya lokasi yang ditandai lint. Empat lokasi lain tidak diubah karena QR-N5 tidak terbukti.
- Hapus 3 directive usang. Pertahankan komentar keputusan maintainer tentang judul General.
- Hapus 16 assertion tidak perlu. Persempit 8 nilai unsafe dengan tipe atau validasi, bukan assertion baru.
- Periksa 3 unbound method. `EditorView.dispatch` sudah di-bind di constructor CodeMirror, jadi perubahannya hanya untuk kejelasan.
- Ganti 6 pemakaian `setDynamicTooltip`. Nilai slider harus tetap terlihat pada 1.14.4.
- Simpan laporan "sesudah". Target: 0 error. Sisa warning hanya migrasi settings deklaratif (Keputusan 2).

### QR-T07: Lifecycle editor dan coverage (COV-01)

**File:** buat `tests/editor-plugin-lifecycle.test.ts`, ubah `vitest.config.ts` dan `tsconfig.json`.

Prioritas roadmap: `outline-view.ts` (496 dari 497 baris belum teruji) dan `cm6/plugin.ts` (214 dari 328).

- Dengan dua editor aktif, tutup salah satu. Editor lain harus tetap menerima update dan listener editor pertama menjadi nol.
- Ubah dokumen lalu selection secara cepat. Dekorasi dan posisi harus mengikuti dokumen terbaru.
- Hancurkan editor saat frame tertunda. Tidak boleh ada dispatch sesudahnya.
- Tambahkan `coverage` ke `exclude` di `tsconfig.json` (QR-N10). File sumber yang diperiksa harus tetap sama menurut `tsc --listFilesOnly`.
- Jalankan coverage dua kali. Naikkan ambang ke bagian bulat hasil terendah dan konfirmasi di CI.

### QR-T08: Selaraskan CodeMirror (Q6, QR-N6)

**File:** `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `docs/development-status.md`.

Ubah pin langsung dan override bersamaan: state 6.5.0 → **6.7.6**, view 6.38.6 → **6.43.13**.
Commands, language, Lezer, `obsidian` dan `minAppVersion` tetap.
Jangan memakai view 6.44.5, karena peer API meminta versi persis 6.43.13.

Uji coba di salinan sementara sudah lulus untuk typecheck, lint Obsidian, 1.444 tes, build dan peers check.
Lockfile hanya berubah pada kedua paket itu. Bundle memakai CodeMirror milik host, jadi hasil ini belum membuktikan perilaku editor native.

- Terapkan pin. `pnpm why @codemirror/state @codemirror/view` harus menunjukkan satu versi per paket.
- Pastikan `dist/main.js` tetap memuat `require("@codemirror/state")` dan `require("@codemirror/view")`.
- Jalankan `pnpm install --frozen-lockfile`, peers check, audit high dan `pnpm run verify`.
- Jalankan S3–S7 dari checklist native di desktop dan popout, termasuk IME, undo, selection dan folding, pada 1.14.4 dan host terbaru. Uji S12 di mobile.

**Rollback:** kembalikan satu commit. Tidak ada migrasi data.

### QR-T09: Kumpulkan bukti native (VER-01/02/03/05/12/17)

**File:** `docs/development-status.md`, ledger task terkait.

- Jalankan S1–S12 dari [checklist native](https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/native-acceptance-checklists.md#unisastra). Catat SHA, versi host, platform dan hasil tiap langkah.
- Hanya gunakan vault uji `univault`. Cadangkan `data.json`. Siapkan fixture `cursor-positions.json` pra-1.2.0 yang valid dan yang rusak untuk S10.
- Dengan salinan vault uji, rusak `data.json` lalu muat plugin. Catat apakah isi lama ditimpa dengan nilai bawaan.
- Uji T02–T06 di popout: salin referensi, klik bullet, tutup Outline saat memuat.
- Pasang Electron di folder sementara, lalu jalankan kelima skrip dengan `NODE_PATH=<folder>/node_modules node scripts/<nama>.cjs`. Empat skrip regresi dapat berjalan paralel. Jalankan `performance-regression.cjs` sendirian.
- Tulis `blocked` beserta sebabnya untuk platform yang tidak tersedia. Bukti ini juga dapat dipakai untuk acceptance terbuka WM-END, TB-END dan JF-END.

### QR-T10: Kembalikan hasil ke Univeritas

**File:** PR terpisah di Univeritas.

- Perbarui Q3b, Q6, COV-01 dan VER terkait dengan tautan bukti.
- Usulkan koreksi DEC-03 (QR-N7), perintah Electron di checklist (QR-N8) dan catatan peer 1.14.4 (QR-N6).
- Teruskan satu warning Biome di `conformance/standard.test.mjs` untuk diperbaiki di sumbernya.
- Saat rilis berikutnya, maintainer memeriksa build, attestation dan aset (VER-22), serta ruleset tag (TMP-04).

### QR-T11: Lindungi settings di disk (QR-N11, QR-N15)

**File awal:** `src/main.ts`, `src/lib.ts`, `src/settings-writer.ts`. Cakupan final ditentukan di
[spec](../settings-safety/spec.md).

API `onExternalSettingsChange` tersedia sejak Obsidian 1.5.7. Spec perlu menentukan nasib simpanan yang masih antre
dan cara fitur aktif menerapkan settings baru. Tulis ADR jika kontrak settings berubah.

**Selesai bila:** settings yang berubah di disk termuat tanpa restart, simpanan kursor berikutnya mempertahankannya,
dan simpanan lama yang masih antre tidak menimpanya.

## Keputusan maintainer

1. **Tambah `happy-dom` 21.0.4?** Rekomendasi: ya. Versi ini sudah tercantum sebagai alat opsional di standar.
   T03, T04 dan T07 memerlukan DOM. Alternatifnya memperluas `tests/fixtures/toolbar-dom.ts`, dengan biaya perawatan lebih besar.
2. **Tunda migrasi `getSettingDefinitions()`?** Rekomendasi: ya, buat spec terpisah. Perubahan ini menyentuh seluruh tab settings
   dan bukan syarat Q3b. Warning terkait tetap tercatat.
3. **Masukkan QR-N1–N5 ke PR B dan C?** Rekomendasi: ya. Semuanya berada di jalur kode yang sama dengan temuan Q3b.
4. **Kerjakan QR-N11 lewat spec kecil terpisah?** Rekomendasi: ya, setelah T05. Risikonya menyangkut settings pengguna,
   tetapi perbaikannya menyentuh semua fitur aktif.

Persetujuan G2 dicatat di PR masing-masing, atau di SPEC untuk T11.
