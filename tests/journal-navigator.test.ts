// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { App } from "obsidian";
import { describe, expect, it } from "vitest";
import { coreSource } from "@/capabilities/features/journaling/core";
import type { LocalDate } from "@/capabilities/features/journaling/daily-path";
import { navigatorSource } from "@/capabilities/features/journaling/navigator";
import {
	type DailySource,
	resolveDate,
	resolvePath,
} from "@/capabilities/features/journaling/resolve";

const TODAY: LocalDate = { year: 2026, month: 12, day: 31 };
const YESTERDAY: LocalDate = { year: 2026, month: 12, day: 30 };
const TIMELINE_PATH = "timeline/2026/2026-12/2026-12-31.md";
const CORE_PLUGIN = {
	enabled: true,
	instance: { options: { folder: "Daily", format: "YYYY-MM-DD" } },
};

function navSettings(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		calendarIntegrationMode: "notebook-navigator",
		calendarCustomFilePattern: "YYYY/YYYY-MM/YYYY-MM-DD",
		vaultProfile: "work",
		vaultProfiles: [{ id: "work", periodicNotesFolder: "timeline" }],
		...overrides,
	};
}

function appWith(settings: unknown, corePlugin: unknown = CORE_PLUGIN): App {
	return {
		plugins: { plugins: { "notebook-navigator": { settings } } },
		internalPlugins: { getPluginById: () => corePlugin },
		fileManager: { getNewFileParent: () => ({ path: "/" }) },
	} as unknown as App;
}

function expectUnavailable(source: DailySource): string {
	const reason = source.unavailable();
	expect(typeof reason).toBe("string");
	const text = reason ?? "";
	expect(text.trim().length).toBeGreaterThan(0);
	expect(source.match(TIMELINE_PATH)).toBeNull();
	expect(() => source.pathFor(TODAY)).toThrow(text);
	return text;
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

describe("navigatorSource", () => {
	it("matches and formats the active profile folder with the nested daily pattern", () => {
		const source = navigatorSource(appWith(navSettings()));

		expect(source.id).toBe("navigator");
		expect(source.unavailable()).toBeNull();
		expect(source.match(TIMELINE_PATH)).toEqual(TODAY);
		expect(source.pathFor(TODAY)).toBe(TIMELINE_PATH);
		expect(source.match("timeline/2026/2026-12/2026-12-30.md")).toEqual(YESTERDAY);
		expect(source.pathFor(YESTERDAY)).toBe("timeline/2026/2026-12/2026-12-30.md");
		expect(source.match("timeline/2026/W53.md")).toBeNull();
	});

	it("strips one trailing .md case-insensitively and a leading slash from the pattern", () => {
		const source = navigatorSource(
			appWith(navSettings({ calendarCustomFilePattern: " /YYYY-MM-DD.MD " })),
		);

		expect(source.unavailable()).toBeNull();
		expect(source.pathFor(TODAY)).toBe("timeline/2026-12-31.md");
		expect(source.match("timeline/2026-12-31.md")).toEqual(TODAY);
	});

	it("treats a missing, blank or root profile folder as the vault root", () => {
		for (const periodicNotesFolder of [undefined, "", "   ", "/", " / "]) {
			const source = navigatorSource(
				appWith(
					navSettings({
						calendarCustomFilePattern: "YYYY-MM-DD",
						vaultProfiles: [{ id: "work", periodicNotesFolder }],
					}),
				),
			);

			expect(source.unavailable()).toBeNull();
			expect(source.pathFor(TODAY)).toBe("2026-12-31.md");
			expect(source.match("2026-12-31.md")).toEqual(TODAY);
		}
	});

	it("follows the active vault profile and falls back to the first profile", () => {
		const profiles = [
			{ id: "first", periodicNotesFolder: "first-notes" },
			{ id: "second", periodicNotesFolder: "second-notes" },
		];
		const active = navigatorSource(
			appWith(
				navSettings({
					calendarCustomFilePattern: "YYYY-MM-DD",
					vaultProfile: "second",
					vaultProfiles: profiles,
				}),
			),
		);
		expect(active.pathFor(TODAY)).toBe("second-notes/2026-12-31.md");

		for (const vaultProfile of ["missing", undefined]) {
			const first = navigatorSource(
				appWith(
					navSettings({
						calendarCustomFilePattern: "YYYY-MM-DD",
						vaultProfile,
						vaultProfiles: profiles,
					}),
				),
			);
			expect(first.pathFor(TODAY)).toBe("first-notes/2026-12-31.md");
		}
	});

	it("delegates to Core in daily-notes mode while keeping the navigator id", () => {
		const source = navigatorSource(
			appWith(navSettings({ calendarIntegrationMode: "daily-notes" }), {
				enabled: true,
				instance: { options: { folder: "Daily", format: "YYYY-MM-DD" } },
			}),
		);

		expect(source.id).toBe("navigator");
		expect(source.unavailable()).toBeNull();
		expect(source.match("Daily/2026-12-31.md")).toEqual(TODAY);
		expect(source.pathFor(TODAY)).toBe("Daily/2026-12-31.md");
	});

	it("follows Core being off in daily-notes mode with the same reason", () => {
		const app = appWith(navSettings({ calendarIntegrationMode: "daily-notes" }), {
			enabled: false,
			instance: { options: {} },
		});
		const source = navigatorSource(app);

		expect(source.id).toBe("navigator");
		const reason = expectUnavailable(source);
		expect(reason).toBe(coreSource(app).unavailable());
		expect(reason).toContain("off");
	});

	it("reports unavailable cases with plain reasons", () => {
		const apps: unknown[] = [
			{},
			{ plugins: {} },
			{ plugins: { plugins: {} } },
			{ plugins: { plugins: { "notebook-navigator": null } } },
			{ plugins: { plugins: { "notebook-navigator": {} } } },
			{ plugins: { plugins: { "notebook-navigator": { settings: null } } } },
			{ plugins: { plugins: { "notebook-navigator": { settings: [] } } } },
			{ plugins: { plugins: { "notebook-navigator": { settings: "off" } } } },
		];
		for (const app of apps) {
			const reason = expectUnavailable(navigatorSource(app as App));
			expect(reason).toContain("Notebook Navigator");
		}

		const settingsCases: unknown[] = [
			navSettings({ calendarIntegrationMode: "unknown" }),
			navSettings({ calendarIntegrationMode: undefined }),
			navSettings({ calendarIntegrationMode: 42 }),
			navSettings({ calendarCustomFilePattern: undefined }),
			navSettings({ calendarCustomFilePattern: 42 }),
			navSettings({ calendarCustomFilePattern: "" }),
			navSettings({ calendarCustomFilePattern: "   " }),
			navSettings({ calendarCustomFilePattern: ".md" }),
			navSettings({ calendarCustomFilePattern: "/" }),
			navSettings({ calendarCustomFilePattern: "YYYY-MM" }),
			navSettings({ vaultProfiles: undefined }),
			navSettings({ vaultProfiles: [] }),
			navSettings({ vaultProfiles: "timeline" }),
			navSettings({ vaultProfiles: [null] }),
			navSettings({ vaultProfiles: [{ id: "work", periodicNotesFolder: 42 }] }),
			navSettings({ vaultProfiles: [{ id: "work", periodicNotesFolder: null }] }),
		];
		for (const settings of settingsCases) {
			const source = navigatorSource({
				plugins: { plugins: { "notebook-navigator": { settings } } },
			} as unknown as App);
			expect(expectUnavailable(source).length).toBeGreaterThan(0);
		}

		expectUnavailable(
			navigatorSource({
				plugins: {
					plugins: {
						"notebook-navigator": {
							settings: navSettings({ calendarIntegrationMode: "daily-notes" }),
						},
					},
				},
			} as unknown as App),
		);
	});

	it("works with deeply frozen settings and never calls plugin methods or reads files", () => {
		const settings = navSettings();
		const plugin = {
			settings,
			getDayNotePath() {
				throw new Error("getDayNotePath was called");
			},
			getNearestDayNote() {
				throw new Error("getNearestDayNote was called");
			},
		};
		const app = deepFreeze({
			plugins: { plugins: { "notebook-navigator": plugin } },
			internalPlugins: { getPluginById: () => CORE_PLUGIN },
			fileManager: { getNewFileParent: () => ({ path: "/" }) },
			vault: {
				getAbstractFileByPath() {
					throw new Error("getAbstractFileByPath was called");
				},
			},
		} as unknown) as App;
		const source = navigatorSource(app);

		expect(source.unavailable()).toBeNull();
		expect(source.match(TIMELINE_PATH)).toEqual(TODAY);
		expect(source.pathFor(TODAY)).toBe(TIMELINE_PATH);
	});
});

describe("auto resolution with core and navigator", () => {
	it("merges matching sources into one destination", () => {
		const app = appWith(
			navSettings({
				calendarCustomFilePattern: "YYYY-MM-DD",
				vaultProfiles: [{ id: "work", periodicNotesFolder: "Daily" }],
			}),
		);
		const sources = [coreSource(app), navigatorSource(app)];

		expect(resolvePath("auto", sources, "Daily/2026-12-31.md")).toEqual({
			status: "match",
			date: TODAY,
			path: "Daily/2026-12-31.md",
			sources: ["core", "navigator"],
		});
		expect(resolveDate("auto", sources, TODAY)).toEqual({
			status: "match",
			date: TODAY,
			path: "Daily/2026-12-31.md",
			sources: ["core", "navigator"],
		});
	});

	it("reports ambiguous when Core and Navigator disagree", () => {
		const app = appWith(navSettings());
		const sources = [coreSource(app), navigatorSource(app)];
		const candidates = [
			{ source: "core", path: "Daily/2026-12-31.md" },
			{ source: "navigator", path: TIMELINE_PATH },
		];

		const byPath = resolvePath("auto", sources, "Daily/2026-12-31.md");
		expect(byPath.status).toBe("ambiguous");
		if (byPath.status === "ambiguous") {
			expect(byPath.candidates).toEqual(candidates);
		}

		const byDate = resolveDate("auto", sources, TODAY);
		expect(byDate.status).toBe("ambiguous");
		if (byDate.status === "ambiguous") {
			expect(byDate.candidates).toEqual(candidates);
		}
	});
});
