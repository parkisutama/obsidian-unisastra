// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2027 Parkis Utama

import { afterEach, expect, it, vi } from "vitest";

const notices = vi.hoisted(() => [] as string[]);

vi.mock("obsidian", () => {
	class Base {}
	return {
		AbstractInputSuggest: Base,
		Component: Base,
		editorInfoField: {},
		editorLivePreviewField: {},
		FuzzySuggestModal: Base,
		ItemView: Base,
		MarkdownView: Base,
		Modal: Base,
		Notice: class {
			constructor(message: string) {
				notices.push(message);
			}
		},
		Platform: { isMobile: false },
		PluginSettingTab: Base,
		Setting: Base,
		SettingGroup: Base,
		SuggestModal: Base,
	};
});

import { DEFAULT_SETTINGS, type UnisastraSettings } from "@/capabilities/settings";
import UnisastraCore from "@/lib";

const DATA = "plugins/unisastra/data.json";
const BACKUP = `${DATA}.bak`;
const LEGACY_CURSORS = "plugins/unisastra/cursor-positions.json";

function setup(initial: Record<string, string>) {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	const files = new Map(Object.entries(initial));
	const adapter = {
		exists: (path: string) => Promise.resolve(files.has(path)),
		read: (path: string) => Promise.resolve(files.get(path) ?? ""),
		copy: vi.fn((from: string, to: string) => {
			files.set(to, files.get(from) ?? "");
			return Promise.resolve();
		}),
	};
	const workspace = {
		containerEl: { ownerDocument: { querySelectorAll: () => [], querySelector: () => null } },
		getLeavesOfType: () => [],
		on: () => ({}),
		trigger: vi.fn(),
		updateOptions: vi.fn(),
	};
	const saveData = vi.fn((settings: UnisastraSettings) => {
		files.set(DATA, JSON.stringify(settings));
		return Promise.resolve();
	});
	const core = new UnisastraCore(
		{ app: { vault: { adapter }, workspace }, manifest: { dir: "plugins/unisastra" } } as never,
		// Obsidian logs a parse failure and returns nothing.
		() => {
			const text = files.get(DATA);
			if (text === undefined) return Promise.resolve(null);
			try {
				return Promise.resolve(JSON.parse(text));
			} catch {
				return Promise.resolve(undefined as never);
			}
		},
		saveData,
	);
	const load = vi.fn();
	const feature = (settingKey: string) => ({
		settingKey,
		load: () => load(settingKey),
		getSettingValue: () => {
			const [group, key] = settingKey.split(".");
			return (core.settings as never as Record<string, Record<string, unknown>>)[group][key];
		},
	});
	Object.assign(core, {
		features: {
			general: {
				"general.isSidebarEqualResizeEnabled": { ...feature("general.version"), refresh: vi.fn() },
			},
			dimming: { a: feature("dimming.dimmedOpacity"), b: feature("dimming.isDimUnfocusedEnabled") },
		},
		calloutStyles: { update: () => false },
		foldPersistence: { refresh: vi.fn() },
		toolbar: { refresh: vi.fn() },
		writingModeContext: { targets: () => [] },
	});
	return {
		adapter,
		core,
		files,
		load,
		saveData,
		start: async () => {
			await core.loadSettings();
			await core.saveSettings();
			Object.assign(core, { active: true });
		},
		stored: () => JSON.parse(files.get(DATA) ?? "null") as UnisastraSettings,
	};
}

const withOpacity = (dimmedOpacity: number) => {
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.dimming.dimmedOpacity = dimmedOpacity;
	return JSON.stringify(settings);
};

afterEach(() => {
	notices.length = 0;
	vi.restoreAllMocks();
});

it("starts a new installation with defaults, no backup and no notice", async () => {
	const { files, start, stored } = setup({});
	await start();
	expect(stored().dimming).toEqual(DEFAULT_SETTINGS.dimming);
	expect(files.has(BACKUP)).toBe(false);
	expect(notices).toEqual([]);
});

it("still migrates settings and cursor positions from before 1.2.0", async () => {
	const { core, files, start } = setup({
		[DATA]: JSON.stringify({ dimmedOpacity: 0.6 }),
		[LEGACY_CURSORS]: JSON.stringify({ "a.md": { from: 1, to: 2 } }),
	});
	await start();
	expect(core.settings.dimming.dimmedOpacity).toBe(0.6);
	expect(core.settings.restoreCursorPosition.cursorPositions["a.md"]).toEqual({ from: 1, to: 2 });
	expect(files.has(BACKUP)).toBe(false);
});

it.each(['{"general": {broken', "", "[]", "null"])(
	"keeps an exact copy of unreadable settings %j before writing defaults",
	async (damaged) => {
		const { files, start, stored } = setup({ [DATA]: damaged });
		await start();
		expect(files.get(BACKUP)).toBe(damaged);
		expect(stored().dimming).toEqual(DEFAULT_SETTINGS.dimming);
		expect(notices).toEqual([expect.stringContaining("data.json.bak")]);
	},
);

it("writes nothing when another backup is already there", async () => {
	const { core, files, saveData, start } = setup({ [DATA]: "{new", [BACKUP]: "{old" });
	await start();
	await core.saveSettings();
	expect(saveData).not.toHaveBeenCalled();
	expect([files.get(DATA), files.get(BACKUP)]).toEqual(["{new", "{old"]);
	expect(notices).toHaveLength(1);
});

it("writes nothing when the backup fails", async () => {
	const { adapter, files, saveData, start } = setup({ [DATA]: "{broken" });
	adapter.copy.mockRejectedValueOnce(new Error("disk full"));
	await start();
	expect(saveData).not.toHaveBeenCalled();
	expect(files.get(DATA)).toBe("{broken");
});

it("applies settings changed on disk and keeps them in later saves", async () => {
	const { core, files, load, start, stored } = setup({ [DATA]: withOpacity(0.25) });
	await start();
	files.set(DATA, withOpacity(0.7));
	await core.reloadSettings();
	expect(load.mock.calls).toEqual([["dimming.dimmedOpacity"]]);
	core.settings.restoreCursorPosition.cursorPositions["a.md"] = { anchor: 3, head: 3 };
	await core.saveSettings();
	expect(stored().dimming.dimmedOpacity).toBe(0.7);
	expect(stored().restoreCursorPosition.cursorPositions["a.md"]).toEqual({ anchor: 3, head: 3 });
});

it("drops saves that were waiting when the file changed", async () => {
	const { core, files, saveData, start, stored } = setup({ [DATA]: withOpacity(0.25) });
	await start();
	saveData.mockClear();
	files.set(DATA, withOpacity(0.7));
	const before = core.saveSettings();
	const reload = core.reloadSettings();
	const during = core.saveSettings();
	await Promise.all([before, reload, during]);
	expect(saveData).not.toHaveBeenCalled();
	expect(stored().dimming.dimmedOpacity).toBe(0.7);
	expect(core.settings.dimming.dimmedOpacity).toBe(0.7);
});

it("keeps the settings in memory when the changed file is unreadable", async () => {
	const { core, files, load, start, stored } = setup({ [DATA]: withOpacity(0.4) });
	await start();
	files.set(DATA, "{half");
	await core.reloadSettings();
	expect(core.settings.dimming.dimmedOpacity).toBe(0.4);
	expect(files.get(BACKUP)).toBe("{half");
	expect(load).not.toHaveBeenCalled();
	await core.saveSettings();
	expect(stored().dimming.dimmedOpacity).toBe(0.4);
});

it("ignores a change that arrives after unloading", async () => {
	const { core, files, start } = setup({ [DATA]: withOpacity(0.25) });
	await start();
	Object.assign(core, { active: false });
	files.set(DATA, withOpacity(0.7));
	await core.reloadSettings();
	expect(core.settings.dimming.dimmedOpacity).toBe(0.25);
});
