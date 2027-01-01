# Mode menulis per editor — V1

SPECIFY 02 disetujui maintainer pada 31 Desember 2026 sebagai dasar [PLAN](plan.md). Keputusan lanjutan tercatat dalam PLAN.

## Tujuan

Penulis dapat membuka daily note untuk membuat draf, sambil menyunting catatan lain di split atau popout dengan preset berbeda. Mode mengikuti editor yang sedang digunakan tanpa memindahkan seleksi atau mengubah cara editor lain bekerja, termasuk ketika kedua editor menampilkan file yang sama.

Saat ini aktivasi preset mengubah toggle global dan dapat memicu Writing Focus pada workspace. Pengaturan resep sudah terpisah dari aktivasi. Restore Cursor Position menyimpan posisi berdasarkan path di data plugin. Tes yang ada mencakup resep, migrasi setelan, kedua toggle Line Width, dan jalur keluar fullscreen. [Kontrak saat ini](../../current-state.md), [baseline arsitektur](../../reference/code-architecture-baseline.md), [status pengujian](../../development-status.md).

## Kebutuhan

| ID | Perilaku |
| --- | --- |
| WM-01 | Setiap `WorkspaceLeaf` dengan editor Markdown punya mode efektif sendiri. Command mode menargetkan editor aktif. Dua leaf yang membuka file sama dapat memakai mode berbeda. Pindah fokus tidak mengganti mode leaf lain. Bila editor Markdown tidak tersedia, command tidak mengubah editor lain atau setelan global. |
| WM-02 | Definisi preset dan parameter fitur tetap berlaku di tingkat plugin. Pemilihan preset menerapkan efek lokal sesuai resep pada leaf tujuan. Pengeditan resep menyimpan definisi. Efeknya berlaku saat resep diterapkan lagi, mengikuti kontrak sekarang. |
| WM-03 | Pengguna dapat memakai mode sesi saja, atau mengaktifkan opsi untuk memilih catatan mana yang mengingat mode. Simpan pilihan eksplisit per catatan di data plugin. Membuka catatan kembali memakai preferensi itu sebagai nilai awal, tanpa menimpa mode yang sedang berjalan di leaf lain. Pengguna dapat menghapus preferensi catatan. |
| WM-04 | Opsi daily note menerapkan preset Journaling secara otomatis pada editor yang membuka daily note terdeteksi. Saat leaf meninggalkan daily note, pulihkan mode sebelum aktivasi otomatis. Preferensi atau aturan yang berlaku pada catatan berikutnya tetap dievaluasi. Pergantian fokus saja tidak mengakhiri konteks daily note. |
| WM-05 | Preferensi catatan mengikuti rename dan pemindahan, termasuk ketika folder induk dipindah atau berganti nama. Penghapusan menghapus preferensi terkait, sehingga file baru di path yang sama tidak mewarisinya. Perubahan tersebut tidak bergantung pada status Restore Cursor Position. |
| WM-06 | Writing Focus yang mengubah sidebar, chrome, atau fullscreen tetap tunduk pada scope workspace/jendela yang memiliki efek tersebut. Aktivasi otomatis, restore preferensi, atau pemilihan di leaf lain tidak boleh mengambil alih fullscreen atau sidebar. Command Writing Focus yang eksplisit tetap dapat keluar dan memulihkan keadaan sebelumnya, termasuk saat fokus berpindah ke pane non-editor. |
| WM-07 | Migrasi bersifat aditif. Pertahankan nilai dan kunci lama, resep kustom, pengaturan fitur manual, riwayat cursor, plugin ID `unisastra`, command ID `set-writing-mode-{idea,writing,editing,normal,none}` dan `writing-focus`, serta kelas CSS kompatibilitas. Jangan membuat preferensi catatan dari riwayat cursor atau mode global lama. Data lama tetap dapat dibuka tanpa mengaktifkan penyimpanan per catatan secara implisit. |

Urutan **usulan** saat memilih mode untuk konteks catatan pada sebuah leaf:

1. Pilihan manual untuk konteks catatan yang sedang terbuka pada leaf tersebut.
2. Pilihan tersimpan untuk catatan itu bila opsi pengingat aktif.
3. Preset daily note bila deteksi dan aktivasi otomatis aktif.
4. Mode sebelumnya saat selesai memakai preset otomatis, atau mode fallback saat tidak ada keadaan sebelumnya.

Pilihan manual di atas adalah tindakan memilih mode, termasuk memilih Manual (`none`). Manual menghentikan penerapan resep dan mempertahankan keadaan efek lokal pada saat itu. Mode otomatis tidak mencatat preferensi dan tidak menulis balik resep atau setelan fitur global.

## Acceptance

| ID | Skenario | Hasil teramati |
| --- | --- | --- |
| WM-A1 (WM-01, WM-02) | Buka file sama pada dua split, pilih Writing pada A dan Editing pada B, lalu pindah fokus. Ulangi dengan satu editor di popout desktop. | Kedua editor mempertahankan efek sendiri selama terbuka. Ulangi dengan Hemingway pada A dan pastikan kursor serta scroll B tetap. Selection, undo, dan fold yang ada tidak berubah hanya karena memilih mode. |
| WM-A2 (WM-03, WM-05) | Simpan mode untuk A saja, tutup dan buka kembali, pindahkan parent folder, hapus A, lalu buat file baru di path lama. Ulangi dengan Restore Cursor Position aktif dan nonaktif. | Mode A kembali setelah dibuka atau dipindah. File baru dan catatan lain tidak mewarisinya. Setelah restart, uji juga pengingat mode mati dengan pemulihan kursor aktif dan sebaliknya. Hanya preferensi yang aktif dipulihkan. |
| WM-A3 (WM-04) | Dari editor dengan mode yang sudah dipilih, buka daily note tanpa preferensi, pindahkan fokus ke leaf lain, lalu buka catatan biasa pada leaf pertama. Ulangi dengan pilihan manual dan preferensi tersimpan pada daily note. | Mode otomatis berlaku hanya di leaf tujuan dan mode sebelum aktivasi kembali saat konteks otomatis berakhir. Pilihan eksplisit mengikuti prioritas yang disetujui. |
| WM-A4 (WM-01, WM-06) | Pada desktop dan popout, aktifkan Writing Focus secara eksplisit, pindah editor, keluar melalui command, lalu ulangi dengan menutup editor/jendela atau menonaktifkan plugin. Pada mobile, pilih preset dan pindah tab. | Perubahan chrome pulih pada konteks yang menanggung efeknya. Tidak ada pemanggilan fullscreen desktop pada mobile atau efek tertinggal setelah cleanup. |
| WM-A5 (WM-07) | Muat data versi lama dengan resep kustom, pilihan Manual, dan riwayat cursor. Jalankan mode dengan pengingat nonaktif, lalu aktifkan pengingat tanpa menyimpan pilihan catatan. | Resep dan data lama terbaca. Tidak muncul preferensi catatan buatan atau perubahan Markdown/frontmatter, dan mode dapat dipilih melalui hotkey lama. |

Gunakan Vitest untuk resolusi prioritas, lifecycle leaf, persistensi, migrasi, dan regresi fitur. Jalankan `pnpm run test`, `pnpm run check`, dan `pnpm run verify` pada tahap implementasi. Acceptance native pada desktop, mobile, dan popout dicatat terpisah mengikuti [gate bersama](../writing-initiative.md).

## Batasan dan keputusan terbuka

- Data preferensi dikelola plugin. Markdown, frontmatter, model cursor, sinkronisasi lintas perangkat, preset baru, dan aturan otomatis di luar daily note berada di luar scope.
- Maintainer perlu memvalidasi prioritas WM-04 beserta perilaku fallback untuk data lama `writingMode.activeMode`, dan perilaku berpindah antar daily note secara langsung. Kontrak setelan ditetapkan sebelum implementasi.
- Sumber deteksi mengikuti [JM-04](../journaling-mode/spec.md). Maintainer perlu menentukan apakah mematikan pengingat mempertahankan entri untuk dipakai lagi.
- Maintainer perlu menentukan kapan pilihan manual ditawarkan untuk disimpan dan apakah pemilihan preset manual boleh memicu bagian global dari resep `writingFocus`. Hidupnya efek global perlu ditunjukkan jelas kepada pengguna jika disetujui.
