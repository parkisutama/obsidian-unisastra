# TASKS 01 — Kesehatan dependensi

TASKS disetujui 31 Desember 2026. [Spec](spec.md) · [Plan](plan.md) · [Aturan eksekusi](../writing-initiative.md).
Laporan berarti bukti pada baris terkait di dokumen ini.
Jangan menyalin keluaran registry yang memuat data privat. Hanya satu penulis lockfile.

| ID | Prasyarat | Model | Kontrak | Area tulis | Perilaku dan bukti uji | Dokumentasi |
| --- | --- | --- | --- | --- | --- | --- |
| DH-T01 | — | Luna | DH-01 | Laporan saja | Catat SHA, Node 24, pnpm 12.10.1, instalasi frozen, diff kosong, exit code audit penuh, produksi, high, outdated dan verify sesuai plan. Jika registry gagal, catat blocked. | Tabel baseline bertanggal |
| DH-T02 | DH-T01 | Luna | DH-02/03 | Laporan saja | Petakan setiap advisory ke semua parent dengan pnpm why dan setiap paket tertinggal ke latest stabil, peer, engine, usia rilis dan pin. Rekonsiliasi jumlah dengan audit baru. | Matriks jalur dan kandidat |
| DH-T03 | DH-T02 | Sol | DH-02 | pnpm-lock.yaml, package.json | Perbarui resolusi cross-spawn melalui parent yang sah. Versi rentan hilang dari semua jalur, lint:obsidian lulus dan rentang ESLint tetap sesuai standar. | Diff graph dan audit |
| DH-T04 | DH-T03 | Sol | DH-02/04 | package.json, pnpm-lock.yaml | Hilangkan es-toolkit rentan melalui keluarga commitlint. Uji satu pesan fix valid dan satu tanpa tipe yang harus ditolak. | Exit code kedua contoh |
| DH-T05 | DH-T04 | Sol | DH-02/04 | package.json, pnpm-lock.yaml | Hilangkan js-yaml dan postcss-selector-parser rentan di seluruh jalur. Jalankan lint:styles dan lint:obsidian. Audit high harus lulus atau catat jalur tersisa sebagai blocker. | Laporan high |
| DH-T06 | DH-T05 | Sol | DH-02/03 | pnpm-workspace.yaml, pnpm-lock.yaml | Uji tanpa override minimatch di checkout terisolasi. Pastikan minimatch dan nonrecursive-glob-match aman. Jika masih perlu, batasi override dan tulis alasan serta syarat pencabutan. | Perbandingan dua graph |
| DH-T07 | DH-T06 | Sol | DH-02 | pnpm-lock.yaml, package.json | Periksa semver lini 6 dan 7 secara terpisah. Audit penuh baru harus mencakup semua temuan awal dan baru. Eskalasi jika tersisa tanpa perbaikan kompatibel. | Status tiap advisory |
| DH-T08 | DH-T07 | Sol | DH-03/04 | package.json, pnpm-lock.yaml | Sinkronkan Vitest dan coverage-v8. Jalankan test:coverage, bandingkan jumlah dan ambang tanpa menurunkannya. | Delta coverage |
| DH-T09 | DH-T08 | Sol | DH-03/04 | package.json, pnpm-lock.yaml | Evaluasi TypeScript, parser, typescript-eslint, plugin lint dan types Node dalam lini disetujui. Typecheck, lint:obsidian dan conformance lulus. | Alasan tiap versi tertahan |
| DH-T10 | DH-T09 | Sol | DH-03/04 | package.json, pnpm-lock.yaml | Evaluasi Sass dan pasangan Stylelint, lalu rumdl terpisah. Uji lint:styles, lint:md dan build. Cek ulang pin Biome dan @eslint/json tanpa mengubah standar. | Matriks tooling final |
| DH-T11 | DH-T10 | Astra | DH-05 | package.json, pnpm-lock.yaml | Bandingkan peer Obsidian asli, override dan instance CM6 hasil build sebelum mengubah commands, language atau Lezer. Jika tak cocok, tahan kandidat. Jika berubah, uji IME, undo, fold, toolbar dan selection di matriks native plan. | Bukti peer dan QA per host |
| DH-T12 | DH-T02 | Sol | DH-06 | .github/workflows/audit.yml (baru) | Audit harian dengan izin baca dan Actions dipatok SHA. Uji input bersih, high dan registry gagal secara terisolasi. Dua kegagalan harus berbeda dan nonzero. Pastikan audit benar-benar berjalan saat cache instalasi terpakai dan job yang dilewati tidak dihitung lulus. Jangan memicu rilis. | Jadwal UTC, pemilik dan hasil uji |
| DH-T13 | DH-T12 | Luna | DH-06 | Laporan saja | Inventaris setiap uses di ci.yml, release.yml dan audit.yml. Cocokkan SHA dengan rilis stabil terverifikasi termasuk Release Please. Bandingkan izin, input, output sha dan tag_name, serta proteksi verify-release-source. | Kandidat Actions dan tautan upstream |
| DH-T14 | DH-T13 | Sol | DH-06 | .github/workflows/*.yml | Hanya perbarui pin kompatibel per keluarga. Periksa diff izin, trigger, guard SHA, build, attest dan upload. Jalankan conformance. Tahan kandidat bila kontrak berubah. Tidak menjalankan workflow rilis. | Catat validasi statis dan batas CI |
| DH-END | DH-T11, DH-T14 | Sol | DH-01–06 | docs/development-status.md, laporan | Ulangi frozen install, kedua audit, high, outdated dan verify di hasil gabungan. Cocokkan matriks versi. Blokir integrasi jika high gagal atau bukti wajib hilang. | Ringkasan PR terpisah tooling dan CI |

## Checkpoint

- DH-T02, T05, T07, T09 dan T11 menutup kelompok baseline, high, transitif, tooling dan editor.
  T12–T14 dapat berjalan paralel dengan T03–T11 pada checkout terpisah. Review setelah T13 dan DH-END.
- Jika paket sudah aman atau tertahan oleh standar, sertakan bukti dan hindari diff kosong buatan.
  Jangan menimpa pin, melonggarkan umur rilis atau memperluas override untuk mengejar versi.
- Audit saat baseline boleh gagal akibat advisory tercatat. Kegagalan baru, jaringan gagal atau
  keluaran tidak lengkap harus didiagnosis sebelum melanjutkan. Catat sisa moderate/low
  untuk keputusan maintainer. Jangan menganggap cek lokal sebagai bukti CI atau release.

## Bukti eksekusi

31 Desember 2026 · basis b5ee102 · Linux, Node 24.24.0, pnpm 12.10.1.
Hasil GitHub Actions dan penerimaan native belum diuji.

| ID | Status | Bukti |
| --- | --- | --- |
| DH-T01–02 | passed | Clone bersih, frozen install tanpa diff, verify 377 tes dan 20 conformance. Audit penuh dan high keluar 1, produksi 0, outdated 1 (22 paket). Rincian awal di spec. Arsip tanpa .git tidak mendukung git ls-files sehingga baseline diulang dalam clone Git. |
| DH-T03 | passed | ESLint → cross-spawn 7.1.2. Lint Obsidian lulus. Audit tersisa 12 tanpa critical. |
| DH-T04 | passed | commitlint CLI dan config 21.3.0 → es-toolkit 1.54.0. Pesan fix valid diterima, pesan tanpa tipe ditolak. |
| DH-T05 | passed | js-yaml 4.3.3 dan postcss-selector-parser 7.2.1. Lint SCSS dan Obsidian lulus. High keluar 0 dengan 9 temuan lebih rendah. Check clone 377 tes lulus. |
| DH-T06 | passed | Tanpa override, pnpm why memperlihatkan 8.0.7, 9.0.9 dan 10.2.6 yang masih rentan. Batasi 11.0.31 ke tiga parent di pnpm-workspace.yaml. Lini 3.1.5 tidak berubah. |
| DH-T07 | passed | semver 6.3.2 dan 7.8.6. Seluruh 15 temuan awal hilang dari audit. |
| DH-T08 | passed | Vitest dan coverage 5.1.2. Sebelum dan setelah upgrade, statements 39.95%, branches 42.17%, functions 35.81%, lines 39.79%. |
| DH-T09 | passed | Parser dan typescript-eslint 8.79.0, types Node 24.19.5. Peers check bersih. Tahan Node 26, ESLint 10, TypeScript 7 dan plugin Obsidian 0.6 sesuai conformance. ESLint 9 berstatus deprecated, perlu evaluasi standar workspace. |
| DH-T10 | passed | Tahan rumdl 0.4, Biome 2.6 dan @eslint/json 2 sesuai standar. Sass 2 dan kedua paket Stylelint 18 memerlukan evaluasi major terpisah. Lint dan build lulus. Kecualikan contoh eksternal Superpowers dari tsc dan Biome, metadata sources.json dari formatter serta snapshot agent-skills dan Superpowers dari rumdl. Kode plugin dan panduan lokal tetap diperiksa. |
| DH-T11 | passed | Pertahankan Obsidian 1.14.4, state 6.5.0 dan view 6.38.6. Metadata peer paket terpasang berbeda dari resolusi override. Commands, language dan Lezer ditahan sampai bukti native tersedia. Periksa lagi saat standar host berubah. |
| DH-T12 | passed | audit.yml harian 03:23 UTC, izin baca, tanpa cache atau instalasi. Fixture bersih keluar 0. High, registry tidak tersedia, JSON rusak, angka tidak valid dan exit tidak terduga keluar 1. Uji registry tidak terjangkau juga memakai pnpm asli. |
| DH-T13–14 | passed | Setup Node 7.2.0 dan Release Please 5.0.4 dipatok SHA. Pertahankan checkout 7.0.1, pnpm setup 6.1.1, upload 7.0.2, download 8.0.2 dan attest 4.2.2. Output sha, pemeriksaan tag, izin dan trigger rilis tetap. Conformance 20/20. |
| DH-END | passed | Lulus lokal sebelum perubahan produk. Frozen install, audit penuh, produksi, high, check dan verify keluar 0. Outdated keluar 1 untuk 16 paket tertahan di atas. Tidak ada perubahan versi plugin atau rilis. |
