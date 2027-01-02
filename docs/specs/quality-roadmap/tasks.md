# Task quality roadmap

[Plan dan acceptance](plan.md). Maintainer meminta plan dilanjutkan pada 2 Januari 2027, setelah empat rekomendasi
keputusan diajukan. Izin mencakup commit lokal dan uji native di `univault`. Push, PR, merge dan rilis tidak termasuk.

| ID | Status | Bukti |
| --- | --- | --- |
| QR-T01 | blocked: izin push dan baseline Univeritas di `main` | — |
| QR-T02 | blocked: QA native | `copy-reference.test.ts`: tertunda, ditolak, tanpa clipboard, tanpa file, coba ulang memakai block ID yang sama, clipboard milik jendela editor. |
| QR-T03 | blocked: QA native | `callout-save.test.ts`: simpan gagal mempertahankan draft, simpan ulang berhasil, kegagalan daftar callout memberi satu notice. `happy-dom` 21.0.4 ditambahkan; peers check dan audit high bersih. |
| QR-T04 | blocked: QA native | `outline-view-lifecycle.test.ts`: build gagal lalu pulih, tutup saat render, collapse tersimpan saat panel ditutup atau catatan berganti, aktivasi gagal atau dibatalkan. |
| QR-T05 | blocked: QA native | `restore-cursor-position.test.ts`: urutan tulis, pulih setelah tulis gagal, batas dokumen, bolak-balik simpan `{anchor, head}` dan entri lama (QR-N13). |
| QR-T06 | blocked: QA native slider | Preset penuh di luar `obsidianmd/*`: 40 error dan 7 peringatan menjadi 0 dan 1. ESLint gate: 6 peringatan menjadi 2. Ketiga sisanya menunggu migrasi settings deklaratif (Keputusan 2). |
| QR-T07 | blocked: konfirmasi hosted CI | `editor-plugin-lifecycle.test.ts` dengan `EditorView` asli, empat mutasi tertangkap. Coverage dua run identik: 69,26 / 70,70 / 63,79 / 68,96. Ambang menjadi 69 / 70 / 63 / 68. Typecheck tidak lagi membaca `coverage/`. |
| QR-T08 | blocked: QA native dan hosted CI | CodeMirror state 6.7.6 dan view 6.43.13; `obsidian` dan `minAppVersion` tetap. Lockfile hanya berubah pada kedua paket. Typecheck, 1.468 tes, build, artefak, peers, audit high dan conformance lulus; ambang coverage terpenuhi. |
| QR-T09 | pending | — |
| QR-T10 | pending | — |
| QR-T11 | pending: perlu spec | — |
