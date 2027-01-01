---
title: Embeds Reference
created: 2026-09-23T22:23
modified: 2026-09-23T22:34
---

# Embeds Reference

Read this file when you need the full embed syntax or the portable
alternative for each embed type before export.

All `![[...]]` embed syntax is Obsidian-only. The table below maps
each variant to its portable replacement.

---

## Embed Decision Table

| Obsidian Syntax | Portable Replacement | Notes |
| --- | --- | --- |
| `![[Note Name]]` | `[Note Name](note-name.md)` | Full note embed → plain link |
| `![[Note Name#Heading]]` | `[Note Name § Heading](note-name.md#heading)` | Section embed → anchor link |
| `![[Note Name#^block-id]]` | Restructure content | Block IDs have no portable equivalent |
| `![[image.png]]` | `![alt text](image.png)` | Standard CommonMark image |
| `![[image.png\|300]]` | `<img src="image.png" width="300" alt="">` | Width-only: use HTML inline |
| `![[image.png\|640x480]]` | `<img src="image.png" width="640" height="480" alt="">` | Width×height: use HTML inline |
| `![[audio.mp3]]` | `<audio src="audio.mp3" controls></audio>` | No Markdown standard for audio |
| `![[document.pdf]]` | `[document.pdf](document.pdf)` | Plain download link |
| `![[document.pdf#page=3]]` | `[document.pdf](document.pdf)` + note "(see p. 3)" | Page anchor is Obsidian-only |
| `![[document.pdf#height=400]]` | `[document.pdf](document.pdf)` | Height parameter is Obsidian-only |
| `![[Note#^list-id]]` | Restructure or copy content inline | List block embed has no equivalent |

> **Note on `<img>` HTML inline:** Hugo requires
> `markup.goldmark.renderer.unsafe: true` to render inline HTML.
> For Hugo targets without that config, link to the image file instead.

---

## Obsidian Embed Syntax Reference

Included here for completeness when working in Obsidian-only context.

### Note Embeds

```markdown
![[Note Name]]
![[Note Name#Heading]]
![[Note Name#^block-id]]
```

### Image Embeds

```markdown
![[image.png]]
![[image.png|640x480]]    Width x Height
![[image.png|300]]        Width only (maintains aspect ratio)
```

### External Images

Standard CommonMark — portable across all platforms:

```markdown
![Alt text](https://example.com/image.png)
```

Obsidian also supports a non-standard width modifier on external images
(`![Alt text|300](url)`) — this is Obsidian-only and should not be used
in portable files.

### Audio Embeds

```markdown
![[audio.mp3]]
![[audio.ogg]]
```

### PDF Embeds

```markdown
![[document.pdf]]
![[document.pdf#page=3]]
![[document.pdf#height=400]]
```

### List Block Embeds

```markdown
![[Note#^list-id]]
```

Where the list in the source note has a block ID:

```markdown
- Item 1
- Item 2
- Item 3

^list-id
```

### Search Result Embeds

````markdown
```query
tag:#project status:done
```
````

Search embeds render only inside Obsidian. The `query` code block will
appear as a plain code block in all other renderers — not harmful,
but not useful outside the vault.
