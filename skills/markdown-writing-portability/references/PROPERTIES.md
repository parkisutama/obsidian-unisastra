---
title: Properties (Frontmatter) Reference
created: 2026-09-23T22:23
modified: 2026-09-23T22:34
---

# Properties (Frontmatter) Reference

Read this file when you need the full list of YAML property types,
Obsidian-specific property keys, or guidance on what survives export.

> **Scope.** Examples use a vault with minute precision and local time.
> Follow the target vault's conventions for notes. Repository documentation
> follows its own profile, including timestamps with offsets in Univeritas.

---

## Minimum Required Frontmatter (Portable)

Every document MUST include at minimum:

```yaml
---
title: Document Title
created: 2026-03-05T14:30
modified: 2026-03-05T14:30
tags:
  - tag1
  - tag2
---
```

---

## YAML Property Types

All standard YAML types parse correctly across all 7 target platforms.
These are safe to use in portable files:

| Type | Example | Notes |
| --- | --- | --- |
| Text | `title: My Title` | Plain string |
| Number | `rating: 4.5` | Integer or float |
| Checkbox | `completed: true` | Boolean `true` / `false` |
| Date | `date: 2024-01-15` | ISO 8601 date only |
| Date & Time | `due: 2024-01-15T14:30` | ISO 8601 without seconds |
| List (inline) | `tags: [one, two]` | YAML flow sequence |
| List (block) | `tags:\n  - one\n  - two` | YAML block sequence — preferred |

> ALWAYS use block sequence style for `tags` — it produces cleaner diffs
> and is easier to edit than inline flow syntax.

---

## Default Obsidian Property Keys

These keys have special meaning in Obsidian but are valid YAML
and ignored gracefully by other parsers:

| Key | Purpose in Obsidian | Portable? |
| --- | --- | --- |
| `tags` | Searchable labels, graph view | ✅ Universal |
| `aliases` | Alternative names for link suggestions | ✅ Safe (ignored elsewhere) |
| `cssclasses` | CSS classes applied to the note view | ✅ Safe (ignored elsewhere) |

`aliases` and `cssclasses` are Obsidian-specific but non-breaking — they
survive export as inert metadata. Use them freely in Obsidian-only files
and leave them in portable files unless a target tool explicitly conflicts.

---

## Non-Portable Property Patterns

### Wikilink Values

```yaml
# Obsidian-only — renders as literal string outside Obsidian
related: "[[Other Note]]"
```

NEVER use wikilink syntax as a YAML value in portable files.
Use plain text, a relative path, or omit the field:

```yaml
# Portable alternatives
related: Other Note
related: other-note.md
```

### Obsidian-Only Timestamp Format

Obsidian's default UI writes timestamps as `2024-01-15T14:30:00`
(with seconds). The Obsidian Linter `yaml-timestamp` rule normalizes
these to `YYYY-MM-DDTHH:mm` (without seconds). Use this format only where the vault requires it.

---

## Tag Syntax Rules

Tags follow these rules whether in frontmatter or inline (inline is
non-portable — always use frontmatter):

- Valid characters: letters (any language), numbers, `_`, `-`, `/`
- Numbers CANNOT be the first character
- `/` creates nested tag hierarchy: `project/active`

```yaml
tags:
  - project
  - project/active
  - tag-with-dashes
  - tag_with_underscores
```
