# PLAN — Mode menulis per editor

PLAN disetujui maintainer pada 31 Desember 2026. [TASKS](tasks.md) disetujui untuk implementasi.
[Spesifikasi](spec.md) · [ADR-009](../../reference/decisions/ADR-009-editor-scoped-writing-modes.md) · [Gate bersama](../writing-initiative.md)

## Urutan dan batas modul

1. **Konteks dan resolusi (WM-01, WM-02, WM-04).** Di `src/lib.ts`, hubungkan
   lifecycle workspace dan `src/cm6/plugin.ts` ke token ADR-009. Rekonsiliasi
   binding saat layout, file atau view berubah. Lepas listener dan batalkan
   frame milik window terkait saat destroy atau unload. Tolak binding ambigu,
   termasuk embed. Buktikan dengan dua leaf untuk file sama dan callback usang
   sesudah A → B → A sebelum menghubungkan command.
2. **Efek lokal (WM-01, WM-02, WM-06).** Arahkan dropdown `active-mode.ts`
   dan `commands/set-writing-mode.ts` ke resolver dengan target tervalidasi.
   Tanpa target, jangan simpan atau tampilkan sukses. Ubah pemetaan
   `MANAGED_FEATURES` menjadi satu salinan efek per penerapan. Kirim satu
   efek CM6 tanpa perubahan dokumen, seleksi atau history. Audit pembaca
   outliner, typewriter, dimming, current line, whitespace dan kedua toggle
   Line Width, termasuk dekorasi dan selector SCSS. Batasi kelas kompatibel
   ke editor pemilik. Filter keydown Hemingway menurut target di dokumen
   pemilik dan perbarui status editor aktif. Pertahankan aturan frontmatter.
   Pisahkan pemulihan chrome di `commands/writing-focus` dari lifecycle fokus
   editor. Uji keluar tanpa ItemView dan cleanup pemilik sebelum integrasi.
3. **Preferensi (WM-03, WM-05, WM-07).** Setelah kontrak resolver stabil,
   migrasi `src/capabilities/settings.ts` dan uji fixture dapat berjalan
   paralel dengan efek lokal. Tawarkan Simpan/Hapus untuk catatan aktif
   secara eksplisit saat pengingat hidup. Serialkan operasi melalui jalur
   penyimpanan plugin. Jika gagal, laporkan dan pulihkan entri terkait
   tanpa menimpa operasi lebih baru. Tangani rename/delete vault terpisah
   dari Restore Cursor Position. Pindahkan atau hapus path persis dan turunan
   berbatas `/` dalam satu pembaruan, juga saat pengingat mati. Uji folder
   bernama mirip, konflik simpan dua split, restart dan kegagalan tulis.
4. **Integrasi (WM-04).** Uji resolver dengan penyedia tiruan. Tanpa penyedia
   atau bila deteksi gagal, lewati otomatis. [JM-04](../journaling-mode/spec.md)
   memasok deteksi dan preset nyata kemudian. Validasi token dan prioritas
   ulang setelah deteksi agar pilihan manual selama menunggu tetap menang.
   Toolbar dapat memakai layanan konteks tanpa menunggu deteksi.

## Keputusan PLAN

Urutkan pilihan manual konteks sekarang, preferensi aktif, daily otomatis,
lalu keadaan sebelum otomatis atau fallback ADR-009. Manual (`none`) menahan
efek lokal saat dipilih. Saat konteks berganti, akhiri pilihan khusus konteks
itu. Simpan keadaan asal sekali saat memasuki rangkaian daily otomatis,
pertahankan saat daily → daily, lalu pulihkan sebelum mengevaluasi catatan
berikutnya ketika rangkaian berakhir. Perubahan resep baru terlihat saat
penerapan berikutnya. Validasi juga retensi entri saat pengingat mati,
simpan eksplisit terakhir dan pembatasan Writing Focus ke command eksplisit.

## Pemulihan dan batas persistensi

Terapkan ulang efek lokal saat state CM6 dibuat ulang. Rename pada TFile yang sama
memperbarui path tanpa membatalkan sesi. Pastikan pemindahan folder dan event anak
berulang idempoten. Serialkan penulisan melalui writer yang sama dengan cursor.
Perubahan saat plugin mati tidak selalu dapat dikenali dari path. Uji path hilang
dan path yang dipakai ulang saat startup. Jika identitas tidak dapat dibuktikan,
laporkan batas WM-05 sebelum menerima migrasi. Jangan menambah ID di Markdown.
Bila binding rusak, lepaskan efek lokal dan pertahankan data preferensi lama.

## Bukti yang diperlukan

| Acceptance | Vitest di `tests/` | Pemeriksaan native di vault uji |
| --- | --- | --- |
| WM-A1 | `writing-mode-active`, `writing-mode-presets`, `hemingway-mode` dan binding dua view | Split desktop dan popout, tab mobile, efek berbeda, scroll, selection, undo dan fold stabil |
| WM-A2, WM-A5 | `settings` dan uji baru preferensi, rename/delete, data lama dan ID command | Restart desktop/mobile dengan kombinasi pengingat dan cursor, buat ulang path, cek hotkey dan Markdown |
| WM-A3 | Uji baru prioritas, deteksi lambat, daily beruntun dan override | Setelah JM-04, ulangi di desktop, mobile dan popout dengan perpindahan fokus dan file |
| WM-A4 | `writing-focus` dan cleanup lintas window | Keluar dari pane non-editor, tutup popout, unload, pastikan mobile tanpa fullscreen desktop |

Saat implementasi, jalankan `pnpm run test`, `pnpm run check` per perubahan
dan `pnpm run verify` sebelum review. Catat hasil native terpisah per platform
di status pengembangan, termasuk yang belum diuji. Perbarui baseline, current
state dan panduan pengguna sesuai bukti. Rencana ini belum mengubah runtime.
