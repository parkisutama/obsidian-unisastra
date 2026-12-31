# PLAN 01 — Kesehatan dependensi

PLAN disetujui maintainer pada 31 Desember 2026. [TASKS](tasks.md) disetujui untuk implementasi.
[DH-01 sampai DH-06](spec.md) · [urutan dan gate](../writing-initiative.md).

## Urutan dan keputusan versi

Target pertama adalah mengembalikan audit penuh ke ambang CI tanpa mengaburkan sumber
perubahan. Pisahkan perubahan lockfile keamanan, pembaruan tooling, pembaruan editor
dan kebijakan CI agar regresi dapat dilacak dan satu kelompok dapat dibatalkan sendiri.

| Tahap | Pendekatan dan bukti sebelum lanjut |
| --- | --- |
| Baseline · DH-01 | Di checkout bersih catat SHA, tanggal, Node dari .node-version (24), pnpm dari packageManager (12.10.1). Jalankan instalasi frozen, periksa diff kosong, audit penuh dan produksi, outdated dan verify secara terpisah. Bedakan baseline gagal dari regresi baru. |
| Remediasi · DH-02 | Gunakan pnpm why untuk setiap jalur. Dahulukan cross-spawn melalui ESLint, es-toolkit melalui commitlint dan js-yaml melalui Stylelint. Periksa juga semua parent lain, kedua lini semver, postcss-selector-parser, minimatch dan nonrecursive-glob-match. Bandingkan graph sebelum dan sesudah dengan tabel di spec. |
| Tooling · DH-03/04 | Pilih rilis stabil terbaru yang memenuhi irisan engine, peer, conformance, umur rilis dan hasil uji. Proses tiap keluarga secara terisolasi. Catat current, latest, pilihan, alasan tertahan, bukti dan pemicu evaluasi ulang dalam laporan PR. |
| Editor · DH-05 | Cocokkan peer asli paket Obsidian, hasil resolusi lockfile dan versi modul yang dipakai host. Periksa commands, language dan Lezer bersama state/view. Satu instance untuk setiap modul yang wajib dibagi. Tahan perubahan bila belum terbukti kompatibel. |
| Otomasi · DH-06 | Pertahankan pemeriksaan PR di .github/workflows/ci.yml dan grup mingguan di .github/dependabot.yml. Usulkan audit harian read-only pada default branch dengan izin contents read, tanpa deploy, auto-fix atau akses vault. Maintainer meninjau kegagalan melalui Actions. |

Utamakan resolusi transitif dalam rentang yang sah, lalu pembaruan parent terkecil yang aman.
Khusus minimatch, uji graph tanpa override lama di checkout terisolasi. Bila masih perlu,
batasi override ke jalur yang terbukti, catat advisory dan syarat pencabutan di
`pnpm-workspace.yaml`. Jangan memaksa major transitif hanya karena nomor versinya lebih tinggi.
Jika parent terkunci dan tidak ada kandidat aman, dokumentasikan konflik dan blokir integrasi
yang gagal audit. Keputusan standar workspace terpisah dari perubahan di repo ini.

## Kandidat dan batas

Snapshot 31 Desember hanya titik awal. Periksa ulang metadata registry saat eksekusi.

- Evaluasi commitlint CLI/config 21.3.0, Vitest/coverage 5.1.2 dan pasangan
  typescript-eslint/parser 8.79.0 secara terpisah. Jalankan commitlint pada contoh
  pesan sah dan tidak sah, bandingkan cakupan tanpa menurunkan batas, lalu lint plugin.
- Cari rilis dalam lini Node types 24, TypeScript 6 yang sesuai kebijakan minor,
  ESLint 9 dan plugin Obsidian 0.4.x. Periksa rumdl 0.x secara eksplisit karena rilis
  minor dapat mengubah perilaku. Uji Sass, Stylelint dan konfigurasi SCSS bersama.
- Pertahankan pin standar di `conformance/standard.test.mjs`, versi minimum di manifest,
  serta state 6.5.0 dan view 6.38.6 selama kontrak tersebut berlaku. Perbedaan antara
  metadata paket dan lockfile harus dijelaskan sebelum menerima perubahan CM6.
  Jangan mengubah tes conformance agar kandidat lolos.

Alternatif pembaruan massal memperbesar ruang regresi. Audit produksi saja melewatkan
seluruh temuan baseline. Tidak ada kebutuhan dependency runtime baru atau ADR untuk
pembaruan yang tetap dalam kontrak. Perubahan kontrak memerlukan keputusan tersendiri.

## Verifikasi dan pemulihan

- Untuk setiap kelompok jalankan `pnpm run check`. Di checkout hasil akhir ulangi
  `pnpm install --frozen-lockfile`, `pnpm audit --json`, `pnpm audit --prod --json`,
  `pnpm audit --audit-level high`, `pnpm outdated --json` dan `pnpm run verify`.
  Simpan exit code tiap perintah. Keluaran outdated perlu diklasifikasi, bukan syarat nol.
- Uji workflow dengan laporan bersih, advisory high dan kegagalan registry. Dua kasus
  terakhir menggagalkan pemeriksaan dengan alasan berbeda. Pertahankan izin minimum,
  pin SHA Actions dan aturan instalasi. Target nol semua severity tetap dilacak.
- Untuk perubahan editor bandingkan desktop minimum dan target, Android/iOS serta popout
  pada vault uji. Periksa startup, IME, undo, selection, fold dan toolbar. Jangan
  menggabungkan perubahan editor tanpa bukti native. Rollback mengembalikan manifest
  dependensi, konfigurasi dan lockfile kelompok terkait bersama, lalu ulangi audit.
- Analisis versi dan desain CI dapat berjalan paralel. Hanya satu penulis lockfile.
  Remediasi keamanan mendahului integrasi produk. Jadwal harian dan pemilik tindak lanjut mengikuti DH-06.
