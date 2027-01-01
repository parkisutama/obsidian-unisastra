# TASKS — Mode menulis per editor

TASKS disetujui 31 Desember 2026.
[Spec](spec.md) · [Plan](plan.md) · [ADR-009](../../reference/decisions/ADR-009-editor-scoped-writing-modes.md) · [Gate bersama](../writing-initiative.md)

Kerjakan sesuai dependensi. Jalankan uji Vitest terarah dan `pnpm run check`
per task. Nama uji baru di tabel adalah target implementasi. Luna untuk
pekerjaan rutin, Sol untuk perubahan moderat, dan Astra untuk integrasi kompleks.

| Task | Prasyarat | Model | Kebutuhan | Area | Perilaku dan uji | Dokumentasi dan bukti |
| --- | --- | --- | --- | --- | --- | --- |
| WM-T01 | DH-END | Sol | WM-01 | `src/lib.ts`, `src/cm6/plugin.ts`, `tests/writing-mode-context.test.ts` | Ikat CM6 ke token leaf, MarkdownView, TFile, generasi. Fixture dua leaf satu TFile membuktikan fokus tidak mengganti sesi, A → B → A menolak callback usang, dan embed atau binding ambigu ditolak. Rekonsiliasi layout/file/view, termasuk state CM6 baru dan cleanup listener serta frame pada destroy/unload di window pemilik. | Catat bukti WM-A1 dan kontrak konsumsi target toolbar pada baseline. |
| WM-T02 | WM-T01 | Sol | WM-03, WM-07 | `src/capabilities/settings.ts`, `tests/settings.test.ts` | Fixture data lama berisi activeMode, resep kustom, toggle manual dan riwayat cursor. Uji default pengingat mati, peta kosong, validasi path dan ID termasuk Manual, serta tidak ada preferensi yang dibuat dari data lama. | Catat bukti WM-A5 dan kontrak settings pada baseline. |
| WM-T03 | WM-T01 | Astra | WM-01, WM-02, WM-07 | `src/capabilities/features/writing-modes/`, `src/capabilities/commands/set-writing-mode.ts`, pembaca CM6 dan `src/styles/editor/`, `tests/writing-mode-active.test.ts`, `tests/writing-mode-presets.test.ts` | Command lama dan dropdown menargetkan leaf tervalidasi. Satu efek CM6 membawa salinan resep untuk outliner, typewriter, dimming, current line, whitespace, dan kedua toggle Line Width. Uji split satu file, Manual menahan efek, edit resep berlaku pada penerapan berikutnya, fallback data lama memakai toggle tersimpan, serta target kosong tidak melaporkan sukses. Pertahankan frontmatter, kelas kompatibel, seleksi, history dan fold. | Petakan WM-A1 dan WM-A5 ke uji command, resep dan selector. |
| WM-T04 | WM-T03 | Sol | WM-01, WM-06 | handler Hemingway, `src/capabilities/commands/writing-focus/`, `tests/hemingway-mode.test.ts`, `tests/writing-focus.test.ts` | Fixture editor dan dokumen lintas window membuktikan Hemingway hanya menangkap keydown editor pemilik dan status mengikuti editor aktif. Hanya command eksplisit mengubah chrome. Uji keluar dari pane non-editor, pindah fokus, tutup pemilik dan unload, serta mobile tanpa fullscreen desktop. | Catat bukti WM-A1 dan WM-A4, termasuk cleanup chrome. |
| WM-T05 | WM-T02, WM-T03 | Astra | WM-03, WM-07 | `src/lib.ts`, `src/settings-writer.ts`, `src/capabilities/features/writing-modes/`, `tests/writing-mode-preferences.test.ts` | Simpan/Hapus eksplisit untuk catatan aktif saat pengingat hidup. Fixture dua split, restart, Manual, tulis gagal dan operasi berurutan membuktikan penulisan terserialisasi dengan cursor, hasil sukses terakhir dipakai saat buka kembali, serta rollback tidak menimpa perubahan lebih baru. Saat pengingat mati, entri tetap ada dan dilewati saat membuka. | Catat bukti WM-A2 dan WM-A5 serta alur Simpan/Hapus di panduan pengguna. |
| WM-T06 | WM-T05 | Sol | WM-05 | lifecycle vault di `src/lib.ts`, `tests/writing-mode-preferences.test.ts` | Fixture rename TFile, rename dan delete folder, folder senama, event anak berulang, pengingat dan cursor dalam kombinasi aktif/nonaktif. Sesi TFile tetap hidup, hanya path persis dan turunan berbatas slash berubah dalam satu pembaruan idempoten. Setelah delete, path baru mulai tanpa mode lama. Uji path hilang atau dipakai ulang saat plugin mati. | Catat bukti WM-A2 dan batas identitas berbasis path di status pengembangan. |
| WM-T07 | WM-T04, WM-T06 | Astra | WM-04, WM-06 | resolver di `src/capabilities/features/writing-modes/`, `tests/writing-mode-resolution.test.ts` | Fixture penyedia tiruan mencakup tanpa penyedia, deteksi gagal atau lambat, manual selama menunggu, token usang dan daily beruntun. Urutan manual → tersimpan → otomatis → pemulihan/fallback. Simpan keadaan asal sekali per rangkaian otomatis, pulihkan sebelum menilai catatan biasa. Fokus saja tidak mengakhiri rangkaian. Otomatis tidak menyimpan preferensi atau mengubah chrome. | Catat bukti simulasi WM-A3. JM-04 memasok penyedia dan preset nyata serta mengulang WM-A3 native. |
| WM-END | WM-T07 | Luna | WM-01–07 | `docs/current-state.md`, `docs/development-status.md`, baseline, panduan pengguna dan changelog | Jalankan `pnpm run verify`, review arah dependensi dan kompatibilitas. Rekam WM-A1, A2, A4 dan A5 di vault uji sesuai matriks native. Serahkan integrasi WM-A3 nyata ke JM-04. | Tautkan bukti uji, status per platform, dokumentasi dan follow-up JM-04. |

## Checkpoint

- Setelah WM-T01–T03, uji token lintas leaf, migrasi dan efek lokal dahulu.
  Hentikan bila identitas binding ambigu tetap bisa memicu efek, atau pemilihan
  preset menyentuh dokumen, history, seleksi maupun setelan global.
- Setelah WM-T04–T06, periksa cleanup chrome dan konsistensi penulisan sebelum
  mengaktifkan resolver otomatis. Hentikan bila chrome tidak pulih, rollback
  menimpa hasil operasi berikutnya, atau event vault memindahkan entri catatan lain.
  Jika identitas path tidak dapat dibuktikan saat startup, catat batas WM-05 dan
  minta keputusan maintainer sebelum menerima migrasi.
- Setelah WM-T07 dan WM-END, periksa hasil gate dan matriks native. Hentikan
  integrasi jika deteksi tertunda mengalahkan pilihan manual atau mengubah sesi
  leaf lain. Catat setiap skenario native yang belum diuji.

## QA native

- Desktop, WM-A1, A2, A4 dan A5. Pakai dua split satu file, cek scroll,
  selection, undo, folding, hotkey lama, serta restore setelah restart,
  pindah folder, delete dan buat ulang path. Keluar dari Writing Focus di
  pane non-editor, lalu ulangi saat unload.
- Mobile, WM-A1, A2, A4 dan A5. Ganti tab dan preset, ulangi siklus pengingat
  dan cursor setelah restart, serta cek bahwa fullscreen desktop tidak dipanggil.
- Popout desktop, WM-A1 dan A4. Buka file yang sama di dua window, terapkan
  efek berbeda, pindah fokus, lalu tutup popout pemilik Writing Focus dan
  cek cleanup. Ulangi saat unload.
- Desktop, mobile dan popout, WM-A3 setelah JM-04. Uji daily note tanpa
  preferensi, override manual, pilihan tersimpan, daily → daily → catatan
  biasa, serta perpindahan fokus tanpa pergantian file.

## Bukti eksekusi

31 Desember 2026 · Linux, Node 24.24.0, pnpm 12.10.1, basis b5ee102.
WM-T01–T07 dikerjakan di sesi Codex. Sesi berikutnya mencocokkan kode, tes dan log
gate, tanpa mengulang fase tes gagal. QA native belum dijalankan di platform mana pun.

| ID | Status | Bukti |
| --- | --- | --- |
| WM-T01 | passed | `writing-modes/context.ts`, `writing-mode-context.test.ts`: dua leaf satu file, A→B→A, embed, binding ganda, cleanup listener dan frame. |
| WM-T02 | passed | `rememberNotes` mati dan `noteModes` kosong secara default, `settings.test.ts`. Perbaikan review: ID mode yang tidak dikenal tetap tersimpan dan dilewati saat catatan dibuka. |
| WM-T03 | passed | `writing-modes/effects.ts` dan `sessions.ts`, `writing-mode-active.test.ts`, `writing-mode-presets.test.ts`. Perbaikan review: command toggle mengubah efek lokal editor aktif bila ada resep, kelas lokal mengikuti opt-out, aktivasi dan platform, dan satu catatan opt-out tidak mematikan efek pane lain (`performance-budgets.test.ts`). |
| WM-T04 | passed | `hemingway-mode.test.ts`, `writing-focus.test.ts`. |
| WM-T05–T06 | passed | `writing-modes/preferences.ts`, `writing-mode-preferences.test.ts`, `note-mode-writer.test.ts`. Identitas tetap berbasis path. |
| WM-T07 | passed | `writing-mode-resolution.test.ts` dengan penyedia tiruan. Penyedia nyata menunggu JM-04. Perbaikan review: pilihan manual di atas mode otomatis atau tersimpan berakhir bersama catatan itu. |
| WM-END | blocked: QA mobile dan popout | `verify` keluar 0 pada akhir WM (405 tes, 20 conformance), sebelum perubahan toolbar. WM-A1, A2, A4 dan A5 native belum diuji, jadi END belum passed. Maintainer menyatakan uji desktop di `univault` aman pada 31 Desember 2026, tanpa rincian per skenario, dan meminta 04 dilanjutkan. Popout dan mobile belum dilaporkan. |
