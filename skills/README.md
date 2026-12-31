# Project skill routing

These 12 local skills are a selected subset of the four requested packages. Open the linked `SKILL.md` when its method fits the task. Read the supporting references needed for that task. Agents can follow these links in a source checkout with no skill-specific host integration.

| Task | Start here |
| --- | --- |
| Keep a code change small and complete | [Ponytail](ponytail/ponytail/SKILL.md) |
| Define behavior and acceptance criteria | [Spec-driven development](agent-skills/spec-driven-development/SKILL.md) |
| Plan tasks or split a larger change | [Planning and task breakdown](agent-skills/planning-and-task-breakdown/SKILL.md) |
| Implement a testable vertical slice | [Incremental implementation](agent-skills/incremental-implementation/SKILL.md) |
| Resume work or reduce context size | [Context engineering](agent-skills/context-engineering/SKILL.md) |
| Diagnose a bug or failed check | [Systematic debugging](superpowers/systematic-debugging/SKILL.md) |
| Write a regression test when needed | [Test-driven development](superpowers/test-driven-development/SKILL.md) |
| Review a diff | [Code review and quality](agent-skills/code-review-and-quality/SKILL.md) |
| Verify evidence before marking work done | [Verification before completion](superpowers/verification-before-completion/SKILL.md) |
| Use terse chat on explicit request | [Caveman](caveman/caveman/SKILL.md), with [ultracave](caveman/ultracave/SKILL.md) and [megacave](caveman/megacave/SKILL.md) for their requested modes |

Use the [project routes](../AGENTS.md) for work records, SPEC, decisions, and review if a skill suggests a different path. Apply only the steps relevant to the current task. Keep full technical detail in committed documentation, decisions, work records, and review comments. Superpowers here supplies individual methods. Hooks, host plugins, proxies, telemetry, and auto-dispatch are outside this setup.

## Sources and updates

The [source manifest](sources.json) records the repository, upstream path, source ref at fetch, and exact Git blob for each imported file. Review the diff and referenced assets before refreshing a snapshot. Keep the manifest, affected routes, and license files in sync. Record the update in the task checkpoint and use an ADR if the project policy changes.

| Package | Local terms | Upstream |
| --- | --- | --- |
| Ponytail | [MIT](ponytail/LICENSE) | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) |
| Addy Osmani Agent Skills | [MIT](agent-skills/LICENSE) | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) |
| Caveman | [Apache 2.0](caveman/LICENSE) and [NOTICE](caveman/NOTICE) | [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) |
| Superpowers | [MIT](superpowers/LICENSE) | [obra/superpowers](https://github.com/obra/superpowers) |

Some upstream instructions refer to companion methods shipped with a larger package. Use the local route where it exists and the project workflow otherwise. The checkout's `.agents/` directory is read-only, so this setup uses the tracked `skills/` catalog and explicit links rather than host-managed paths.
