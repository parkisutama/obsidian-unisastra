# ADR-009 — Mode sesi per leaf dan preferensi per catatan

- Status: Accepted (keputusan desain, 2026-12-31, belum diimplementasikan)
- Tanggal: 2026-12-31
- Acuan: [WM-01–07](../../specs/editor-scoped-writing-modes/spec.md) dan [PLAN](../../specs/editor-scoped-writing-modes/plan.md)

## Konteks

`WritingModeActive.applyPreset` memanggil delapan toggle global serta Writing Focus.
Dua editor untuk path yang sama perlu dapat berbeda. Resep dibagikan, sedangkan
pilihan untuk dipakai lagi saat membuka catatan memerlukan tindakan eksplisit.

## Keputusan

- Komposisi di `src/lib.ts` memiliki layanan konteks dengan operasi menangkap,
  memvalidasi dan mengamati perubahan target. Token berisi `leaf`, `view`
  (MarkdownView), `file` (TFile) dan `generation`. Ikat EditorView CM6 ke
  konteks terverifikasi. Naikkan generasi saat binding berganti atau dilepas,
  termasuk A → B → A. Periksa ulang sebelum efek tertunda. Perpindahan fokus
  saja tidak membatalkan sesi. Konsumen toolbar dapat menolak target yang
  kehilangan fokus tanpa membuang sesi.
- Simpan mode efektif, sumber, salinan nilai efek dan keadaan sebelum otomatis
  di memori per leaf. Resolver di `capabilities/features/writing-modes`
  menerima hasil deteksi dari penyedia opsional. CM6 membaca efek untuk
  view sendiri. Modul mode tidak mengimpor toolbar atau Journaling.
- Tambahkan `writingMode.rememberNotes` (default `false`) dan
  `writingMode.noteModes` (peta path vault ke ID mode, default kosong)
  melalui `mergeWritingModeSettings`. Validasi setiap entri, abaikan ID
  tak dikenal saat resolusi, pertahankan data lama. Jangan menyalin
  `cursorPositions` atau `activeMode` ke peta. Manual menyimpan ID
  `none`, tanpa membekukan parameter global di data catatan.
- Gunakan SettingsWriter yang sama untuk simpan dan hapus eksplisit.
  Simpan eksplisit terakhir yang berhasil berlaku saat dibuka berikutnya,
  tanpa menyiarkan perubahan ke sesi lain. Saat pengingat mati, lewati
  pembacaan untuk aktivasi tetapi pertahankan entri dan pelihara path.
  Jangan menulis ke Markdown.
- Pertahankan `writingMode.activeMode` sebagai fallback lama dan toggle
  tersimpan sebagai keadaan awal agar pemuatan tidak menerapkan ulang resep.
  Pertahankan nilai resep `writingFocus` untuk kompatibilitas. Hanya command
  eksplisit mengubah chrome, sidebar atau fullscreen.

## Alternatif dan konsekuensi

Mengganti setelan global tiap fokus dapat memengaruhi editor latar dan
menyimpan keadaan sementara. Sesi per path menyatukan dua split. Menaruh
preferensi di frontmatter menambah perubahan pada vault. Pilihan per leaf
memerlukan cleanup dan audit setiap pembaca toggle. Peta path bergantung
pada event vault yang diterima plugin, sehingga perubahan saat plugin mati
tidak dapat ditelusuri andal hanya dari path. Versi lama tetap punya setelan
globalnya, tetapi penyimpanan ulang oleh versi lama bisa menghilangkan kunci baru.
