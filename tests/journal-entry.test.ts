// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { resolveInsertion, resolveJournalEntry } from "../src/cm6/journal-entry";

const text = (source: string) => Text.of(source.split("\n"));
const lines = (...rows: string[]) => rows.join("\n");

/** Position just inside the first occurrence of `needle` */
function at(source: string, needle: string): number {
	const index = source.indexOf(needle);
	if (index < 0) {
		throw new Error(`missing needle ${needle}`);
	}
	return index;
}

/** The entry's exact slice at `needle`, or the rejection reason */
function entryAt(source: string, needle: string, endNeedle = needle, tabSize = 4): string {
	const doc = text(source);
	const from = at(source, needle);
	const to = endNeedle === needle ? from : at(source, endNeedle) + endNeedle.length;
	const result = resolveJournalEntry(doc, from, to, tabSize);
	return result.ok ? doc.sliceString(result.entry.from, result.entry.to) : `!${result.reason}`;
}

/** "after:<slice up to pos>", "blank:<from>-<to>" or the rejection reason */
function insertAt(source: string, pos: number, tabSize = 4): string {
	const result = resolveInsertion(text(source), pos, tabSize);
	if (!result.ok) {
		return `!${result.reason}`;
	}
	return result.kind === "after"
		? `after:${source.slice(0, result.pos)}`
		: `blank:${result.from}-${result.to}`;
}

const SPEC = lines(
	"- 08:15 Menyiapkan draf",
	"  - Periksa sumber kutipan",
	"- [ ] 08:50 Kirim draf untuk ditinjau",
	"- 09:00–09:45 Diskusi pengembangan",
	"  - Tinjau progres dan risiko",
);

describe("spec example", () => {
	it("slices each entry exactly", () => {
		expect(entryAt(SPEC, "Menyiapkan")).toBe(
			lines("- 08:15 Menyiapkan draf", "  - Periksa sumber kutipan"),
		);
		expect(entryAt(SPEC, "Periksa")).toBe(entryAt(SPEC, "Menyiapkan"));
		expect(entryAt(SPEC, "Kirim")).toBe("- [ ] 08:50 Kirim draf untuk ditinjau");
		expect(entryAt(SPEC, "Tinjau progres")).toBe(
			lines("- 09:00–09:45 Diskusi pengembangan", "  - Tinjau progres dan risiko"),
		);
	});

	it("reports the parts of a task entry with a range", () => {
		const source = "  * [/] 09:00–09:45 Diskusi ^abc";
		const doc = text(source);
		const result = resolveJournalEntry(doc, 0, 0, 4);
		if (!result.ok) {
			throw new Error(result.reason);
		}
		const { entry } = result;
		const slice = (range: { from: number; to: number }) => doc.sliceString(range.from, range.to);
		expect(entry.indent).toBe("  ");
		expect(slice(entry.marker)).toBe("*");
		expect(entry.checkbox && slice(entry.checkbox)).toBe("[/]");
		expect(entry.checkbox?.state).toBe("/");
		expect(slice(entry.time)).toBe("09:00–09:45");
		expect(entry.time.start).toEqual({ hour: 9, minute: 0 });
		expect(entry.time.end).toEqual({ hour: 9, minute: 45 });
		expect(doc.sliceString(entry.contentFrom, entry.lineTo)).toBe("Diskusi ^abc");
		expect(entry.from).toBe(0);
		expect(entry.to).toBe(source.length);
	});
});

describe("time token", () => {
	it.each([
		"- 00:00 a",
		"- 23:59 a",
		"- 23:00–01:00 crosses midnight",
		"- 08:15",
		"- 08:15 ",
		"+ 08:15 a",
		"1. 08:15 a",
		"12) 08:15 a",
		"- [x] 08:15 a",
		"-   08:15 a",
		"- 08:15 catatan 🧪 ^id-1",
	])("accepts %j", (source) => {
		expect(entryAt(source, source[0])).toBe(source);
	});

	it.each([
		"- 24:00 a",
		"- 9:00 a",
		"- 08:60 a",
		"- 08:15:30 a",
		"- 08:15pm",
		"- 08:15-09:00 a",
		"- 08:15–9:00 a",
		"- 08:15–24:00 a",
		"- a 08:15",
		"- ０8:15 a",
		"- `08:15` a",
		"-08:15 a",
		"08:15 paragraph",
	])("rejects %j", (source) => {
		expect(entryAt(source, source.slice(-1))).toBe("!not-in-entry");
	});

	it("treats equal start and end as ambiguous, also from a child", () => {
		const source = lines("- 08:00–08:00 a", "  - child");
		expect(entryAt(source, "a")).toBe("!ambiguous");
		expect(entryAt(source, "child")).toBe("!ambiguous");
	});

	it("leaves contentFrom at the line end when nothing follows", () => {
		for (const source of ["- 08:15", "- 08:15 "]) {
			const result = resolveJournalEntry(text(source), 0, 0, 4);
			expect(result.ok && result.entry.contentFrom).toBe(source.length);
		}
	});
});

interface SliceCase {
	name: string;
	source: string[];
	at: string;
	expected: string[] | string;
	tabSize?: number;
}

const slices: SliceCase[] = [
	{
		name: "nested children and grandchildren, stopping at the sibling",
		source: ["- 08:00 a", "  - b", "    - c", "  - d", "- 09:00 e"],
		at: "c",
		expected: ["- 08:00 a", "  - b", "    - c", "  - d"],
	},
	{
		name: "timed descendant is its own entry",
		source: ["- 08:00 a", "  - 08:30 b", "    - c", "  - d"],
		at: "c",
		expected: ["  - 08:30 b", "    - c"],
	},
	{
		name: "untimed child after a timed child resolves to the ancestor",
		source: ["- 08:00 a", "  - 08:30 b", "  - d"],
		at: "d",
		expected: ["- 08:00 a", "  - 08:30 b", "  - d"],
	},
	{
		name: "continuation paragraphs after blank lines",
		source: ["- 08:00 a", "", "  second", "", "", "  third", "", "text"],
		at: "third",
		expected: ["- 08:00 a", "", "  second", "", "", "  third"],
	},
	{
		name: "blank line inside the subtree",
		source: ["- 08:00 a", "", "  - b"],
		at: "\n  - b",
		expected: ["- 08:00 a", "", "  - b"],
	},
	{
		name: "lazy continuation lines",
		source: ["- 08:00 a", "lazy one", " lazy two", "- 09:00 b"],
		at: "two",
		expected: ["- 08:00 a", "lazy one", " lazy two"],
	},
	{
		name: "unindented text after a blank line",
		source: ["- 08:00 a", "", "outside"],
		at: "a",
		expected: ["- 08:00 a"],
	},
	{
		name: "heading ends the list",
		source: ["- 08:00 a", "# 09:00 h", "  indented"],
		at: "a",
		expected: ["- 08:00 a"],
	},
	{
		name: "thematic break ends the list",
		source: ["- 08:00 a", "- - -", "tail"],
		at: "a",
		expected: ["- 08:00 a"],
	},
	{
		name: "trailing blank and whitespace lines are excluded",
		source: ["- 08:00 a  ", "  - b ", "   ", ""],
		at: "a",
		expected: ["- 08:00 a  ", "  - b "],
	},
	{
		name: "fence containing a bullet",
		source: ["- 08:00 a", "  ```md", "  - 09:00 not a sibling", "  ```", "- 10:00 b"],
		at: "a",
		expected: ["- 08:00 a", "  ```md", "  - 09:00 not a sibling", "  ```"],
	},
	{
		name: "longer fence is not closed by a shorter one",
		source: ["- 08:00 a", "  ````", "  ```", "  - 09:00 x", "  ````", "- 10:00 b"],
		at: "a",
		expected: ["- 08:00 a", "  ````", "  ```", "  - 09:00 x", "  ````"],
	},
	{
		name: "tilde fence with blank lines and a backtick line",
		source: ["- 08:00 a", "", "  ~~~", "  ```", "", "  - 09:00 x", "  ~~~", "- 10:00 b"],
		at: "a",
		expected: ["- 08:00 a", "", "  ~~~", "  ```", "", "  - 09:00 x", "  ~~~"],
	},
	{
		name: "fence opened on the bullet line",
		source: ["- 08:00 a", "- ```", "  - 09:00 x", "  ```", "  tail"],
		at: "tail",
		expected: "!not-in-entry",
	},
	{
		name: "indented code inside the item",
		source: ["- 08:00 a", "", "      code", "", "- 09:00 b"],
		at: "a",
		expected: ["- 08:00 a", "", "      code"],
	},
	{
		name: "top-level fence with bullets is not part of the entry",
		source: ["- 08:00 a", "```", "- 09:00 x", "```"],
		at: "a",
		expected: ["- 08:00 a"],
	},
	{
		name: "tab-indented children and continuation",
		source: ["- 08:00 a", "\t- b", "\t  more", "\t\t- c", "- 09:00 d"],
		at: "c",
		expected: ["- 08:00 a", "\t- b", "\t  more", "\t\t- c"],
	},
	{
		name: "a tab is one level even with a wide tab size",
		source: ["- 08:00 a", "\t- b"],
		at: "b",
		expected: ["- 08:00 a", "\t- b"],
		tabSize: 8,
	},
	{
		name: "block ids at line ends",
		source: ["- 08:00 a ^one", "  - b ^two", "- 09:00 c ^three"],
		at: "two",
		expected: ["- 08:00 a ^one", "  - b ^two"],
	},
	{
		name: "non-BMP text and last line without newline",
		source: ["- 07:00 😀", "- 08:00 𝔘 𝔫", "  - 🧪"],
		at: "🧪",
		expected: ["- 08:00 𝔘 𝔫", "  - 🧪"],
	},
	{
		name: "blockquote inside the item",
		source: ["- 08:00 a", "  > - 09:00 quoted", "- 10:00 b"],
		at: "a",
		expected: ["- 08:00 a", "  > - 09:00 quoted"],
	},
	{
		name: "unclosed frontmatter is only a thematic break",
		source: ["---", "- 08:00 a"],
		at: "a",
		expected: ["- 08:00 a"],
	},
];

describe("subtree ranges", () => {
	it.each(slices)("$name", ({ source, at: needle, expected, tabSize }) => {
		const want = Array.isArray(expected) ? expected.join("\n") : expected;
		expect(entryAt(source.join("\n"), needle, needle, tabSize)).toBe(want);
	});
});

interface RejectCase {
	name: string;
	source: string[];
	at: string;
	to?: string;
	reason: string;
}

const rejections: RejectCase[] = [
	{ name: "paragraph", source: ["08:00 p"], at: "p", reason: "not-in-entry" },
	{ name: "untimed list", source: ["- a", "  - b"], at: "b", reason: "not-in-entry" },
	{
		name: "frontmatter",
		source: ["---", "x:", "- 08:00 a", "---"],
		at: "a",
		reason: "frontmatter",
	},
	{ name: "top-level fence", source: ["```", "- 08:00 a", "```"], at: "a", reason: "code" },
	{
		name: "fence in an item",
		source: ["- 08:00 a", "  ```", "  x", "  ```"],
		at: "x",
		reason: "code",
	},
	{ name: "indented code", source: ["", "    - 08:00 a"], at: "a", reason: "code" },
	{ name: "unclosed fence without bullets", source: ["```", "x"], at: "x", reason: "code" },
	{
		name: "selection across siblings",
		source: ["- 08:00 a", "- 09:00 b"],
		at: "a",
		to: "b",
		reason: "spans-entries",
	},
	{
		name: "selection from a timed child into its parent",
		source: ["- 08:00 a", "  - 08:30 b", "  - c"],
		at: "b",
		to: "c",
		reason: "spans-entries",
	},
	{
		name: "selection from a paragraph into an entry",
		source: ["p", "", "- 08:00 a"],
		at: "p",
		to: "a",
		reason: "spans-entries",
	},
	{
		name: "selection past the entry into a heading",
		source: ["- 08:00 a", "# h"],
		at: "a",
		to: "h",
		reason: "spans-entries",
	},
	{
		name: "unclosed top-level fence swallowing bullets",
		source: ["```", "- 08:00 a"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "unclosed item fence swallowing a child",
		source: ["- 08:00 a", "  ```", "  - b"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "unclosed item fence cut by a sibling, the owner",
		source: ["- 08:00 a", "  ```", "  x", "- 09:00 b"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "unclosed item fence cut by a sibling, the sibling",
		source: ["- 08:00 a", "  ```", "  x", "- 09:00 b"],
		at: "b",
		reason: "ambiguous",
	},
	{
		name: "tab sibling and space sibling",
		source: ["- 08:00 a", "\t- b", "    - c"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "space before tab",
		source: ["- 08:00 a", "  \t- b"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "bullet between a marker and its content column",
		source: ["- 08:00 a", " - 09:00 b"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "indented line fitting no open item",
		source: ["- 08:00 a", "", " loose"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "the loose line itself",
		source: ["- 08:00 a", "", " loose"],
		at: "loose",
		reason: "ambiguous",
	},
	{
		name: "over-indented bullet",
		source: ["- 08:00 a", "      - b"],
		at: "a",
		reason: "ambiguous",
	},
	{ name: "blockquoted bullet", source: ["> - 08:00 a"], at: "a", reason: "ambiguous" },
	{
		name: "callout with lazy line",
		source: ["> [!note]", "> - 08:00 a", "lazy"],
		at: "lazy",
		reason: "ambiguous",
	},
	{
		name: "quoted fence inside an item",
		source: ["- 08:00 a", "  > ```", "  > x"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "comment block hiding a bullet",
		source: ["- 08:00 a", "  %%", "  - b", "  %%"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "top-level HTML comment hiding a bullet",
		source: ["<!--", "- 08:00 a", "-->"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "unindented table row glued to the item",
		source: ["- 08:00 a", "| x |"],
		at: "a",
		reason: "ambiguous",
	},
	{
		name: "two markers on one line",
		source: ["- 08:00 a", "  - - b"],
		at: "a",
		reason: "ambiguous",
	},
];

describe("rejections", () => {
	it.each(rejections)("$name → $reason", ({ source, at: needle, to, reason }) => {
		expect(entryAt(source.join("\n"), needle, to ?? needle)).toBe(`!${reason}`);
	});

	it("accepts a selection covering one whole entry that ends with a fence", () => {
		const source = lines("- 08:00 a", "  ```", "  x", "  ```");
		const result = resolveJournalEntry(text(source), 0, source.length, 4);
		expect(result.ok && result.entry.to).toBe(source.length);
	});

	it("accepts a reversed selection", () => {
		const source = lines("- 08:00 a", "  - b");
		expect(resolveJournalEntry(text(source), source.length, 0, 4).ok).toBe(true);
	});

	it("handles the empty document", () => {
		expect(entryAt("", "")).toBe("!not-in-entry");
		expect(insertAt("", 0)).toBe("blank:0-0");
	});
});

describe("insertion", () => {
	const source = lines("- a", "  - 08:00 b", "    more", "- 09:00 c", "", "text", "# h", "  ");

	it.each([
		["a", "after:- a\n  - 08:00 b\n    more"],
		["b", "after:- a\n  - 08:00 b\n    more"],
		["more", "after:- a\n  - 08:00 b\n    more"],
		["c", `after:${source.slice(0, source.indexOf("\n\ntext"))}`],
		["\ntext", `blank:${source.indexOf("\ntext")}-${source.indexOf("\ntext")}`],
		["text", "!paragraph"],
		["# h", "!paragraph"],
		["  ", `after:- a\n  - 08:00 b\n    more`],
	])("at %j", (needle, expected) => {
		expect(insertAt(source, at(source, needle))).toBe(expected);
	});

	it("returns the whole whitespace line", () => {
		expect(insertAt(source, source.length)).toBe(`blank:${source.length - 2}-${source.length}`);
	});

	it.each([
		["before a child", ["- a", "", "  - b"]],
		["before a continuation", ["- a", "", "  more"]],
		["inside an item fence", ["- a", "  ```", "", "  ```"]],
	])("never offers a blank line %s", (_name, rows) => {
		const doc = rows.join("\n");
		const blank = doc.indexOf("\n\n") + 1;
		expect(insertAt(doc, blank)).toBe(rows[2] === "" ? "!code" : `after:${doc}`);
	});

	it.each([
		[["---", "a: 1", "---"], "a:", "!frontmatter"],
		[["```", "x", "```"], "x", "!code"],
		[["```", "- a"], "- a", "!ambiguous"],
		[["> - a"], "a", "!ambiguous"],
		[["- a", " - b"], "a", "!ambiguous"],
		[["%%", "", "%%"], "\n%%", "!ambiguous"],
	])("rejects %j", (rows, needle, expected) => {
		const doc = rows.join("\n");
		expect(insertAt(doc, at(doc, needle))).toBe(expected);
	});
});

describe("generated nested lists", () => {
	// Small seeded generator so a failure is reproducible.
	function random(seed: number) {
		let state = seed;
		return (limit: number) => {
			state = (state * 48_271) % 2_147_483_647;
			return state % limit;
		};
	}

	function generate(seed: number): string[] {
		const next = random(seed);
		const rows: string[] = [];
		let depth = 0;
		for (let i = 0; i < 30; i++) {
			depth = i === 0 ? 0 : next(Math.min(depth + 2, 5));
			const indent = "  ".repeat(depth);
			rows.push(`${indent}- ${next(2) ? "08:00 " : ""}item ${i}`);
			const extra = next(6);
			if (extra === 0) {
				rows.push("", `${indent}  more ${i}`);
			} else if (extra === 1) {
				rows.push(`${indent}  \`\`\``, `${indent}  - 09:00 code`, `${indent}  \`\`\``);
			} else if (extra === 2) {
				rows.push("");
			}
		}
		return rows;
	}

	// Thousands of resolutions: close to the 5 s default under coverage on a busy machine.
	it("top-level subtrees never overlap and never skip a list line", () => {
		for (let seed = 1; seed <= 200; seed++) {
			const source = generate(seed).join("\n");
			const doc = text(source);
			const ranges: Array<{ from: number; to: number }> = [];
			let fenced = false;
			for (let n = 1; n <= doc.lines; n++) {
				const line = doc.line(n);
				if (line.text.trim() === "```") {
					fenced = !fenced;
					continue;
				}
				if (fenced || !line.text.trimStart().startsWith("- ")) {
					continue;
				}
				const result = resolveInsertion(doc, line.from, 4);
				if (!(result.ok && result.kind === "after")) {
					throw new Error(`seed ${seed}, line ${n}: ${JSON.stringify(result)}`);
				}
				const last = ranges.at(-1);
				if (line.text.startsWith("- ")) {
					expect(line.from, `seed ${seed} overlap`).toBeGreaterThan(last?.to ?? -1);
					ranges.push({ from: line.from, to: result.pos });
				} else {
					expect(result.pos, `seed ${seed} line ${n}`).toBe(last?.to);
					expect(line.to).toBeLessThanOrEqual(result.pos);
				}
				const entry = resolveJournalEntry(doc, line.from, line.from, 4);
				if (entry.ok) {
					expect(entry.entry.from).toBeLessThanOrEqual(line.from);
					expect(entry.entry.to).toBeGreaterThanOrEqual(line.to);
				} else {
					expect(entry.reason).toBe("not-in-entry");
				}
			}
		}
	}, 20_000);
});
