# Task quality roadmap

[Plan dan acceptance](plan.md). Maintainer meminta plan dilanjutkan pada 2 Januari 2027, setelah empat rekomendasi
keputusan diajukan. Izin mencakup commit lokal dan uji native di `univault`. Pada hari yang sama maintainer mengizinkan merge ke `main`
dan push. Rilis tidak termasuk.

| ID | Status | Bukti |
| --- | --- | --- |
| QR-T01 | blocked: izin push dan baseline Univeritas di `main` | — |
| QR-T02 | passed | `copy-reference.test.ts`: tertunda, ditolak, tanpa clipboard, tanpa file, coba ulang memakai block ID yang sama, clipboard milik jendela editor. Native lulus pada 1.16.3 desktop: ditolak, tertunda, coba ulang, clipboard asli dan popout. |
| QR-T03 | passed | `callout-save.test.ts`: simpan gagal mempertahankan draft, simpan ulang berhasil, kegagalan daftar callout memberi satu notice. `happy-dom` 21.0.4 ditambahkan; peers check dan audit high bersih. Native lulus pada 1.16.3 desktop: notice gagal dan simpan ulang. |
| QR-T04 | passed | `outline-view-lifecycle.test.ts`: build gagal lalu pulih, tutup saat render, collapse tersimpan saat panel ditutup atau catatan berganti, aktivasi gagal atau dibatalkan. Native lulus pada 1.16.3 desktop: collapse tersimpan saat panel langsung ditutup. |
| QR-T05 | passed | `restore-cursor-position.test.ts`: urutan tulis, pulih setelah tulis gagal, batas dokumen, bolak-balik simpan `{anchor, head}` dan entri lama (QR-N13). Native lulus pada 1.16.3 desktop: kursor kembali setelah catatan dibuka ulang dan plugin dimuat ulang. Restart penuh aplikasi belum diuji. |
| QR-T06 | blocked: slider pada 1.14.4 | Preset penuh di luar `obsidianmd/*`: 40 error dan 7 peringatan menjadi 0 dan 1. ESLint gate: 6 peringatan menjadi 2. Ketiga sisanya menunggu migrasi settings deklaratif (Keputusan 2). Pada 1.16.3, nilai slider tampil dan tersimpan. |
| QR-T07 | blocked: konfirmasi hosted CI | `editor-plugin-lifecycle.test.ts` dengan `EditorView` asli, empat mutasi tertangkap. Coverage dua run identik: 69,26 / 70,70 / 63,79 / 68,96. Ambang menjadi 69 / 70 / 63 / 68. Typecheck tidak lagi membaca `coverage/`. |
| QR-T08 | blocked: 1.14.4, IME, mobile dan hosted CI | CodeMirror state 6.7.6 dan view 6.43.13; `obsidian` dan `minAppVersion` tetap. Lockfile hanya berubah pada kedua paket. Typecheck, 1.468 tes, build, artefak, peers, audit high dan conformance lulus; ambang coverage terpenuhi. Pada 1.16.3, S3 sampai S7 lulus di desktop; mengetik dengan typewriter juga lulus di popout. |
| QR-T09 | blocked: 1.14.4, mobile dan langkah tersisa | Lihat [hasil native](#hasil-native). |
| QR-T10 | blocked: izin PR Univeritas | Usulan tercatat di laporan progres Unisastra. |
| QR-T11 | passed | [Spec](../settings-safety/spec.md) disetujui. `settings-safety.test.ts`: instalasi baru, migrasi, berkas rusak, cadangan lain, cadangan gagal, perubahan luar dan simpanan antre. Native lulus pada 1.16.3: cadangan sama persis, nilai dari disk diterapkan tanpa restart dan bertahan setelah simpanan kursor. |

## Hasil native

Diuji 2 Januari 2027 di `univault`, Obsidian 1.16.3, Linux desktop. S3 sampai S7 dan S10 memakai build `257cc0e`.
`data.json` dikembalikan dan catatan uji dihapus.

| Langkah | Hasil |
| --- | --- |
| S1 | Sebagian: plugin aktif tanpa galat. Tidak setiap bagian settings diperiksa. |
| S2 | Belum diuji. Layar penuh akan mengganggu sesi lain di Obsidian yang sama. |
| S3 | Lulus di desktop dan popout. Baris kursor tetap di sekitar 51 persen tinggi editor. |
| S4 | Lulus: redup, sorot kalimat dan spasi terlihat. |
| S5 | Fokus dan kembali lulus. Lipatan setelah dibuka ulang belum diuji. |
| S6 | Lulus lewat command: tebal, miring, sorot, heading, tautan dan callout. Satu undo memulihkan teks. Klik toolbar belum diuji. |
| S7 | Lulus. |
| S8 | Hanya skrip Electron: 31 pemeriksaan lulus. Sidebar di vault tertutup. |
| S9 | Belum lulus: `pnpm run deploy` tidak menyalin `licenses/`. Build menghasilkan delapan berkas, checklist menyebut enam. |
| S10 | Lulus: posisi lama terbawa dan berkas rusak diabaikan, dengan satu galat di konsol. |
| S11, S12 | Belum diuji. |
| `data.json` rusak | Gagal pada `257cc0e`: isi lama ditimpa nilai bawaan (QR-N15). Lulus setelah QR-T11. |

Skrip Electron 45.8.3: editor 155, sidebar 31, performa 13 dan fold 28 pemeriksaan lulus. Outline lulus 440 pemeriksaan,
tetapi prosesnya keluar dengan kode 1 karena `UnknownVizError`. Penyebabnya belum dipastikan, jadi skrip itu belum dihitung lulus.
