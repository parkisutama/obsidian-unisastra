# Project skill routing

Start with [univeritas-route](univeritas-route/SKILL.md) for the stage, prompt cue, method and expected result.
Read one matching method. Use the [decision prompts](univeritas-route/references/gates.md) for a gate.
The [catalog](CATALOG.md) is a lookup index. The local file paths work in an independent plugin checkout.

## Prompt hooks

Use ordinary language or paste one of these instructions into a new session.
A host that reads `AGENTS.md` can follow the route directly. Otherwise start with
`Baca skills/univeritas-route/SKILL.md dan gunakan rute yang sesuai.`

- `Saya punya ide fitur Unitie. Uji masalahnya dulu, jangan implementasi.` Start with 1, then 2 as needed.
- `Siapkan G1 untuk PRD ini. Apa bukti yang kurang?` Draft the record and leave the decision to its owner.
- `Perbaiki regresi popout Unimian. Reproduksi dulu, lalu jalankan tes terkait.` Start at 1T.
- `Review saja diff Unisastra, jangan ubah file.` Stay at 9, even if the diff includes release changes.
- `Lanjutkan Unistoria dari handoff terakhir. Jawab singkat.` Resume at the first evidence gap.

These prompts guide the agent. They install no shell hook and grant no additional permissions.

## Task lookup

| Task | Start here |
| --- | --- |
| Work with notes, properties, callouts, embeds, wikilinks | [Obsidian Markdown](obsidian-skills/obsidian-markdown/SKILL.md) |
| Create or edit a `.base` file, view, filter, or formula | [Obsidian Bases](obsidian-skills/obsidian-bases/SKILL.md) |
| Create or edit a `.canvas` file | [JSON Canvas](obsidian-skills/json-canvas/SKILL.md) |
| Drive a running Obsidian app, reload a plugin, capture errors | [Obsidian CLI](obsidian-skills/obsidian-cli/SKILL.md) |
| Sync or publish a vault from a server or CI | [Obsidian Headless](obsidian-skills/obsidian-headless/SKILL.md) |
| Extract clean Markdown from a web page | [Defuddle](obsidian-skills/defuddle/SKILL.md) |
| Render Markdown from templates and data | [Knap](obsidian-skills/knap/SKILL.md) |
| Write portable Markdown for several renderers | [Markdown writing portability](markdown-writing-portability/SKILL.md) |
| Keep a code change small and complete | [Ponytail](ponytail/ponytail/SKILL.md) |
| Define behavior and acceptance criteria | [Spec-driven development](agent-skills/spec-driven-development/SKILL.md) |
| Plan tasks or split a larger change | [Plan location](univeritas-route/SKILL.md#plan-location) then [writing-plans](superpowers/writing-plans/SKILL.md) |
| Implement a testable vertical slice | [Incremental implementation](agent-skills/incremental-implementation/SKILL.md) |
| Resume work or reduce context size | [Context engineering](agent-skills/context-engineering/SKILL.md) |
| Diagnose a bug or failed check | [Systematic debugging](superpowers/systematic-debugging/SKILL.md), [Debugging and error recovery](agent-skills/debugging-and-error-recovery/SKILL.md) |
| Write a regression test when needed | [Test-driven development](superpowers/test-driven-development/SKILL.md) |
| Review a diff | [Code review and quality](agent-skills/code-review-and-quality/SKILL.md), [Ponytail review](ponytail/ponytail-review/SKILL.md) |
| Verify evidence before marking work done | [Verification before completion](superpowers/verification-before-completion/SKILL.md) |
| Prepare a release | [Shipping and launch](agent-skills/shipping-and-launch/SKILL.md), [Git workflow and versioning](agent-skills/git-workflow-and-versioning/SKILL.md) |
| Harden an input handler or a session flow | [Security and hardening](agent-skills/security-and-hardening/SKILL.md) |
| Audit accessibility of a view | [Accessibility engineering](agent-skills/accessibility-engineering/SKILL.md) |
| Record a decision or check documentation drift | [Documentation and ADRs](agent-skills/documentation-and-adrs/SKILL.md) |
| Use terse chat on explicit request | [Caveman](caveman/caveman/SKILL.md), with [ultracave](caveman/ultracave/SKILL.md) and [megacave](caveman/megacave/SKILL.md) for their requested modes |

Use the project routes in `AGENTS.md` for work records, SPEC, decisions, and review if a skill
suggests a different path. Apply only the steps relevant to the current task. Keep full technical
detail in committed documentation, decisions, work records, and review comments. Hooks, host
plugins, proxies, telemetry, and auto-dispatch are outside this setup.

Some upstream skills belong to a companion product: the `caveman-*` management and setup skills
need Caveman Cloud, `browser-testing-with-devtools` needs the Chrome DevTools MCP server, and
`subagent-driven-development` needs a subagent tool. They are kept for completeness; say so if the
environment lacks what a skill requires instead of pretending it ran.

## Sources and updates

[sources.json](sources.json) records the repository, the upstream path, the commit the snapshot
came from, and the exact Git blob of every imported file. Two tools in the Obsidian Univeritas
repository own this directory (`templates/tools/` there):

```bash
# From the repository root.
node templates/tools/refresh-skills.mjs            # fetch upstream default branches and update skills/
node templates/tools/refresh-skills.mjs --dry-run  # show the incoming diff without writing
node templates/tools/refresh-skills.mjs --catalog  # rebuild CATALOG.md offline
node templates/tools/refresh-skills.mjs --check    # offline: files, manifest, and CATALOG.md agree
node templates/tools/refresh-skills.mjs --outdated # online: which packages moved upstream

node templates/tools/apply-skills.mjs --dry-run    # what would change in each plugin checkout
node templates/tools/apply-skills.mjs              # copy skills/ into every sibling obsidian-* checkout
```

`refresh-skills.mjs` writes `sources.json` and `CATALOG.md`; do not edit either by hand. It never
touches `markdown-writing-portability/`, which is maintained here. Its [provenance](markdown-writing-portability/provenance.json) distinguishes the original source hashes from the adapted files. Review changes before updating the local hashes. The offline check verifies those files and the MIT notice.

`apply-skills.mjs` mirrors this directory into `<plugin>/skills/`, removes files the catalog no
longer has, and makes sure the target's `.rumdl.toml` and `biome.jsonc` skip the vendored snapshot.
Each plugin is still its own repository: review the diff there and commit it. Both tools run from
the Obsidian Univeritas repository root.

| Package | Local terms | Upstream | Skills |
| --- | --- | --- | --- |
| Obsidian Skills | [MIT](obsidian-skills/LICENSE) | [obsidianmd/obsidian-skills](https://github.com/obsidianmd/obsidian-skills) | 7 |
| Ponytail | [MIT](ponytail/LICENSE) | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | 7 |
| Addy Osmani Agent Skills | [MIT](agent-skills/LICENSE) | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 26 |
| Caveman | [Apache 2.0](caveman/LICENSE), [NOTICE](caveman/NOTICE) | [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 22 |
| Superpowers | [MIT](superpowers/LICENSE) | [obra/superpowers](https://github.com/obra/superpowers) | 15 |
| Markdown writing portability | [MIT](markdown-writing-portability/LICENSE) | Local adaptation with recorded provenance | 1 |

Reference files, scripts, and host metadata that live inside a skill folder are copied with it.
Packaging files that upstream keeps beside the skill folders, such as Caveman's `registry.json` and
generated packs, are not vendored. A few upstream skills link to files outside their skill folder
(for example `../../agents/` in the agent-skills package); those links do not resolve in this
snapshot and the skill text around them still applies.
