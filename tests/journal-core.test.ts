// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { App } from "obsidian";
import { describe, expect, it } from "vitest";
import { coreSource } from "@/capabilities/features/journaling/core";
import { compileDailyPattern, type LocalDate } from "@/capabilities/features/journaling/daily-path";

const TODAY: LocalDate = { year: 2026, month: 12, day: 31 };
const YESTERDAY: LocalDate = { year: 2026, month: 12, day: 30 };
const LEAP_DAY: LocalDate = { year: 2024, month: 2, day: 29 };

function appWithPlugin(plugin: unknown, newFileParent: unknown = () => ({ path: "/" })): App {
	return {
		internalPlugins: { getPluginById: () => plugin },
		fileManager: { getNewFileParent: newFileParent },
	} as unknown as App;
}

function appWithOptions(options: unknown, newFileParent?: unknown): App {
	return appWithPlugin({ enabled: true, instance: { options } }, newFileParent);
}

function deepFreeze<T>(value: T): T {
	if (typeof value === "object" && value !== null) {
		Object.freeze(value);
		for (const key of Object.keys(value)) {
			deepFreeze((value as Record<string, unknown>)[key]);
		}
	}
	return value;
}

describe("coreSource", () => {
	it("uses ISO format and the default new-note folder for empty options", () => {
		const source = coreSource(appWithOptions({}));

		expect(source.id).toBe("core");
		expect(source.unavailable()).toBeNull();
		expect(source.pathFor(TODAY)).toBe("2026-12-31.md");
		expect(source.match("2026-12-31.md")).toEqual(TODAY);
	});

	it("uses a custom trimmed folder and nested format", () => {
		const source = coreSource(
			appWithOptions({
				folder: " /Journal/ ",
				format: "  YYYY/YYYY-MM/YYYY-MM-DD  ",
			}),
		);

		expect(source.unavailable()).toBeNull();
		expect(source.pathFor(TODAY)).toBe("Journal/2026/2026-12/2026-12-31.md");
		expect(source.match("Journal/2026/2026-12/2026-12-31.md")).toEqual(TODAY);
	});

	it("asks getNewFileParent for a missing or blank folder", () => {
		for (const folder of [undefined, "", "   "]) {
			const calls: string[] = [];
			const source = coreSource(
				appWithOptions({ folder, format: "YYYY-MM-DD" }, (sourcePath: string) => {
					calls.push(sourcePath);
					return { path: "Inbox/Journals" };
				}),
			);

			expect(source.pathFor(TODAY)).toBe("Inbox/Journals/2026-12-31.md");
			expect(source.match("Inbox/Journals/2026-12-31.md")).toEqual(TODAY);
			expect(calls).toEqual(["", ""]);
		}
	});

	it("reports unavailable when getNewFileParent fails", () => {
		const parents: unknown[] = [
			() => {
				throw new Error("folder failed");
			},
			() => null,
			() => ({ path: 42 }),
		];
		for (const newFileParent of parents) {
			const source = coreSource(appWithOptions({}, newFileParent));
			const reason = source.unavailable();
			expect(typeof reason).toBe("string");
			expect((reason ?? "").trim().length).toBeGreaterThan(0);
			expect(source.match("2026-12-31.md")).toBeNull();
			expect(() => source.pathFor(TODAY)).toThrow();
		}
	});

	it("matches yesterday, today and leap day, and rejects invalid dates and paths", () => {
		const source = coreSource(appWithOptions({ folder: "Daily", format: "YYYY-MM-DD" }));

		const expected: Array<[LocalDate, string]> = [
			[YESTERDAY, "Daily/2026-12-30.md"],
			[TODAY, "Daily/2026-12-31.md"],
			[LEAP_DAY, "Daily/2024-02-29.md"],
		];
		for (const [date, path] of expected) {
			expect(source.pathFor(date)).toBe(path);
			expect(source.match(path)).toEqual(date);
		}

		expect(source.match("Daily/2026-02-29.md")).toBeNull();
		expect(source.match("Other/2026-12-31.md")).toBeNull();
		expect(source.match("Daily/2026-12-31T0900.md")).toBeNull();
	});

	it("reports when the daily notes plugin is disabled", () => {
		const source = coreSource(appWithPlugin({ enabled: false, instance: { options: {} } }));

		const reason = source.unavailable();
		expect(typeof reason).toBe("string");
		expect(reason ?? "").toContain("off");
		expect(source.match("2026-12-31.md")).toBeNull();
		expect(() => source.pathFor(TODAY)).toThrow(reason ?? "");
	});

	it("reports when the internal plugin API or plugin is missing", () => {
		const apps = [
			{} as unknown as App,
			{ internalPlugins: {} } as unknown as App,
			{ internalPlugins: { getPluginById: 42 } } as unknown as App,
			appWithPlugin(undefined),
			appWithPlugin(null),
		];

		for (const app of apps) {
			const source = coreSource(app);
			const reason = source.unavailable();
			expect(typeof reason).toBe("string");
			expect(reason ?? "").toContain("cannot be read");
			expect(source.match("2026-12-31.md")).toBeNull();
			expect(() => source.pathFor(TODAY)).toThrow(reason ?? "");
		}
	});

	it("reports unexpected option shapes instead of guessing", () => {
		const plugins: unknown[] = [
			"daily-notes",
			{},
			{ enabled: "true", instance: { options: {} } },
			{ instance: { options: {} } },
			{ enabled: true },
			{ enabled: true, instance: null },
			{ enabled: true, instance: { options: null } },
			{ enabled: true, instance: { options: [] } },
			{ enabled: true, instance: { options: { format: 42 } } },
			{ enabled: true, instance: { options: { format: null } } },
			{ enabled: true, instance: { options: { folder: 42 } } },
			{ enabled: true, instance: { options: { folder: ["Daily"] } } },
			{ enabled: true, instance: { options: { folder: null } } },
		];

		for (const plugin of plugins) {
			const source = coreSource(appWithPlugin(plugin));
			const reason = source.unavailable();
			expect(typeof reason).toBe("string");
			expect((reason ?? "").trim().length).toBeGreaterThan(0);
			expect(source.match("2026-12-31.md")).toBeNull();
			expect(() => source.pathFor(TODAY)).toThrow();
		}
	});

	it("returns the compile reason for an unsupported format token", () => {
		const source = coreSource(appWithOptions({ folder: "Daily", format: "dddd" }));
		const compiled = compileDailyPattern("Daily", "dddd");
		if (compiled.ok) {
			throw new Error("Expected dddd to be rejected");
		}

		expect(source.unavailable()).toBe(compiled.reason);
		expect(source.match("Daily/2026-12-31.md")).toBeNull();
		expect(() => source.pathFor(TODAY)).toThrow(compiled.reason);
	});

	it("reads settings again on every call", () => {
		let current: unknown = {
			enabled: true,
			instance: { options: { folder: "Daily", format: "YYYY-MM-DD" } },
		};
		const app = {
			internalPlugins: { getPluginById: () => current },
			fileManager: { getNewFileParent: () => ({ path: "/" }) },
		} as unknown as App;
		const source = coreSource(app);

		expect(source.pathFor(TODAY)).toBe("Daily/2026-12-31.md");

		current = {
			enabled: true,
			instance: { options: { folder: "Journal", format: "YYYY/MM/DD" } },
		};
		expect(source.pathFor(TODAY)).toBe("Journal/2026/12/31.md");
		expect(source.match("Journal/2026/12/31.md")).toEqual(TODAY);

		current = { enabled: false, instance: { options: {} } };
		expect(source.unavailable()).toContain("off");
		expect(source.match("Journal/2026/12/31.md")).toBeNull();

		current = {
			enabled: true,
			instance: { options: { folder: "Daily", format: "YYYY-MM-DD" } },
		};
		expect(source.unavailable()).toBeNull();
		expect(source.pathFor(TODAY)).toBe("Daily/2026-12-31.md");
	});

	it("works with a deeply frozen app and never writes settings", () => {
		const app = deepFreeze({
			internalPlugins: {
				getPluginById: () => ({
					enabled: true,
					instance: { options: { folder: " /Daily/ ", format: " YYYY-MM-DD " } },
				}),
			},
			fileManager: { getNewFileParent: () => ({ path: "/" }) },
		} as unknown) as App;
		const source = coreSource(app);

		expect(source.unavailable()).toBeNull();
		expect(source.match("Daily/2026-12-31.md")).toEqual(TODAY);
		expect(source.pathFor(TODAY)).toBe("Daily/2026-12-31.md");
	});

	it("never calls methods on the plugin instance", () => {
		const instance = {
			options: { folder: "Daily", format: "YYYY-MM-DD" },
			getDailyNote() {
				throw new Error("getDailyNote was called");
			},
			createDailyNote() {
				throw new Error("createDailyNote was called");
			},
			getDateFormat() {
				throw new Error("getDateFormat was called");
			},
			getFolder() {
				throw new Error("getFolder was called");
			},
		};
		const source = coreSource(appWithPlugin({ enabled: true, instance }));

		expect(source.unavailable()).toBeNull();
		expect(source.match("Daily/2026-12-31.md")).toEqual(TODAY);
		expect(source.pathFor(TODAY)).toBe("Daily/2026-12-31.md");
	});
});
