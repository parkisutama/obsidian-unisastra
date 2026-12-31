// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import type { JournalDay } from "../src/cm6/journal-day";
import { readJournalDay } from "../src/cm6/journal-day";
import type { JournalTime } from "../src/cm6/journal-entry";
import { resolveJournalEntry } from "../src/cm6/journal-entry";

const text = (source: string) => Text.of(source.split("\n"));
const lines = (...rows: string[]) => rows.join("\n");
const at = (hour: number, minute: number): JournalTime => ({ hour, minute });

function dayOf(source: string, now: JournalTime, tabSize = 4): JournalDay {
	const result = readJournalDay(text(source), now, tabSize);
	if (!result.ok) {
		throw new Error(result.reason);
	}
	return result.day;
}

function rejectionOf(source: string, now = at(10, 0), tabSize = 4): string {
	const result = readJournalDay(text(source), now, tabSize);
	return result.ok ? "ok" : result.reason;
}

function slicesOf(source: string, now = at(10, 0), tabSize = 4): string[] {
	return dayOf(source, now, tabSize).entries.map((entry) => source.slice(entry.from, entry.to));
}

describe("spec example", () => {
	const source = lines(
		"- 08:15 Menyiapkan draf",
		"  - Periksa sumber kutipan",
		"- [ ] 08:50 Kirim draf untuk ditinjau",
		"- 09:00–09:45 Diskusi pengembangan",
		"  - Tinjau progres dan risiko",
	);

	it("lists top-level timed entries in document order", () => {
		expect(slicesOf(source, at(9, 10))).toEqual([
			lines("- 08:15 Menyiapkan draf", "  - Periksa sumber kutipan"),
			"- [ ] 08:50 Kirim draf untuk ditinjau",
			lines("- 09:00–09:45 Diskusi pengembangan", "  - Tinjau progres dan risiko"),
		]);
	});

	it("reports the running entry, last time, insertion, and reflection", () => {
		const day = dayOf(source, at(9, 10));
		expect(day.running?.time.start).toEqual(at(8, 50));
		expect(day.lastTime).toEqual(at(9, 45));
		expect(day.insertion).toEqual({ kind: "after", pos: source.length });
		expect(day.emptyReflection).toBeNull();
	});

	it("treats the empty checkbox as future when its start is later", () => {
		const day = dayOf(source, at(8, 40));
		expect(day.running).toBeNull();
		expect(day.lastTime).toEqual(at(9, 45));
	});
});

describe("running entry", () => {
	it("is the last qualifying empty checkbox", () => {
		const source = lines("- [ ] 08:00 a", "- [ ] 09:00 b", "- [ ] 12:00 future");
		expect(dayOf(source, at(10, 0)).running?.time.start).toEqual(at(9, 0));
	});

	it("keeps an earlier empty checkbox running when a later entry is not", () => {
		const source = lines("- [ ] 08:00 a", "- [x] 09:00–10:00 b");
		expect(dayOf(source, at(11, 0)).running?.time.start).toEqual(at(8, 0));
	});

	it("skips a future plan while scanning from the end", () => {
		const source = lines("- [ ] 08:00 a", "- [ ] 12:00 future");
		expect(dayOf(source, at(10, 0)).running?.time.start).toEqual(at(8, 0));
	});

	it("is null for a future-only empty checkbox", () => {
		expect(dayOf("- [ ] 12:00 future", at(10, 0)).running).toBeNull();
	});

	it.each([
		"- [x] 08:00 a",
		"- [/] 08:10 a",
		"- [-] 08:20 a",
		"- 08:30 a",
		"- [ ] 08:00–09:00 a",
		"- [ ] 09:01 a",
	])("is null for %j", (source) => {
		expect(dayOf(source, at(9, 0)).running).toBeNull();
	});

	it("starts at the exact minute and handles day edges", () => {
		expect(dayOf("- [ ] 08:00 a", at(8, 0)).running?.time.start).toEqual(at(8, 0));
		expect(dayOf("- [ ] 00:00 a", at(0, 0)).running?.time.start).toEqual(at(0, 0));
		expect(dayOf("- [ ] 23:59 a", at(23, 59)).running?.time.start).toEqual(at(23, 59));
		expect(dayOf("- [ ] 23:59 a", at(23, 58)).running).toBeNull();
	});

	it("ignores timed sub-bullets and non-entry contexts", () => {
		const nested = lines("- 08:00 parent", "  - [ ] 09:00 child");
		expect(dayOf(nested, at(10, 0)).running).toBeNull();

		const source = lines(
			"---",
			"- [ ] 08:00 front",
			"---",
			"```",
			"- [ ] 08:10 code",
			"```",
			"> - [ ] 08:20 quote",
			"# 08:30 heading",
			"- [ ] 08:40 real",
		);
		expect(dayOf(source, at(10, 0)).running?.time.start).toEqual(at(8, 40));
	});
});

describe("last time", () => {
	it("uses the end of the last range or the start of the last single time", () => {
		expect(dayOf("- 08:15–09:00 a\n- 09:05 b", at(10, 0)).lastTime).toEqual(at(9, 5));
		expect(dayOf("- 08:15–09:00 a\n- 09:05–09:30 b", at(10, 0)).lastTime).toEqual(at(9, 30));
		expect(dayOf("- 08:15 a", at(10, 0)).lastTime).toEqual(at(8, 15));
		expect(dayOf("08:15 paragraph", at(10, 0)).lastTime).toBeNull();
	});

	it("uses document order, not the largest time", () => {
		const source = lines("- 10:00 first", "- 08:00 second");
		expect(dayOf(source, at(11, 0)).lastTime).toEqual(at(8, 0));
	});

	it("ignores future planned tasks", () => {
		expect(dayOf("- 08:00–08:30 a\n- [ ] 12:00 future", at(10, 0)).lastTime).toEqual(at(8, 30));
		expect(dayOf("- [ ] 12:00 future", at(10, 0)).lastTime).toBeNull();
	});

	it("does not ignore future times without an empty checkbox and no-end plan", () => {
		expect(dayOf("- [x] 12:00 done", at(10, 0)).lastTime).toEqual(at(12, 0));
		expect(dayOf("- [ ] 12:00–13:00 later", at(10, 0)).lastTime).toEqual(at(13, 0));
	});

	it("handles ranges crossing midnight", () => {
		expect(dayOf("- 23:00–01:00 sleep", at(0, 30)).lastTime).toEqual(at(1, 0));
		expect(dayOf("- [ ] 23:00–01:00 sleep", at(0, 30)).running).toBeNull();
	});

	it("ignores timed sub-bullets", () => {
		const source = lines("- 08:00–09:00 parent", "  - 23:00 child");
		expect(dayOf(source, at(10, 0)).lastTime).toEqual(at(9, 0));
	});
});

describe("insertion", () => {
	it("goes after the last entry subtree without consuming trailing blank lines", () => {
		const source = lines("- 08:00 a", "  - child", "", "- 09:00 b", "  - deeper", "", "", "text");
		const pos = source.indexOf("\n\n\ntext");
		expect(dayOf(source, at(10, 0)).insertion).toEqual({ kind: "after", pos });
		expect(source.slice(0, pos)).toBe(
			lines("- 08:00 a", "  - child", "", "- 09:00 b", "  - deeper"),
		);
	});

	it("does not consume trailing blank lines after the last entry", () => {
		const source = lines("- 08:00 a", "  - child", "", "");
		const day = dayOf(source, at(10, 0));
		expect(day.insertion).toEqual({
			kind: "after",
			pos: lines("- 08:00 a", "  - child").length,
		});
	});

	it("goes after the last non-future entry before a future plan", () => {
		const source = lines("- 08:00 a", "  - child", "- [ ] 12:00 future");
		expect(dayOf(source, at(10, 0)).insertion).toEqual({
			kind: "after",
			pos: lines("- 08:00 a", "  - child").length,
		});
	});

	it("uses the no-entry rule when only future plans exist", () => {
		const source = "- [ ] 12:00 future";
		expect(dayOf(source, at(10, 0)).insertion).toEqual({
			kind: "after",
			pos: source.length,
		});
		expect(dayOf(`${source}\n`, at(10, 0)).insertion).toEqual({
			kind: "blank-line",
			from: source.length + 1,
			to: source.length + 1,
		});
	});

	it("uses an existing top-level blank line at the end when there are no entries", () => {
		expect(dayOf("", at(10, 0)).insertion).toEqual({
			kind: "blank-line",
			from: 0,
			to: 0,
		});
		expect(dayOf("text", at(10, 0)).insertion).toEqual({
			kind: "after",
			pos: 4,
		});
		expect(dayOf("text\n", at(10, 0)).insertion).toEqual({
			kind: "blank-line",
			from: 5,
			to: 5,
		});
		expect(dayOf("text\n  ", at(10, 0)).insertion).toEqual({
			kind: "blank-line",
			from: 5,
			to: 7,
		});
		expect(dayOf("- untimed\n  - child", at(10, 0)).insertion).toEqual({
			kind: "after",
			pos: "- untimed\n  - child".length,
		});
	});

	it("ignores headings and text after the last timed entry", () => {
		const source = lines("- 08:00 a", "# heading", "paragraph");
		expect(dayOf(source, at(10, 0)).insertion).toEqual({
			kind: "after",
			pos: lines("- 08:00 a").length,
		});
	});
});

describe("empty reflection", () => {
	it("returns the whole line including the preceding newline", () => {
		for (const row of ["  - ", "\t-", "  *", "\t1."]) {
			const source = lines("- 08:00 a", row);
			const reflection = dayOf(source, at(10, 0)).emptyReflection;
			expect(reflection).toEqual({
				from: lines("- 08:00 a").length,
				to: source.length,
			});
			if (!reflection) {
				throw new Error("missing reflection");
			}
			expect(source.slice(reflection.from, reflection.to)).toBe(`\n${row}`);
			expect(source.slice(0, reflection.from) + source.slice(reflection.to)).toBe("- 08:00 a");
		}
	});

	it("deletes the reflection without leaving a blank line before following text", () => {
		const source = lines("- 08:00 a", "  - ", "- b");
		const reflection = dayOf(source, at(10, 0)).emptyReflection;
		expect(reflection).toEqual({
			from: lines("- 08:00 a").length,
			to: lines("- 08:00 a", "  - ").length,
		});
		if (!reflection) {
			throw new Error("missing reflection");
		}
		expect(source.slice(0, reflection.from) + source.slice(reflection.to)).toBe(
			lines("- 08:00 a", "- b"),
		);
	});

	it.each(["- 08:00 a\n  - [ ]", "- 08:00 a\n  - [ ] ", "- 08:00 a\n- ", "- 08:00 a", ""])(
		"is null for %j",
		(source) => {
			expect(dayOf(source, at(10, 0)).emptyReflection).toBeNull();
		},
	);

	it("ignores an empty bullet that is not the last line of the last entry subtree", () => {
		const source = lines("- 08:00 a", "  - ", "  - text");
		expect(dayOf(source, at(10, 0)).emptyReflection).toBeNull();
	});

	it("only considers the last timed entry", () => {
		const earlier = lines("- 08:00 a", "  - ", "- 09:00 b");
		expect(dayOf(earlier, at(10, 0)).emptyReflection).toBeNull();
		const last = lines("- 08:00 a", "- 09:00 b", "  - ");
		expect(dayOf(last, at(10, 0)).emptyReflection?.to).toBe(last.length);
	});

	it("belongs to the entry the next one follows, not to a later plan", () => {
		const source = lines("- 08:00–09:00 a", "  - ", "- [ ] 12:00 plan");
		const reflection = dayOf(source, at(10, 0)).emptyReflection;
		expect(reflection && source.slice(reflection.from, reflection.to)).toBe("\n  - ");
		const planned = lines("- 08:00–09:00 a", "- [ ] 12:00 plan", "  - ");
		expect(dayOf(planned, at(10, 0)).emptyReflection).toBeNull();
	});
});

describe("syntax and contexts", () => {
	it("accepts star and numbered lists", () => {
		const source = lines("* 08:00 a", "1. 09:00 b", "12) 10:00 c", "- 11:00–12:00 d");
		expect(slicesOf(source, at(13, 0))).toEqual(source.split("\n"));
		expect(dayOf(source, at(13, 0)).lastTime).toEqual(at(12, 0));
	});

	it("handles tabs and spaces with any tab size", () => {
		const source = lines("- 08:00 a", "\t- child", "\t\t- deep", "- 09:00 b");
		for (const tabSize of [4, 8]) {
			expect(slicesOf(source, at(10, 0), tabSize)).toEqual([
				lines("- 08:00 a", "\t- child", "\t\t- deep"),
				"- 09:00 b",
			]);
		}
		const spaces = lines("- 08:00 a", "  - child", "    - deep", "- 09:00 b");
		expect(slicesOf(spaces, at(10, 0))).toEqual([
			lines("- 08:00 a", "  - child", "    - deep"),
			"- 09:00 b",
		]);
	});

	it("accepts checkbox states x, /, - and empty", () => {
		const source = lines("- [x] 08:00 a", "- [/] 08:10 b", "- [-] 08:20 c", "- [ ] 08:30 d");
		const day = dayOf(source, at(10, 0));
		expect(day.entries).toHaveLength(4);
		expect(day.running?.time.start).toEqual(at(8, 30));
		expect(day.lastTime).toEqual(at(8, 30));
	});

	it("ignores time in paragraphs, headings, code, frontmatter, comments, and quotes", () => {
		const source = lines(
			"---",
			"- 09:00 front",
			"---",
			"```md",
			"- 09:10 code",
			"```",
			"<!--",
			"09:20 html comment",
			"-->",
			"%%",
			"09:30 comment",
			"%%",
			"%% 09:35 inline %%",
			"> - 09:40 quote",
			"# 09:50 heading",
			"08:00 paragraph",
			"- 08:30 real ^id",
		);
		const day = dayOf(source, at(10, 0));
		expect(day.entries).toHaveLength(1);
		expect(source.slice(day.entries[0].from, day.entries[0].to)).toBe("- 08:30 real ^id");
		expect(day.lastTime).toEqual(at(8, 30));
		expect(day.insertion).toEqual({ kind: "after", pos: source.length });
	});

	it("keeps text and headings between entries out of entry ranges", () => {
		const source = lines(
			"08:00 paragraph",
			"- 08:10 a",
			"",
			"text 08:20",
			"# 08:30 heading",
			"- 08:40 b",
			"  - 08:50 child",
		);
		expect(slicesOf(source, at(10, 0))).toEqual([
			"- 08:10 a",
			lines("- 08:40 b", "  - 08:50 child"),
		]);
		expect(dayOf(source, at(10, 0)).lastTime).toEqual(at(8, 40));
	});

	it("handles nested code fences and block ids", () => {
		const source = lines(
			"- 08:00 a ^one",
			"  ````",
			"  ```",
			"  - 09:00 not entry",
			"  ```",
			"  ````",
			"  - child ^two",
			"- [ ] 08:30 b",
			"  ```",
			"  - 09:10 not entry",
			"  ```",
		);
		expect(slicesOf(source, at(10, 0))).toEqual([
			lines(
				"- 08:00 a ^one",
				"  ````",
				"  ```",
				"  - 09:00 not entry",
				"  ```",
				"  ````",
				"  - child ^two",
			),
			lines("- [ ] 08:30 b", "  ```", "  - 09:10 not entry", "  ```"),
		]);
		const day = dayOf(source, at(10, 0));
		expect(day.running?.time.start).toEqual(at(8, 30));
		expect(day.lastTime).toEqual(at(8, 30));
	});

	it("accepts the 24-hour edges", () => {
		const source = lines("- 00:00 a", "- 23:59 b");
		expect(slicesOf(source, at(0, 0))).toEqual(source.split("\n"));
		expect(dayOf(source, at(0, 0)).lastTime).toEqual(at(23, 59));
	});
});

describe("rejections", () => {
	it.each([
		["ambiguous timed entry from tab and space siblings", ["- 08:00 a", "\t- b", "    - c"]],
		["ambiguous timed entry with unclosed item fence", ["- 08:00 a", "  ```", "  - b"]],
		["ambiguous over-indented child", ["- 08:00 a", "      - b"]],
		["equal start and end", ["- 08:00–08:00 a"]],
		["unclosed top-level fence swallowing a timed bullet", ["```", "- 08:00 a"]],
		["unclosed comment swallowing a timed bullet", ["%%", "- 08:00 a"]],
		["closed comment hiding a timed bullet", ["%%", "- 08:00 a", "%%"]],
	])("%s → ambiguous", (_name, rows) => {
		expect(rejectionOf(rows.join("\n"))).toBe("ambiguous");
	});

	it.each([
		["unclosed fence without bullets", ["```", "x"]],
		["unclosed fence after an entry", ["- 08:00 a", "```", "x"]],
	])("%s → code", (_name, rows) => {
		expect(rejectionOf(rows.join("\n"))).toBe("code");
	});

	it.each([
		["unclosed comment without bullets", ["%%", "x"]],
		["unclosed comment after an entry", ["- 08:00 a", "%%", "x"]],
	])("%s → ambiguous", (_name, rows) => {
		expect(rejectionOf(rows.join("\n"))).toBe("ambiguous");
	});

	it.each([
		["unclosed frontmatter", ["---", "a: 1"]],
		["unclosed frontmatter before an entry", ["---", "- 08:00 a"]],
	])("%s → frontmatter", (_name, rows) => {
		expect(rejectionOf(rows.join("\n"))).toBe("frontmatter");
	});

	it("does not reject an ambiguous untimed list", () => {
		const source = lines("- a", "\t- b", "    - c");
		expect(dayOf(source, at(10, 0))).toMatchObject({
			entries: [],
			running: null,
			lastTime: null,
		});
	});

	it("ignores an ambiguous untimed list beside a timed entry", () => {
		const source = lines("- a", "\t- b", "    - c", "- 08:00 d");
		expect(slicesOf(source, at(10, 0))).toEqual(["- 08:00 d"]);
	});
});

describe("generated consistency", () => {
	function random(seed: number) {
		let state = seed;
		return (limit: number) => {
			state = (state * 48_271) % 2_147_483_647;
			return state % limit;
		};
	}

	function clock(minutes: number): string {
		return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(
			2,
			"0",
		)}`;
	}

	function generate(seed: number): string[] {
		const next = random(seed);
		const rows: string[] = [];
		let depth = 0;
		for (let i = 0; i < 30; i++) {
			depth = i === 0 ? 0 : next(Math.min(depth + 2, 4));
			const indent = "  ".repeat(depth);
			const marker = next(5) === 0 ? "*" : "-";
			const box = next(5) === 0 ? "[ ] " : next(5) === 1 ? "[x] " : "";
			let time = "";
			if (depth === 0 ? next(5) !== 0 : next(3) === 0) {
				const start = next(24 * 60);
				if (next(3) === 0) {
					let end = next(24 * 60);
					if (end === start) {
						end = (end + 1) % (24 * 60);
					}
					time = `${clock(start)}–${clock(end)} `;
				} else {
					time = `${clock(start)} `;
				}
			}
			rows.push(`${indent}${marker} ${box}${time}item ${i}`);
			const extra = next(7);
			if (extra === 0) {
				rows.push("", `${indent}  more ${i}`);
			} else if (extra === 1) {
				rows.push(`${indent}  \`\`\``, `${indent}  - 09:00 code`, `${indent}  \`\`\``);
			} else if (extra === 2) {
				rows.push("");
			} else if (extra === 3) {
				rows.push(`${indent}  - child ${i}`);
			}
		}
		return rows;
	}

	it("matches resolveJournalEntry for every returned entry", () => {
		let compared = 0;
		for (let seed = 1; seed <= 100; seed++) {
			const source = generate(seed).join("\n");
			const doc = text(source);
			const result = readJournalDay(doc, at(12, 0), 4);
			if (!result.ok) {
				throw new Error(`seed ${seed}: ${result.reason}`);
			}
			for (const entry of result.day.entries) {
				expect(resolveJournalEntry(doc, entry.from, entry.from, 4)).toEqual({
					ok: true,
					entry,
				});
				compared++;
			}
		}
		expect(compared).toBeGreaterThan(0);
	});
});

describe("large document", () => {
	it("reads 5,000 lines in one pass", () => {
		const rows: string[] = [];
		for (let i = 0; i < 2_500; i++) {
			const minutes = i % (24 * 60);
			const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
			const minute = String(minutes % 60).padStart(2, "0");
			rows.push(`- ${hour}:${minute} entry ${i}`, `  - note ${i}`);
		}
		const source = rows.join("\n");
		const day = dayOf(source, at(23, 59));
		const lastMinutes = 2_499 % (24 * 60);
		expect(day.entries).toHaveLength(2_500);
		expect(day.running).toBeNull();
		expect(day.lastTime).toEqual(at(Math.floor(lastMinutes / 60), lastMinutes % 60));
		expect(day.insertion).toEqual({ kind: "after", pos: source.length });
	});
});
