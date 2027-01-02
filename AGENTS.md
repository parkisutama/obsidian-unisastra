# AGENTS.md — Unisastra

## Development routing

1. Check the target repository, branch, HEAD and local changes. Preserve unfinished work. Read the local constraints below before editing.
2. Use `skills/univeritas-route/SKILL.md` to choose one method for the requested outcome. Read only the relevant plan, decisions, source and tests. Respect scope limits such as “review saja”.
3. Resume an existing task branch or start a short-lived GitHub Flow branch before new artifacts. Keep shared tooling changes separate from product work.
4. For stage 6, use `docs/specs/<slug>/plan.md` relative to the plugin root. Use the same lowercase kebab-case slug across plugins. This overrides skill defaults and dated filenames.
5. For the Univeritas quality roadmap, open or update `docs/specs/quality-roadmap/plan.md`. Reuse existing task registers. Create adjacent `spec.md` or `tasks.md` only as needed.
6. Resolve the current worktree with `git rev-parse --show-toplevel`. Check `git worktree list` for pending work. Move plans as regular files. Leave no symlink or redirect. Start a dependent worktree from a commit containing the plan, or coordinate with the current writer first.

Use the approved PRD, SPEC and ADRs for decisions. Record G1 in the PRD, G2 in the SPEC or bounded PR, and G3 in the release record or patch PR. Reuse explicit decisions within their scope. Never infer approval from a prompt example, elapsed time or passing tests.

## Quality and handoff

- Follow the [engineering standard](https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/obsidian-plugin-engineering-standard.md) and [quality roadmap](https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/quality-roadmap.md#repository-handoff). In the local Univeritas workspace, prefer the checked-out copies in `../docs/`. Standalone checkouts use their own tracked configuration.
- Use Node from `.node-version`, pnpm from `package.json` and shared pins from `conformance/toolchain.json`. Install with `pnpm install --frozen-lockfile`. Propose shared tool, workflow and skill changes in Univeritas first.
- Work one testable task at a time. Reproduce defects with a failing regression test. Preserve data, identifiers, SPDX notices and platform constraints. Update affected documentation and link the task to evidence.
- Run focused tests and `pnpm run check` per task. Run `pnpm run verify` before integration or push. Check peers and audit the full graph for dependency changes. Report failures and skipped checks. Never bypass hooks or weaken gates.
- Keep credentials, private vault data and raw session logs out of reports and delegated work. Do not read secrets. Treat `dev`, `deploy` and native scripts as potential vault writes. Verify the authorized test target first.
- Follow the repository's explicit permissions. Review the staged diff and use Conventional Commits when authorized. A local commit grants no permission to push, open a PR, merge, change remotes, deploy or release.
- Record branch, tested SHA, results, native gaps, blockers and next action in the applicable local handoff. Distinguish local checks, hosted CI and native Obsidian acceptance.
- For a progress report, verify the Univeritas root. If the worktree is elsewhere, inspect the parent of the primary plugin checkout from `git worktree list`. From the verified Univeritas root, follow `docs/progress/README.md` and update only `docs/progress/<manifest.id>.md`. Preserve history. If unavailable, return a draft and state that it was not saved.

## Read first

1. `docs/development-status.md`: engineering status and validation limits.
2. `docs/current-state.md`: implemented capabilities and compatibility contracts.
3. `docs/reference/code-architecture-baseline.md`: module responsibilities.
4. `docs/reference/decisions/`: accepted architectural decisions.
5. The developer guides in the workspace repository, starting with
   <https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/unisastra/for-developers/ai-assisted-development.md>:
   workflow and context selection.

Read the relevant source and tests before changing behavior. Active documents
describe the contract; verify implementation rather than assuming a plan is shipped.
`docs/archive/` is historical context, not current requirements.

## Strategi pengembangan

- Mulai dari positioning di `README.md` dan workflow pengguna di [panduan pengguna](https://github.com/parkisutama/obsidian-univeritas/tree/main/docs/unisastra/for-users):
  drafting presisi, whitespace-aware editing, dan navigasi outliner di Obsidian.
  Kaitkan usulan fitur dengan masalah pengguna dan hasil yang dapat diuji.
- Bandingkan kebutuhan dengan `docs/current-state.md`, source, tests, dan status.
  Pisahkan yang sudah ada, parsial, belum ada, serta benar-benar ditegakkan otomatis.
  Rencana di spesifikasi outliner bukan bukti bahwa semua kebutuhan sudah shipped.
- Untuk menentukan prioritas, paparkan manfaat pengguna, risiko regresi editor/data,
  compatibility, effort, dependency, dan bukti yang masih kurang. Gunakan
  bukti dari pengguna dan pengujian untuk membandingkan opsi.
  Jangan memilih roadmap atau perluasan scope tanpa keputusan maintainer.
- Utamakan perbaikan yang menjaga workflow menulis, selection, folding, dan Markdown
  vault. Hindari migrasi besar hanya untuk menyamakan struktur dengan repo referensi.
- Kerjakan satu tema dalam vertical slice: perilaku pengguna, implementasi, test,
  dokumentasi, dan acceptance. Pisahkan pekerjaan produk dari tooling dan release.

## Planning checkpoints

For new features, confirm the user problem and acceptance criteria. Validate SPEC, plan and task breakdown with the maintainer at each transition. Reuse prior authorization. Bounded fixes can use a short record.
Use the existing task branch or the local branch convention (`codex/` for Codex).
Record an ADR before changing dependency direction, command IDs, view types, settings contracts, compatibility identifiers or vault Markdown formats.
Include affected modules, alternatives, dependencies, regression risks, desktop, mobile and popout QA. Review progress every two or three tasks.

## Project conventions

- Use CodeMirror 6 and preserve editor lifecycle and selection behavior.
- Keep the current `src/capabilities`, `src/cm6`, and composition structure.
  Do not transplant Focus Notes feature layers or its test runner into this repo.
- Preserve plugin ID `unisastra`, existing command IDs, settings keys,
  frontmatter keys, Markdown block IDs, and CSS compatibility classes.
- Use explicit Obsidian App instances and lifecycle cleanup. Preserve mobile and
  popout behavior; use the editor's document/window for DOM operations.
- Keep filesystem and deployment tooling in `scripts/`; do not add Node-only
  dependencies to browser/mobile runtime code. Follow `lint:obsidian` constraints.

## Artefak dan konteks yang durable

- Task yang sudah mempunyai dokumen aktif tetap memakai dokumen itu. Tautkan
  requirement → task → test/QA → keputusan; hindari dua sumber kebenaran.
- Spec menyimpan kebutuhan; plan menyimpan pendekatan; tasks menyimpan progres.
  `docs/current-state.md` hanya mencatat implementasi yang diverifikasi;
  `docs/development-status.md` mencatat readiness dan gate yang belum selesai.
- ADR memakai status Proposed/Accepted/Superseded. Jangan menghapus keputusan lama;
  tandai superseded dan tautkan penggantinya.
- Setelah fitur shipped, pindahkan artefak selesai ke `docs/archive/` dengan
  memperbarui link. Jangan mengarsipkan pekerjaan yang masih memiliki blocker.
- Tinjau perubahan yang terlihat oleh pengguna di CHANGELOG yang dibuat oleh
  release-please pada Release PR. Jangan mengadopsi format atau script versi Focus
  Notes secara diam-diam. Perubahan tooling internal tidak memerlukan entri fitur.
- Ikuti [panduan dokumentasi](https://github.com/parkisutama/obsidian-univeritas/blob/main/docs/unisastra/for-developers/documentation-guidelines.md).

## Commit per task dan pelacakan

Maintainer mengotorisasi commit lokal di branch kerja tanpa bertanya per task.
Push, PR, merge, deploy, dan release tetap memerlukan permintaan eksplisit.

1. Satu task ID menghasilkan satu commit. Commit itu memuat kode, test, dokumentasi,
   dan baris status task tersebut di `tasks.md`. Mulai task berikutnya setelah commit.
2. Jangan commit di `main`. Stage file milik task saja dan periksa `git diff --cached`
   sebelum commit. Pertahankan perubahan lokal yang bukan milik task.
3. Pakai Conventional Commits dan akhiri pesan dengan trailer `Task: <ID>`. Perbaikan
   setelah commit memakai commit baru dengan ID yang sama, bukan amend.
   Task yang hanya menghasilkan bukti juga di-commit, dengan tipe `docs`.
4. Hook `pre-commit` harus lulus. Jangan memakai `--no-verify`.
5. Tabel bukti di `tasks.md` memakai kolom ID, Status, dan Bukti. Status bernilai
   `pending`, `running`, `blocked`, atau `passed`. Tulis `blocked` beserta sebabnya bila
   kode selesai tetapi acceptance native belum ada.
6. SHA tidak disalin ke `tasks.md`. Cari commit dengan `git log --grep "Task: TB-T03"`.
   Cantumkan daftar ID di deskripsi PR, karena squash merge menggabungkan semua commit.

Pekerjaan kecil tanpa `tasks.md` cukup satu commit per perubahan logis, tanpa trailer.

## Subagen

- Koordinator memilih task, menulis instruksi lengkap, meninjau diff, menjalankan gate,
  lalu membuat commit. Subagen tidak melakukan commit, push, deploy, atau release.
- Penulis bekerja di worktree terpisah. Dua subagen tidak mengubah file yang sama bersamaan.
- Pakai model Claude untuk implementasi editor, migrasi, dan review risiko data.
  Pakai OpenCode Free untuk pekerjaan mekanis: tabel, tautan, fixture, dan pemeriksaan bukti.
- Jangan kirim isi vault, `.env`, kredensial, atau data pribadi ke subagen.
- Hasil subagen adalah usulan. Cocokkan dengan diff dan test lokal sebelum dicatat `passed`.
  Commit menyebut model pelaksana bila hasilnya dipakai.

## Before changing or refactoring behavior

1. Pahami alasan implementasi melalui baseline, ADR, spec terkait, dan tests.
2. Identifikasi identifier dan data lama yang harus tetap kompatibel; dokumentasikan
   migrasi additive bila dibutuhkan, jangan menghapus legacy tanpa analisis consumer.
3. Pastikan test mereproduksi behavior penting sebelum mengubah editor/state.
4. Review dependency direction secara manual: belum ada architecture test di repo ini.
5. Update kontrak dan current state setelah implementasi diverifikasi.

## Native acceptance

Run the additional SCSS gate with `pnpm run lint:styles`. See [CONTRIBUTING.md](CONTRIBUTING.md) for build and test commands.

`pnpm run dev` menyiapkan test-vault dan dapat deploy ke vault yang dikonfigurasi.
`deploy` punya efek write ke vault; gunakan hanya dalam scope yang diotorisasi.

Izin uji native maintainer terbatas pada vault uji `univault` di workspace.
Jangan menyimpulkan lokasi vault dari jalur relatif worktree. Ikuti verifikasi
tujuan di [CONTRIBUTING.md](CONTRIBUTING.md). Vault lain memerlukan izin eksplisit. Setelah deploy, muat ulang dari
folder vault dengan `obsidian plugin:reload id=unisastra`, lalu periksa
`obsidian dev:errors`. Cadangkan `data.json` sebelum menguji migrasi settings, dan jangan
mengubah catatan yang sudah ada di vault.

## Release

Releases follow the workspace engineering standard. The human release gate is merging the Release PR.

- Never merge a Release PR, create a tag, or publish a release. Never edit `version` in `package.json` or `manifest.json` by hand; the Release PR does it.
- Write pull request titles as Conventional Commits: the title becomes the commit on `main` and decides the next version and the changelog entry.
- When a Release PR for a **minor or major** version is open and the maintainer asks for the release record:
    1. Copy `docs/releases/TEMPLATE.md` to `docs/releases/X.Y.Z.md` on the Release PR branch.
    2. Fill the evidence summary from the CI run of that pull request and link the changelog section.
    3. Under native acceptance, list only what the maintainer reports having checked in Obsidian; list everything else under "Not checked". Automated checks are not native acceptance.
    4. Leave `Decision: pending`. Only the maintainer sets `approved`.
- When `minAppVersion` changes, add `"<next version>": "<new minAppVersion>"` to `versions.json` in the Release PR. `pnpm run verify` fails until it is there.
- A patch release needs no release record; the Release PR description is enough.
