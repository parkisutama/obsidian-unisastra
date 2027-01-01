---
title: Callouts Reference
created: 2026-09-23T22:23
modified: 2026-09-23T22:35
---

# Callouts Reference

Read this file when you need the full callout type list, alias table,
or to determine the closest GFM Alert equivalent for an Obsidian-only type.

---

## GFM Alert Types (Portable — Use These)

These five types are defined in the GitHub Flavored Markdown Alerts spec
and render correctly across all 7 target platforms:

| Type | Usage |
| --- | --- |
| `> [!NOTE]` | Neutral supplemental information |
| `> [!TIP]` | Helpful advice or best practice |
| `> [!IMPORTANT]` | Information the reader must not overlook |
| `> [!WARNING]` | Potential risk or unintended consequence |
| `> [!CAUTION]` | Negative outcome or destructive action warning |

```markdown
> [!NOTE]
> Supplemental information the reader should be aware of.

> [!WARNING] Custom Title
> Callouts support custom titles on the same line as the type.
```

---

## Obsidian-Only Callout Types (Non-Portable)

All types below are Obsidian-specific. When converting to portable Markdown,
replace each with the nearest GFM Alert equivalent shown in the table.

| Obsidian Type | Aliases | Replace With |
| --- | --- | --- |
| `note` | — | `NOTE` |
| `abstract` | `summary`, `tldr` | `NOTE` |
| `info` | — | `NOTE` |
| `todo` | — | `NOTE` |
| `tip` | `hint`, `important` | `TIP` |
| `success` | `check`, `done` | `NOTE` |
| `question` | `help`, `faq` | `NOTE` |
| `warning` | `caution`, `attention` | `WARNING` |
| `failure` | `fail`, `missing` | `CAUTION` |
| `danger` | `error` | `CAUTION` |
| `bug` | — | `CAUTION` |
| `example` | — | `NOTE` |
| `quote` | `cite` | Standard `> blockquote` |

> Semantic loss is unavoidable when replacing Obsidian types with GFM Alerts —
> a `bug` callout and a `success` callout both become `NOTE`. If semantic
> distinction matters, append it to the custom title:
> `> [!CAUTION] Known Bug` or `> [!NOTE] Result: Success`.

---

## Obsidian-Only Callout Features (Non-Portable)

### Foldable Callouts

```markdown
> [!note]- Collapsed by default
> Hidden until the reader expands it.

> [!note]+ Expanded by default
> Visible but collapsible.
```

The `-` and `+` modifiers are Obsidian-only. In GFM Alerts, the title line
is always visible and content is always expanded. Remove the modifier when
converting to portable format — the content becomes permanently visible.

### Nested Callouts

```markdown
> [!question] Outer callout
> > [!note] Inner callout
> > Nested content
```

Nesting is Obsidian-specific. GFM Alerts do not support nesting.
When converting: flatten nested callouts into sequential blocks,
or restructure the content hierarchy using headings.

### Custom CSS Callouts

```css
.callout[data-callout="custom-type"] {
  --callout-color: 255, 0, 0;
  --callout-icon: lucide-alert-circle;
}
```

Custom types defined via CSS exist only in that Obsidian vault's theme.
Replace with the nearest standard GFM Alert before export.
