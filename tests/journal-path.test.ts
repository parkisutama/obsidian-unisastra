// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { describe, expect, it } from "vitest";
import {
	compileDailyPattern,
	isValidDate,
	type LocalDate,
} from "@/capabilities/features/journaling/daily-path";

function compileOk(folder: string, pattern: string) {
	const result = compileDailyPattern(folder, pattern);
	if (!result.ok) {
		throw new Error(`Expected pattern to compile: ${result.reason}`);
	}
	return result.pattern;
}

function rejectionReason(folder: string, pattern: string): string {
	const result = compileDailyPattern(folder, pattern);
	expect(result.ok).toBe(false);
	if (result.ok) {
		return "";
	}
	expect(result.reason.trim().length).toBeGreaterThan(0);
	return result.reason;
}

function expectNoMatch(folder: string, pattern: string, path: string): void {
	expect(compileOk(folder, pattern).match(path)).toBeNull();
}

const ISO_DATE = "YYYY-MM-DD";

describe("journal daily paths", () => {
	it("round-trips ISO dates in a folder", () => {
		const pattern = compileOk("Daily", ISO_DATE);
		const dates: LocalDate[] = [
			{ year: 2026, month: 12, day: 31 },
			{ year: 2024, month: 2, day: 29 },
			{ year: 2027, month: 1, day: 1 },
		];
		const expected = ["Daily/2026-12-31.md", "Daily/2024-02-29.md", "Daily/2027-01-01.md"];

		for (let index = 0; index < dates.length; index++) {
			const date = dates[index];
			expect(pattern.format(date)).toBe(expected[index]);
			expect(pattern.match(expected[index])).toEqual(date);
		}
	});

	it("treats empty and root folders as the vault root and trims one trailing slash", () => {
		const date: LocalDate = { year: 2026, month: 12, day: 31 };
		for (const folder of ["", "/"]) {
			const pattern = compileOk(folder, ISO_DATE);
			expect(pattern.format(date)).toBe("2026-12-31.md");
			expect(pattern.match("2026-12-31.md")).toEqual(date);
		}

		const trailing = compileOk("Daily/", ISO_DATE);
		expect(trailing.format(date)).toBe("Daily/2026-12-31.md");
		expect(trailing.match("Daily/2026-12-31.md")).toEqual(date);
	});

	it("treats folder text literally instead of expanding tokens", () => {
		const pattern = compileOk("YYYY/MM", ISO_DATE);
		const date: LocalDate = { year: 2026, month: 12, day: 31 };
		expect(pattern.format(date)).toBe("YYYY/MM/2026-12-31.md");
		expect(pattern.match("YYYY/MM/2026-12-31.md")).toEqual(date);
		expect(pattern.match("2026/12/2026-12-31.md")).toBeNull();
	});

	it("supports repeated tokens in nested subfolders and requires agreement", () => {
		const pattern = compileOk("timeline", "YYYY/YYYY-MM/YYYY-MM-DD");
		const date: LocalDate = { year: 2026, month: 12, day: 31 };
		expect(pattern.format(date)).toBe("timeline/2026/2026-12/2026-12-31.md");
		expect(pattern.match("timeline/2026/2026-12/2026-12-31.md")).toEqual(date);
		expectNoMatch("timeline", "YYYY/YYYY-MM/YYYY-MM-DD", "timeline/2025/2026-12/2026-12-31.md");
		expectNoMatch("timeline", "YYYY/YYYY-MM/YYYY-MM-DD", "timeline/2026/2026-11/2026-12-31.md");
		expectNoMatch("timeline", "YYYY-MM-DD/DD", "timeline/2026-12-31/30.md");
		expect(compileOk("timeline", "YYYY-MM-DD/DD").match("timeline/2026-12-31/31.md")).toEqual(date);
	});

	it("rejects paths that are not exact daily notes", () => {
		const paths = [
			"Daily/2026-02-29.md",
			"Daily/2026-12-31T0900.md",
			"Daily/2026-12-31 rapat.md",
			"Other/2026-12-31.md",
			"Daily/sub/2026-12-31.md",
			"2026-12-31.md",
			"Daily/2026-W53.md",
			"Daily/2026-12-31.txt",
			"daily/2026-12-31.md",
			"Daily/2026-13-01.md",
			"Daily/2026-00-01.md",
			"Daily/2026-12-00.md",
			"Daily/2026-12-32.md",
			"Daily/0000-01-01.md",
			"Daily/2026-12-31.MD",
			"Daily/1900-02-29.md",
		];
		for (const path of paths) {
			expectNoMatch("Daily", ISO_DATE, path);
		}
		expect(compileOk("Daily", ISO_DATE).match("Daily/2000-02-29.md")).toEqual({
			year: 2000,
			month: 2,
			day: 29,
		});
	});

	it("validates calendar dates including leap years", () => {
		expect(isValidDate({ year: 1900, month: 2, day: 29 })).toBe(false);
		expect(isValidDate({ year: 2000, month: 2, day: 29 })).toBe(true);
		expect(isValidDate({ year: 2024, month: 2, day: 29 })).toBe(true);
		expect(isValidDate({ year: 2026, month: 2, day: 29 })).toBe(false);
		expect(isValidDate({ year: 2023, month: 2, day: 28 })).toBe(true);
		expect(isValidDate({ year: 1, month: 1, day: 1 })).toBe(true);
		expect(isValidDate({ year: 9999, month: 12, day: 31 })).toBe(true);
		expect(isValidDate({ year: 0, month: 1, day: 1 })).toBe(false);
		expect(isValidDate({ year: 10000, month: 1, day: 1 })).toBe(false);
		expect(isValidDate({ year: 2026, month: 0, day: 1 })).toBe(false);
		expect(isValidDate({ year: 2026, month: 13, day: 1 })).toBe(false);
		expect(isValidDate({ year: 2026, month: 4, day: 31 })).toBe(false);
		expect(isValidDate({ year: 2026, month: 12, day: 0 })).toBe(false);
		expect(isValidDate({ year: 2026, month: 12, day: 32 })).toBe(false);
		expect(isValidDate({ year: Number.NaN, month: 1, day: 1 })).toBe(false);
		expect(isValidDate({ year: 2026.5, month: 1, day: 1 })).toBe(false);
	});

	it("supports single-letter M and D tokens without leading zeros", () => {
		const pattern = compileOk("Daily", "YYYY-M-D");
		const early: LocalDate = { year: 2026, month: 1, day: 5 };
		expect(pattern.format(early)).toBe("Daily/2026-1-5.md");
		expect(pattern.match("Daily/2026-1-5.md")).toEqual(early);
		expect(pattern.match("Daily/2026-12-31.md")).toEqual({
			year: 2026,
			month: 12,
			day: 31,
		});
		expectNoMatch("Daily", "YYYY-M-D", "Daily/2026-01-05.md");
		expectNoMatch("Daily", "YYYY-M-D", "Daily/2026-01-5.md");
		expectNoMatch("Daily", "YYYY-M-D", "Daily/2026-1-05.md");
		expectNoMatch("Daily", "YYYY-M-D", "Daily/2026-0-5.md");
	});

	it("supports bracketed literal text in patterns", () => {
		const prefix = compileOk("Daily", "[Week] YYYY-MM-DD");
		const date: LocalDate = { year: 2026, month: 12, day: 31 };
		expect(prefix.format(date)).toBe("Daily/Week 2026-12-31.md");
		expect(prefix.match("Daily/Week 2026-12-31.md")).toEqual(date);
		expect(prefix.match("Daily/2026-12-31.md")).toBeNull();

		const suffix = compileOk("Daily", "YYYY-MM-DD[ notes]");
		expect(suffix.format(date)).toBe("Daily/2026-12-31 notes.md");
		expect(suffix.match("Daily/2026-12-31 notes.md")).toEqual(date);
	});

	it("matches regex-special literals in folders and patterns literally", () => {
		const pattern = compileOk("Notes (a.b)+c", "YYYY.(MM).DD+");
		const date: LocalDate = { year: 2026, month: 12, day: 31 };
		expect(pattern.format(date)).toBe("Notes (a.b)+c/2026.(12).31+.md");
		expect(pattern.match("Notes (a.b)+c/2026.(12).31+.md")).toEqual(date);
		expect(pattern.match("Notes (aXb)+c/2026.(12).31+.md")).toBeNull();
		expect(pattern.match("Notes (a.b)+c/2026.(12).31-.md")).toBeNull();
		expect(pattern.match("Notes (a.b)+c/2026.x12x31+.md")).toBeNull();
	});

	it("supports non-ASCII folders and literals", () => {
		const folderPattern = compileOk("Catatan Harian/日记", ISO_DATE);
		const date: LocalDate = { year: 2026, month: 12, day: 31 };
		expect(folderPattern.format(date)).toBe("Catatan Harian/日记/2026-12-31.md");
		expect(folderPattern.match("Catatan Harian/日记/2026-12-31.md")).toEqual(date);

		const literalPattern = compileOk("日记", "YYYY年MM月DD日");
		expect(literalPattern.format(date)).toBe("日记/2026年12月31日.md");
		expect(literalPattern.match("日记/2026年12月31日.md")).toEqual(date);
	});

	it("rejects unsupported unbracketed ASCII letters", () => {
		const patterns = [
			"YYYY-MM-DD ww",
			"YYYY-MM-DD gggg",
			"YYYY-MM-DD dddd",
			"YYYY-MM-DD HH",
			"YYYY-MM-DD MMMM",
			"YYYY-MM-DD MMM",
			"yyyy-MM-dd",
			"YYYY-MM-DD YY",
			"YYYY-MM-DD YYYYY",
		];
		for (const pattern of patterns) {
			rejectionReason("Daily", pattern);
		}
	});

	it("requires year, month and day tokens", () => {
		for (const pattern of ["YYYY-MM", "YYYY-DD", "MM-DD", "M-D", "YYYY"]) {
			rejectionReason("Daily", pattern);
		}
	});

	it("rejects ambiguous token and literal digit adjacency", () => {
		const patterns = [
			"YYYYMD",
			"YYYYM-DD",
			"YYYY-MMD",
			"YYYYMMD",
			"1YYYY-MM-DD",
			"YYYY1-MM-DD",
			"YYYY-MM-DD1",
			"YYYY-MM-DD[1]",
			"YYYY-[1]MM-DD",
		];
		for (const pattern of patterns) {
			rejectionReason("Daily", pattern);
		}
	});

	it("rejects traversal and empty path segments", () => {
		const cases: Array<[string, string]> = [
			[".", ISO_DATE],
			["..", ISO_DATE],
			["Daily/../Other", ISO_DATE],
			["Daily/./Sub", ISO_DATE],
			["Daily", "../YYYY-MM-DD"],
			["Daily", "YYYY/../MM-DD"],
			["Daily", "YYYY-MM-DD/."],
			["Daily//Notes", ISO_DATE],
			["Daily//", ISO_DATE],
			["Daily", "YYYY//MM-DD"],
			["Daily", "YYYY-MM-DD/"],
			["Daily", "/YYYY-MM-DD"],
		];
		for (const [folder, pattern] of cases) {
			rejectionReason(folder, pattern);
		}
	});

	it("rejects backslashes, NUL, drive letters and absolute folders", () => {
		const cases: Array<[string, string]> = [
			["Daily\\Notes", ISO_DATE],
			["Daily", "YYYY\\MM-DD"],
			["Daily\u0000Notes", ISO_DATE],
			["Daily", "YYYY-MM-DD\u0000"],
			["C:/Daily", ISO_DATE],
			["D:Daily", ISO_DATE],
			["/Daily", ISO_DATE],
			["/Daily/Notes", ISO_DATE],
		];
		for (const [folder, pattern] of cases) {
			rejectionReason(folder, pattern);
		}
	});

	it("rejects forbidden characters in folders and patterns", () => {
		const forbidden = [":", "*", "?", '"', "<", ">", "|", "#", "^"];
		for (const character of forbidden) {
			rejectionReason(`Daily${character}Notes`, ISO_DATE);
			rejectionReason("Daily", `YYYY-MM-DD${character}`);
		}
	});

	it("rejects leading or trailing spaces in folders and pattern segments", () => {
		const cases: Array<[string, string]> = [
			[" Daily", ISO_DATE],
			["Daily ", ISO_DATE],
			["Daily /Notes", ISO_DATE],
			["Daily/ Notes", ISO_DATE],
			["Daily", " YYYY-MM-DD"],
			["Daily", "YYYY-MM-DD "],
			["Daily", "YYYY-MM-DD/ DD"],
			["Daily", "YYYY-MM-DD /DD"],
			["Daily", "[ ]YYYY-MM-DD"],
		];
		for (const [folder, pattern] of cases) {
			rejectionReason(folder, pattern);
		}
	});

	it("rejects malformed brackets, empty patterns and patterns ending in .md", () => {
		for (const pattern of [
			"YYYY-MM-DD[notes",
			"YYYY-MM-DD]",
			"",
			"YYYY-MM-DD.md",
			"YYYY-MM-DD[.md]",
		]) {
			rejectionReason("Daily", pattern);
		}
	});

	it("round-trips every day from 2023 through 2028 for three patterns", () => {
		const patterns = [
			compileOk("Daily", "YYYY-MM-DD"),
			compileOk("timeline", "YYYY/YYYY-MM/YYYY-MM-DD"),
			compileOk("Journal", "YYYY-M-D"),
		];

		for (let year = 2023; year <= 2028; year++) {
			for (let month = 1; month <= 12; month++) {
				for (let day = 1; day <= 31; day++) {
					const date: LocalDate = { year, month, day };
					if (!isValidDate(date)) {
						continue;
					}
					for (const pattern of patterns) {
						const path = pattern.format(date);
						expect(pattern.match(path)).toEqual(date);
					}
				}
			}
		}
	});
});
