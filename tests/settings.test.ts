// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Vault } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import {
	applyStartupMigrations,
	DEFAULT_SETTINGS,
	getSettingByPath,
	setSettingByPath,
	type UnisastraSettings,
} from "@/capabilities/settings";

const createVault = (cursorPositions?: Record<string, unknown>) =>
	({
		adapter: {
			exists: vi.fn().mockResolvedValue(cursorPositions !== undefined),
			read: vi.fn().mockResolvedValue(JSON.stringify(cursorPositions ?? {})),
		},
	}) as unknown as Vault;

describe("settings defaults and migrations", () => {
	it("loads a data.json that still holds the removed list keyboard flags", async () => {
		const stale = {
			isKeyboardOpsEnabled: true,
			isCursorStickEnabled: true,
			isSmartEnterEnabled: true,
			isSmartTabEnabled: true,
			isSmartSelectEnabled: true,
			isOutlinerEnabled: false,
		};
		const loaded = await applyStartupMigrations(
			{ general: {}, outliner: stale } as unknown as Partial<UnisastraSettings>,
			createVault(),
			".obsidian/plugins/unisastra",
		);

		expect(loaded.outliner.isOutlinerEnabled).toBe(false);
		expect(loaded.outliner.isSidebarOutlineEnabled).toBe(
			DEFAULT_SETTINGS.outliner.isSidebarOutlineEnabled,
		);
	});

	it("preserves the retired announcement setting in existing data", async () => {
		expect(DEFAULT_SETTINGS.general.isAnnounceUpdatesEnabled).toBe(false);

		const migrated = await applyStartupMigrations(
			{
				general: { isAnnounceUpdatesEnabled: true },
			} as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);
		expect(migrated.general.isAnnounceUpdatesEnabled).toBe(true);
	});

	it("defaults sidebar synchronization off and preserves an explicit preference", async () => {
		expect(DEFAULT_SETTINGS.general.isSidebarEqualResizeEnabled).toBe(false);
		for (const value of [undefined, false, true]) {
			const general = value === undefined ? {} : { isSidebarEqualResizeEnabled: value };
			const settings = await applyStartupMigrations(
				{ general } as Partial<UnisastraSettings>,
				createVault(),
				"plugins/unisastra",
			);
			expect(settings.general.isSidebarEqualResizeEnabled).toBe(value ?? false);
		}
		const legacy = await applyStartupMigrations({}, createVault(), "plugins/unisastra");
		expect(legacy.general.isSidebarEqualResizeEnabled).toBe(false);
	});
	it("matches the maintainer's complete default recipe matrix", () => {
		const enabled = Object.fromEntries(
			Object.entries(DEFAULT_SETTINGS.writingMode.presets).map(([mode, preset]) => [
				mode,
				Object.entries(preset)
					.filter(([, value]) => value)
					.map(([key]) => key)
					.sort(),
			]),
		);
		expect(enabled).toEqual({
			normal: ["outliner"],
			idea: ["hemingwayMode", "outliner", "writingFocus"],
			writing: ["dimming", "typewriter", "writingFocus"],
			editing: ["currentLine", "maxChars", "showWhitespace"],
			journaling: ["outliner", "typewriter"],
		});
		expect(DEFAULT_SETTINGS.writingMode.activeMode).toBe("none");
	});

	it("gives fresh settings the JF-09 Journaling default", async () => {
		const fresh = await applyStartupMigrations(
			{ general: {} } as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);
		expect(fresh.writingMode.presets.journaling).toEqual(
			DEFAULT_SETTINGS.writingMode.presets.journaling,
		);
	});

	const loadPreset = (journaling: Record<string, boolean>) =>
		applyStartupMigrations(
			{
				general: {},
				writingMode: { presets: { journaling } },
			} as unknown as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);

	it("loads a stored journaling preset with Current Line on and Typewriter off unchanged", async () => {
		const stored = {
			currentLine: true,
			dimming: false,
			hemingwayMode: false,
			maxChars: false,
			outliner: true,
			showWhitespace: false,
			typewriter: false,
			writingFocus: false,
		};
		const first = await loadPreset(stored);
		expect(first.writingMode.presets.journaling).toEqual(stored);
		const second = await loadPreset(
			JSON.parse(JSON.stringify(first.writingMode.presets.journaling)),
		);
		expect(second.writingMode.presets.journaling).toEqual(stored);
	});

	it("loads a stored journaling preset with Current Line off and Typewriter off unchanged", async () => {
		const stored = {
			currentLine: false,
			dimming: false,
			hemingwayMode: false,
			maxChars: false,
			outliner: false,
			showWhitespace: false,
			typewriter: false,
			writingFocus: false,
		};
		const first = await loadPreset(stored);
		expect(first.writingMode.presets.journaling).toEqual(stored);
		const second = await loadPreset(
			JSON.parse(JSON.stringify(first.writingMode.presets.journaling)),
		);
		expect(second.writingMode.presets.journaling).toEqual(stored);
	});

	it("fills missing stored journaling preset fields with the current defaults", async () => {
		const loaded = await loadPreset({ outliner: false });
		expect(loaded.writingMode.presets.journaling).toEqual({
			...DEFAULT_SETTINGS.writingMode.presets.journaling,
			outliner: false,
		});
	});

	it("preserves explicit old recipes while filling missing values with new defaults", async () => {
		const migrated = await applyStartupMigrations(
			{
				general: { ...DEFAULT_SETTINGS.general },
				restoreCursorPosition: {
					isRestoreCursorPositionEnabled: true,
					cursorPositions: { "Draft.md": { ch: 4, line: 2 } },
				},
				typewriter: {
					...DEFAULT_SETTINGS.typewriter,
					isTypewriterScrollEnabled: false,
				},
				writingMode: {
					activeMode: "normal",
					presets: {
						normal: { outliner: false },
						writing: { hemingwayMode: true },
					},
				},
			} as unknown as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);
		expect(migrated.writingMode.presets.normal.outliner).toBe(false);
		expect(migrated.writingMode.presets.writing.hemingwayMode).toBe(true);
		expect(migrated.writingMode.presets.writing.typewriter).toBe(true);
		expect(migrated.writingMode.activeMode).toBe("normal");
		expect(migrated.typewriter.isTypewriterScrollEnabled).toBe(false);
		expect(migrated.restoreCursorPosition.cursorPositions).toEqual({
			"Draft.md": { ch: 4, line: 2 },
		});
		expect(migrated.writingMode.rememberNotes).toBe(false);
		expect(migrated.writingMode.noteModes).toEqual({});
	});

	it.each([true, false])(
		"retains valid note preferences with rememberNotes %s",
		async (rememberNotes) => {
			const noteModes = {
				"Drafts/Chapter 1.md": "idea",
				"Drafts/Chapter 2.md": "none",
				"Unknown.md": "unknown",
				"Broken.md": true,
				"": "writing",
				"/Absolute.md": "writing",
				"Drafts/../Relative.md": "writing",
				"Drafts//Nested.md": "writing",
				"Drafts\\Backslash.md": "writing",
				["__proto__"]: "writing",
			};
			const settings = await applyStartupMigrations(
				{ general: {}, writingMode: { rememberNotes, noteModes } } as never,
				createVault(),
				"plugins/unisastra",
			);

			expect(settings.writingMode.rememberNotes).toBe(rememberNotes);
			expect(settings.writingMode.noteModes).toEqual({
				"Drafts/Chapter 1.md": "idea",
				"Drafts/Chapter 2.md": "none",
				"Unknown.md": "unknown",
			});
			settings.writingMode.noteModes["Drafts/Chapter 1.md"] = "editing";
			expect(noteModes["Drafts/Chapter 1.md"]).toBe("idea");
		},
	);

	it.each([null, [], "Draft.md"])(
		"defaults malformed note preferences from %j",
		async (noteModes) => {
			const settings = await applyStartupMigrations(
				{ general: {}, writingMode: { rememberNotes: "true", noteModes } } as never,
				createVault(),
				"plugins/unisastra",
			);

			expect(settings.writingMode.rememberNotes).toBe(false);
			expect(settings.writingMode.noteModes).toEqual({});
		},
	);
	it("adds opt-in toolbar defaults without sharing mutable values", async () => {
		const oldSettings = { general: { ...DEFAULT_SETTINGS.general } };
		const first = await applyStartupMigrations(oldSettings, createVault(), "plugins/unisastra");
		const second = await applyStartupMigrations(oldSettings, createVault(), "plugins/unisastra");
		expect(first.toolbar.enabled).toBe(false);
		expect(first.toolbar.timers.sessionPrefix).toBe("Sesi:");
		first.toolbar.buttonOrder.reverse();
		first.toolbar.timers.sessionPrefix = "Changed";
		expect(second.toolbar.buttonOrder[0]).toBe("bold");
		expect(second.toolbar.timers.sessionPrefix).toBe("Sesi:");
	});

	it.each([
		[undefined, true],
		["no", true],
		[0, true],
		[true, true],
		[false, false],
	])("reads dockDimWhileTyping %j from stored data as %s", async (stored, expected) => {
		const settings = await applyStartupMigrations(
			{
				general: { ...DEFAULT_SETTINGS.general },
				toolbar: { dockEnabled: true, dockDimWhileTyping: stored },
			} as never,
			createVault(),
			"plugins/unisastra",
		);
		expect(settings.toolbar.dockDimWhileTyping).toBe(expected);
	});

	it.each([
		["disabled", false, "dock", true, false, false, "dock"],
		["floating", true, "floating", false, false, true, "floating"],
		["dock auto-hide", true, "dock", false, true, false, "dock"],
		["dock persistent", true, "floating", true, true, false, "dock"],
	])(
		"migrates the %s toolbar profile",
		async (_label, enabled, mode, dockAlwaysVisible, dockEnabled, selectionEnabled, projectedMode) => {
			const settings = await applyStartupMigrations(
				{
					general: { ...DEFAULT_SETTINGS.general },
					toolbar: {
						enabled,
						mode,
						dockAlwaysVisible,
						buttonOrder: ["link", "italic", "link"],
						smartUrl: true,
						timers: {
							sessionVisible: false,
							fileVisible: true,
							sessionPrefix: "Draft:",
							filePrefix: "Note:",
							updateIntervalSeconds: 12,
						},
					},
				} as never,
				createVault(),
				"plugins/unisastra",
			);

			expect(settings.toolbar).toMatchObject({
				dockEnabled,
				selectionEnabled,
				enabled,
				mode: projectedMode,
				dockAlwaysVisible,
				dockStyle: "panel",
				smartUrl: true,
				timers: {
					sessionVisible: false,
					fileVisible: true,
					sessionPrefix: "Draft:",
					filePrefix: "Note:",
					updateIntervalSeconds: 12,
				},
			});
			expect(settings.toolbar.buttonOrder).toEqual([
				"link",
				"italic",
				"bold",
				"strikethrough",
				"code",
				"highlight",
				"heading",
				"callout",
			]);
			for (const mode of ["none", "normal", "idea", "writing", "editing"] as const) {
				expect(settings.toolbar.actionsByMode[mode]).toEqual(settings.toolbar.buttonOrder);
			}
			expect(settings.toolbar.actionsByMode.journaling).toEqual([
				"new-journal-entry",
				"set-journal-duration",
				"open-journal-today",
				...settings.toolbar.buttonOrder,
			]);
			settings.toolbar.actionsByMode.none.pop();
			expect(settings.toolbar.actionsByMode.normal).toEqual(settings.toolbar.buttonOrder);
		},
	);

	it.each([
		[{ enabled: true, mode: "floating", selectionEnabled: false }, false, false, "floating"],
		[{ enabled: true, mode: "dock", dockEnabled: false }, false, false, "dock"],
		[{ enabled: true, mode: "dock", selectionEnabled: true }, true, true, "dock"],
		[{ enabled: true, mode: "floating", dockEnabled: true }, true, true, "dock"],
		[{ enabled: false, mode: "dock", selectionEnabled: true }, false, true, "floating"],
		[{ enabled: false, mode: "floating", dockEnabled: true }, true, false, "dock"],
		[
			{
				enabled: true,
				mode: "floating",
				dockAlwaysVisible: true,
				dockEnabled: false,
				selectionEnabled: false,
			},
			false,
			false,
			"floating",
		],
	])(
		"keeps partial flags and action lists stable across two load/save cycles for %j",
		async (flags, dockEnabled, selectionEnabled, mode) => {
			const loaded = await applyStartupMigrations(
				{
					general: { ...DEFAULT_SETTINGS.general },
					toolbar: {
						...flags,
						dockStyle: "unibody",
						buttonOrder: ["highlight"],
						actionsByMode: {
							none: [],
							writing: ["italic", "italic", "unrecognized"],
							editing: "bold",
							journaling: [
								"new-journal-entry",
								"set-journal-duration",
								"open-journal-today",
								"extract-journal-entry",
							],
						},
					},
				} as never,
				createVault(),
				"plugins/unisastra",
			);

			expect(loaded.toolbar).toMatchObject({
				dockEnabled,
				selectionEnabled,
				enabled: dockEnabled || selectionEnabled,
				mode,
				dockStyle: "unibody",
				actionsByMode: {
					none: [],
					writing: ["italic"],
					editing: loaded.toolbar.buttonOrder,
					journaling: [
						"new-journal-entry",
						"set-journal-duration",
						"open-journal-today",
						"extract-journal-entry",
					],
				},
			});
			let reloaded = loaded;
			for (let cycle = 0; cycle < 2; cycle += 1) {
				reloaded = await applyStartupMigrations(
					JSON.parse(JSON.stringify(reloaded)),
					createVault(),
					"plugins/unisastra",
				);
				expect(reloaded.toolbar).toEqual(loaded.toolbar);
			}
		},
	);

	it("adds opt-in callout defaults through the same startup migration path", async () => {
		const oldSettings = { general: { ...DEFAULT_SETTINGS.general } };
		const settings = await applyStartupMigrations(oldSettings, createVault(), "plugins/unisastra");
		expect(settings.callouts.outputMode).toBe("obsidian");
		expect(settings.callouts.entries.length).toBeGreaterThan(0);
	});

	it("normalizes malformed nested toolbar settings while preserving old values", async () => {
		const settings = await applyStartupMigrations(
			{
				general: { ...DEFAULT_SETTINGS.general },
				typewriter: { ...DEFAULT_SETTINGS.typewriter, typewriterOffset: 0.73 },
				toolbar: {
					enabled: true,
					mode: "unknown",
					buttonOrder: ["link", "link", "unknown"],
					timers: {
						sessionPrefix: "  ",
						filePrefix: "File\nBad",
						fileVisible: false,
						updateIntervalSeconds: 9001,
					},
				},
			} as never,
			createVault(),
			"plugins/unisastra",
		);
		expect(settings.typewriter.typewriterOffset).toBe(0.73);
		expect(settings.toolbar.mode).toBe("floating");
		expect(settings.toolbar.buttonOrder[0]).toBe("link");
		expect(settings.toolbar.buttonOrder).toHaveLength(8);
		expect(settings.toolbar.timers).toEqual({
			sessionVisible: true,
			fileVisible: false,
			sessionPrefix: "Sesi:",
			filePrefix: "File:",
			updateIntervalSeconds: 300,
		});
	});
	it("clamps the timer update interval to a valid range", async () => {
		const tooLow = await applyStartupMigrations(
			{
				general: { ...DEFAULT_SETTINGS.general },
				toolbar: { timers: { updateIntervalSeconds: -5 } },
			} as never,
			createVault(),
			"plugins/unisastra",
		);
		expect(tooLow.toolbar.timers.updateIntervalSeconds).toBe(1);

		const malformed = await applyStartupMigrations(
			{
				general: { ...DEFAULT_SETTINGS.general },
				toolbar: { timers: { updateIntervalSeconds: "not a number" } },
			} as never,
			createVault(),
			"plugins/unisastra",
		);
		expect(malformed.toolbar.timers.updateIntervalSeconds).toBe(1);
	});
	it("keeps typed dotted-path access in sync with defaults", () => {
		const settings = structuredClone(DEFAULT_SETTINGS);

		expect(getSettingByPath(settings, "typewriter.isTypewriterScrollEnabled")).toBe(true);
		expect(getSettingByPath(settings, "compatibility.isGFMAnchorCompatibilityEnabled")).toBe(true);

		setSettingByPath(settings, "typewriter.typewriterOffset", 0.42);

		expect(getSettingByPath(settings, "typewriter.typewriterOffset")).toBe(0.42);
	});

	it("migrates legacy flat settings and cursor positions", async () => {
		const migrated = await applyStartupMigrations(
			{
				isTypewriterScrollEnabled: false,
				typewriterOffset: 0.65,
				isDimUnfocusedEnabled: true,
				version: "1.1.0",
			},
			createVault({ "Draft.md": { ch: 4, line: 2 } }),
			".obsidian/plugins/unisastra",
		);

		expect(migrated.general.version).toBe("1.1.0");
		expect(migrated.typewriter.isTypewriterScrollEnabled).toBe(false);
		expect(migrated.typewriter.typewriterOffset).toBe(0.65);
		expect(migrated.dimming.isDimUnfocusedEnabled).toBe(true);
		expect(migrated.restoreCursorPosition.cursorPositions).toEqual({
			"Draft.md": { ch: 4, line: 2 },
		});
		expect(migrated.writingMode.rememberNotes).toBe(false);
		expect(migrated.writingMode.noteModes).toEqual({});
		expect(migrated.showWhitespace).toEqual(DEFAULT_SETTINGS.showWhitespace);
		expect(migrated.compatibility).toEqual(DEFAULT_SETTINGS.compatibility);
	});

	it.each([
		["an array", [{ ch: 1, line: 1 }]],
		["a string", "Draft.md"],
		["a number", 7],
		["null", null],
	])("ignores a legacy cursor file that holds %s", async (_label, content) => {
		const migrated = await applyStartupMigrations(
			{ version: "1.1.0" },
			createVault(content as unknown as Record<string, unknown>),
			".obsidian/plugins/unisastra",
		);

		expect(migrated.restoreCursorPosition.cursorPositions).toEqual({});
	});

	it("keeps only the legacy cursor entries that are objects", async () => {
		const migrated = await applyStartupMigrations(
			{ version: "1.1.0" },
			createVault({
				"Draft.md": { ch: 4, line: 2 },
				"Broken.md": "4:2",
				"Empty.md": null,
				"List.md": [4, 2],
			}),
			".obsidian/plugins/unisastra",
		);

		expect(migrated.restoreCursorPosition.cursorPositions).toEqual({
			"Draft.md": { ch: 4, line: 2 },
		});
	});

	it("deep-merges modern settings with newly introduced defaults", async () => {
		const migrated = await applyStartupMigrations(
			{
				general: {
					...DEFAULT_SETTINGS.general,
					version: "1.2.0",
				},
				typewriter: {
					...DEFAULT_SETTINGS.typewriter,
					typewriterOffset: 0.25,
				},
			} satisfies Partial<UnisastraSettings>,
			createVault(),
			".obsidian/plugins/unisastra",
		);

		expect(migrated.general.version).toBe("1.2.0");
		expect(migrated.typewriter.typewriterOffset).toBe(0.25);
		expect(migrated.outliner).toEqual(DEFAULT_SETTINGS.outliner);
		expect(migrated.blockId).toEqual(DEFAULT_SETTINGS.blockId);
		expect(migrated.compatibility).toEqual(DEFAULT_SETTINGS.compatibility);
	});

	it("deep-merges writing mode presets with newly introduced defaults", async () => {
		const migrated = await applyStartupMigrations(
			{
				general: {
					...DEFAULT_SETTINGS.general,
					version: "1.2.0",
				},
				writingMode: {
					activeMode: "writing",
					presets: {
						idea: {
							currentLine: false,
							dimming: false,
							hemingwayMode: true,
							maxChars: false,
							outliner: false,
							showWhitespace: false,
							typewriter: false,
						},
						writing: {
							currentLine: false,
							dimming: false,
							hemingwayMode: false,
							maxChars: false,
							outliner: false,
							showWhitespace: false,
							typewriter: false,
						},
						editing: {
							currentLine: true,
							dimming: false,
							hemingwayMode: false,
							maxChars: true,
							outliner: false,
							showWhitespace: true,
							typewriter: false,
						},
					},
				},
			} as Partial<UnisastraSettings>,
			createVault(),
			".obsidian/plugins/unisastra",
		);

		expect(migrated.writingMode.activeMode).toBe("writing");
		expect(migrated.writingMode.presets.writing.hemingwayMode).toBe(false);
		expect(migrated.writingMode.presets.idea.outliner).toBe(false);
		expect(migrated.writingMode.presets.idea.writingFocus).toBe(true);
		expect(migrated.writingMode.presets.writing.writingFocus).toBe(true);
		expect(migrated.writingMode.presets.editing.writingFocus).toBe(false);
		expect(migrated.writingMode.presets.normal).toEqual({
			currentLine: false,
			dimming: false,
			hemingwayMode: false,
			maxChars: false,
			outliner: true,
			showWhitespace: false,
			typewriter: false,
			writingFocus: false,
		});
	});

	it("never writes into DEFAULT_SETTINGS when data lacks a group", async () => {
		const snapshot = structuredClone(DEFAULT_SETTINGS);

		const migrated = await applyStartupMigrations(
			{ general: {} } as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);
		migrated.foldPersist.foldState["note.md"] = { block: true };
		migrated.writingMode.presets.idea.writingFocus =
			!migrated.writingMode.presets.idea.writingFocus;
		migrated.writingMode.noteModes["note.md"] = "idea";

		expect(DEFAULT_SETTINGS).toEqual(snapshot);
		const reloaded = await applyStartupMigrations(
			{ general: {} } as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);
		expect(reloaded.foldPersist.foldState).toEqual({});
		expect(reloaded.writingMode.noteModes).toEqual({});
	});

	it("never writes into DEFAULT_SETTINGS when migrating the legacy format", async () => {
		const snapshot = structuredClone(DEFAULT_SETTINGS);

		const migrated = await applyStartupMigrations({}, createVault(), "plugins/unisastra");
		migrated.foldPersist.foldState["note.md"] = { block: true };
		migrated.writingMode.presets.idea.writingFocus =
			!migrated.writingMode.presets.idea.writingFocus;
		migrated.writingMode.noteModes["note.md"] = "idea";

		expect(DEFAULT_SETTINGS).toEqual(snapshot);
	});
});

describe("JM-01 journaling settings", () => {
	const load = (data: unknown) =>
		applyStartupMigrations(data as never, createVault(), "plugins/unisastra");
	const defaults = {
		source: "custom",
		folder: "Daily",
		pattern: "YYYY-MM-DD",
		autoDetect: false,
		autoTime: "desktop",
	};
	const recipe = DEFAULT_SETTINGS.writingMode.presets.editing;

	it("adds the preset and group to old data without altering it or activating anything", async () => {
		const flipped = Object.fromEntries(Object.entries(recipe).map(([key, on]) => [key, !on]));
		const presets = { idea: flipped, writing: flipped, editing: flipped, normal: flipped };
		const old = {
			general: {},
			typewriter: { isTypewriterScrollEnabled: false },
			outliner: { isOutlinerEnabled: false },
			restoreCursorPosition: { cursorPositions: { "Draft.md": { ch: 4, line: 2 } } },
			writingMode: {
				activeMode: "writing",
				rememberNotes: true,
				noteModes: { "Draft.md": "idea" },
				presets,
			},
		};

		const loaded = await load(structuredClone(old));

		expect(loaded.writingMode.presets).toEqual({
			...presets,
			journaling: DEFAULT_SETTINGS.writingMode.presets.journaling,
		});
		expect(loaded.journaling).toEqual(defaults);
		expect(loaded.writingMode.activeMode).toBe("writing");
		expect(loaded.writingMode.noteModes).toEqual(old.writingMode.noteModes);
		expect(loaded.restoreCursorPosition.cursorPositions).toEqual(
			old.restoreCursorPosition.cursorPositions,
		);
		expect(loaded.typewriter.isTypewriterScrollEnabled).toBe(false);
		expect(loaded.outliner.isOutlinerEnabled).toBe(false);
		expect(loaded.currentLine.isHighlightCurrentLineEnabled).toBe(false);
	});

	it.each([
		["old data", { general: {} }],
		["legacy flat data", {}],
	])("keeps %s stable across two load/save cycles", async (_label, data) => {
		const first = await load(data);
		expect(first.journaling).toEqual(defaults);
		let reloaded = first;
		for (let cycle = 0; cycle < 2; cycle += 1) {
			reloaded = await load(JSON.parse(JSON.stringify(reloaded)));
			expect(reloaded.journaling).toEqual(first.journaling);
			expect(reloaded.writingMode).toEqual(first.writingMode);
		}
	});

	it("keeps valid journaling choices and a custom recipe", async () => {
		const journaling = {
			source: "navigator",
			folder: "timeline/journal",
			pattern: "YYYY/YYYY-MM-DD",
			autoDetect: true,
			autoTime: "all",
		};
		const custom = { ...recipe, typewriter: true };
		const loaded = await load({
			general: {},
			journaling,
			writingMode: { presets: { journaling: custom } },
		});
		expect(loaded.journaling).toEqual(journaling);
		expect(loaded.writingMode.presets.journaling).toEqual(custom);
		expect(loaded.writingMode.presets.editing).toEqual(recipe);
	});

	it.each([
		["null", null],
		["a string", "Daily"],
		["an array", ["core"]],
		["wrong types", { source: "periodic", folder: 7, pattern: null, autoDetect: "true" }],
	])("defaults a journaling group that is %s", async (_label, journaling) => {
		expect((await load({ general: {}, journaling })).journaling).toEqual(defaults);
	});

	it("never shares the journaling group with the defaults", async () => {
		const loaded = await load({ general: {} });
		loaded.journaling.folder = "Changed";
		expect(DEFAULT_SETTINGS.journaling).toEqual(defaults);
	});
});

describe("journaling.autoTime", () => {
	const load = (journaling?: Record<string, unknown>) =>
		applyStartupMigrations(
			{ general: {}, journaling } as unknown as Partial<UnisastraSettings>,
			createVault(),
			"plugins/unisastra",
		);
	const stored = { source: "core", folder: "J", pattern: "DD", autoDetect: true };

	it("defaults to desktop for fresh and older data", async () => {
		expect((await load()).journaling.autoTime).toBe("desktop");
		expect((await load(stored)).journaling).toEqual({ ...stored, autoTime: "desktop" });
	});

	it.each(["off", "desktop", "all"])("keeps %s", async (autoTime) => {
		expect((await load({ ...stored, autoTime })).journaling).toEqual({ ...stored, autoTime });
	});

	it.each([true, "mobile", null, 1])("falls back from %j", async (autoTime) => {
		expect((await load({ ...stored, autoTime })).journaling).toEqual({
			...stored,
			autoTime: "desktop",
		});
	});
});
