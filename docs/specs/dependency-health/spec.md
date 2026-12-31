# Kesehatan dependensi dan keamanan

SPECIFY 01 disetujui maintainer pada 31 Desember 2026 sebagai dasar [PLAN](plan.md). Keputusan lanjutan tercatat dalam PLAN.
Melanjutkan [SEC-H01 dan SEC-H05](../security-hardening/spec.md).
Tujuannya menjaga versi stabil terbaru yang kompatibel tanpa merusak editor atau melonggarkan CI.

## Bukti awal

Pada 31 Desember 2026, pnpm 12.10.1 di Node 26.15.1 melaporkan 22 dependensi langsung
tertinggal. Audit penuh menemukan 1 critical, 4 high, 7 moderate dan 3 low.
`pnpm audit --audit-level high` keluar dengan kode 1. Audit produksi melaporkan nol.
Semua jalur yang ditemukan melalui devDependencies. Ini tidak mengukur keterjangkauan
kerentanan pada bundel hasil build. Verifikasi Node 24 masih diperlukan.

| Paket transitif | Batas perbaikan menurut audit saat itu |
| --- | --- |
| [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) 7.0.6 | 7.1.1 untuk mencakup ketiga temuan |
| [es-toolkit](https://github.com/advisories/GHSA-mc5p-3gj7-h877) 1.52.0 | 1.53.1 |
| [js-yaml](https://github.com/advisories/GHSA-2xrw-5p2q-h55j) 4.3.2 | 4.3.3 |
| minimatch 11.0.8 | 11.0.25 |
| semver | 6.3.2 dan 7.8.6 sesuai jalur |
| postcss-selector-parser | 7.1.8 |
| @isaacs/nonrecursive-glob-match | 1.1.11 |

Batas ini merupakan bukti historis. Keputusan versi memakai registry, advisory dan peer terbaru
saat diperiksa. Tidak ada klaim bahwa kandidat sudah lolos pengujian.

## Kebutuhan dan bukti penerimaan

- **DH-01** Pada checkout bersih, Node 24 dan pnpm yang dipatok harus dapat menjalankan
  `pnpm install --frozen-lockfile` tanpa perubahan lockfile. Catat versi lingkungan,
  `pnpm outdated --json`, `pnpm audit --json` dan `pnpm audit --prod --json`.
  Kegagalan registry dilaporkan sebagai pemeriksaan belum selesai.
- **DH-02** Prioritaskan critical dan high. Ambang CI penuh harus keluar 0 tanpa suppress,
  filter produksi atau penurunan severity. Target seluruh kategori nol. Untuk sisa temuan,
  catat advisory, jalur induk, dampak, batas perbaikan dan keputusan maintainer.
  Buktikan versi yang terpasang dengan `pnpm why`, termasuk setiap jalur minimatch.
- **DH-03** Setiap paket yang tertinggal punya versi stabil terpilih atau alasan terukur
  serta kondisi evaluasi ulang. Periksa peer, engine, umur rilis dan conformance.
  Pertahankan allowlist build dan aturan umur rilis. Evaluasi override sementara dengan
  membuktikan graph tetap aman sebelum menghapusnya.
- **DH-04** Periksa pasangan Vitest dan coverage, commitlint, TypeScript dan ESLint,
  serta Stylelint dan konfigurasi SCSS sebagai kelompok yang saling terikat.
  Pertahankan pin standar Biome, @eslint/json dan Obsidian, rentang plugin lint,
  serta @types/node lini 24 sesuai kontrak yang berlaku.
- **DH-05** Jika paket editor berubah, buktikan kompatibilitas instance CM6 state dan view
  dengan host. Uji seleksi, riwayat undo, fold dan toolbar pada versi minimum yang didukung
  serta versi target. Laporkan hasil native terpisah dari build dan conformance.
- **DH-06** Pertahankan pemeriksaan CI pada PR dan Dependabot mingguan. Usulan tambahan
  berupa audit penuh terjadwal yang tetap berjalan tanpa PR dan menampilkan kegagalan
  layanan secara eksplisit. Frekuensi dan penanggung jawab menunggu validasi.

## Batas keputusan

Rujukan ada di `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`,
`.github/dependabot.yml`, `.github/workflows/ci.yml` dan `conformance/standard.test.mjs`.
Perubahan standar lintas repo, kenaikan versi minimum Obsidian dan migrasi major yang
mengubah kontrak perlu keputusan tersendiri. Jangan mengubah versi plugin, merilis,
menjalankan perbaikan paksa atau mencampurkan fitur Journaling ke pembaruan tooling.
