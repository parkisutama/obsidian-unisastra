---
title: "Release X.Y.Z"
created: "YYYY-MM-DDTHH:mm:ss+07:00"
tags:
  - release
status: draft
authority: record
owner: "Parkis Utama"
---

# Release X.Y.Z

Copy this file to `docs/releases/X.Y.Z.md` in the Release PR of a minor or major release.
A patch release uses the Release PR description instead.
The name has no `v` prefix, the same as the tag.

## Public release notes

Use this outline for every release, including patches. Edit the new section of
`CHANGELOG.md` in the Release PR. Keep the generated version, date and comparison link.
Check the resulting GitHub release body against that section. Keep the gate record private to the review process.
Replace every bracketed instruction, omit empty headings and lead with any action needed before upgrading.

```markdown
## [X.Y.Z](https://github.com/OWNER/REPO/compare/PREVIOUS...X.Y.Z) (YYYY-MM-DD)

[One sentence on the main benefit. Include minimum Obsidian version and platform changes when relevant.]

### Breaking changes

- [Who is affected, what changes and how to migrate or recover.]

### What's new

- [What users can now do and where to find it.]

### Improvements

- [What feels or behaves differently, with an example when useful.]

### Bug fixes

- [What used to fail, under which conditions and what now works.]

### Security

- [Impact, affected versions, update guidance and published advisory.]

### Known issues

- [Remaining limitation, workaround and tracking issue.]

### Contributors

- [Credit contributors by public handle and link the relevant PR.]
```

For a first release link the heading to the tag instead of a comparison.
Use separate Deprecated and Removed headings for lifecycle changes.
Group platform-specific changes under their feature with Desktop or Mobile labels.
Keep internal build details and raw commit lists out of the public summary.

## Release Gate

Keep the latest decision here; move earlier decisions to the change history.

- **Gate:** G3
- **Decision:** pending
- **Decision owner:** Parkis Utama
- **Date:** YYYY-MM-DD
- **Subject:** X.Y.Z at _commit_
- **Rationale:** _complete at decision_
- **Conditions:** none
- **Evidence gaps accepted:** none
- **Next review trigger:** none

`pending` means no decision yet. Allowed outcomes: `approved`, `revise`, `postpone`, `withdrawn`.
Only the decision owner sets a decision other than `pending`.

## Release

- **Version and tag:** X.Y.Z
- **Changelog:** _link to the section in CHANGELOG.md_
- **Scope:** _features, fixes, or specifications included_

## Evidence summary

| Evidence | Result | Where |
| --- | --- | --- |
| `pnpm run verify` in CI | _pass or fail_ | _link to the workflow run_ |
| Full dependency audit | _result_ | _link_ |
| Native acceptance | _what was checked_ | _notes below_ |

## Native acceptance

State what was checked inside Obsidian, and what was not.

- **Obsidian version and platform:** _for example 1.14.4, Windows desktop_
- **Checked:** _scenarios_
- **Not checked:** _scenarios, including mobile and popout windows when they apply_

## Known limitations

none

## Migration and rollback

none

## Artifacts and provenance

- `main.js`, `manifest.json`, `styles.css`, and the plugin zip attached to the GitHub release.
- Build provenance attestation: _link_

## Change history

| Date | Change | Decision |
| --- | --- | --- |
| YYYY-MM-DD | Release candidate prepared | pending |
