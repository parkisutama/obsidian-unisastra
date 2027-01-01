# ADR-010 — Dock per editor dan toolbar seleksi independen

- Status: Accepted (2026-12-31, diimplementasikan lokal, acceptance native belum)
- Tanggal: 2026-12-31
- Referensi: [TB-01–03](../../specs/dual-toolbar/spec.md) dan [PLAN](../../specs/dual-toolbar/plan.md)

## Konteks

Satu `ToolbarSurface` per document dan satu nilai `toolbar.mode` tidak dapat
menampilkan dua dock untuk dua leaf di jendela yang sama sekaligus dengan
toolbar seleksi. Pemeriksaan mobile di command formatting juga menutup akses
dari toolbar native. Keputusan ini merevisi bagian 2–4
[ADR-002](ADR-002-floaty-toolbar-and-callout-management.md) tentang pemilihan
permukaan, target, dan akses command. Keputusan lain tetap berlaku.

## Keputusan

- Controller memiliki pasangan permukaan per EditorView. Konteks dari
  [02](../../specs/editor-scoped-writing-modes/spec.md) mengikat leaf, view,
  file dan generasi. Perubahan konteks membatalkan callback lama. Scheduler,
  timer file dan HUD tetap mengikuti pemilik lama. Dock membaca mode efektif
  dan meminta perubahan mode melalui 02. Executor tetap menjadi jalur edit.
- Tambahkan `toolbar.dockEnabled`, `toolbar.selectionEnabled`,
  `toolbar.dockStyle` dan `toolbar.actionsByMode`. Pertahankan
  `dockAlwaysVisible` sebagai preferensi persistent saat dock menyala.
  Setelah migrasi, nilai itu tidak dapat menyalakan dock sendiri.
  `buttonOrder` mengatur toolbar seleksi. Daftar dock masing-masing mode
  dapat berbeda, termasuk kosong.
- Saat menyimpan, proyeksikan kedua flag ke `enabled` dengan OR, dan ke
  `mode` dengan prioritas dock jika keduanya aktif. Saat keduanya mati,
  pertahankan mode lama. Pembaca lama hanya mampu menampilkan satu
  permukaan dan dapat memaksa dock bila `dockAlwaysVisible` masih aktif.
  Downgrade tidak menjamin konfigurasi ganda bertahan setelah ditulis ulang.
- Izinkan command mobile melalui daftar ID eksplisit. Tetap gunakan guard
  platform plugin dan target aktif. Pemasangan dilakukan pengguna di Obsidian.
  Tidak ada UI tambahan di mobile atau perubahan konfigurasi native.
- Tambahan 1 Januari 2027 untuk TB-04 dan TB-05: dock memanggil Writing Focus yang ada dan
  membaca keadaannya, tanpa menyimpan keadaan layar penuh sendiri. `toolbar.dockDimWhileTyping`
  bersifat aditif dengan nilai awal aktif. Dock belum pernah dirilis dengan perilaku lain.

## Alternatif dan konsekuensi

Menambah nilai `both` ke enum lama membuat normalizer versi lama memilih
floating dan tetap mencampur aktivasi dengan presentasi. Memakai satu dock
global lebih hemat DOM, tetapi perpindahan fokus dapat mengubah sasaran menu.
Dua executor terpisah mempermudah implementasi awal mobile dengan risiko
perbedaan guard dan undo. Keputusan ini membutuhkan pembersihan per editor dan
pengujian migrasi berulang. Batasi render pada editor yang berubah dan ukur
jumlah frame serta interval ketika kedua permukaan mati.

ID `unisastra`, command lama, kelas CSS publik, timer elapsed, katalog callout,
atribusi MIT, Markdown dan frontmatter tetap mengikuti kontrak sebelumnya.
