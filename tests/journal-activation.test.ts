// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorView } from "@codemirror/view";
import { MarkdownView, type TFile, type Workspace } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	dailyNoteDetector,
	dailySources,
	localDateOf,
	previewDailyPath,
} from "@/capabilities/features/journaling/activation";
import {
	customSource,
	type DailySource,
	resolvePath,
} from "@/capabilities/features/journaling/resolve";
import {
	WritingModeContext,
	type WritingModeTarget,
} from "@/capabilities/features/writing-modes/context";
import { WritingModeSessions } from "@/capabilities/features/writing-modes/sessions";
import { DEFAULT_SETTINGS, type UnisastraSettings } from "@/capabilities/settings";
import { renderJournalingSettings } from "@/components/journaling-settings";
import UnisastraCore from "@/lib";

interface Control {
	value: unknown;
	disabled: boolean;
	attributes: Record<string, string>;
	options: [string, string][];
	change: (value: unknown) => void;
}
interface Row {
	name: string;
	desc: string;
	attributes: Record<string, string>;
	control?: Control;
}
const ui = vi.hoisted(() => ({ rows: [] as unknown[] }));

vi.mock("@/gfm-anchor", () => ({
	createGFMAnchorLivePreviewExtension: () => [],
	registerGFMAnchorCompatibility: () => {},
}));
vi.mock("obsidian", () => {
	class Base {}
	class Setting {
		readonly row: Row = { name: "", desc: "", attributes: {} };
		readonly descEl = {
			setAttribute: (key: string, value: string) => {
				this.row.attributes[key] = value;
			},
		};
		constructor() {
			ui.rows.push(this.row);
		}
		setName(name: string) {
			this.row.name = name;
			return this;
		}
		setDesc(desc: string) {
			this.row.desc = desc;
			return this;
		}
		setHeading() {
			return this;
		}
		setClass() {
			return this;
		}
		private add(build: (control: object) => void) {
			const control: Control = {
				value: undefined,
				disabled: false,
				attributes: {},
				options: [],
				change: () => {},
			};
			const element = {
				setAttribute: (key: string, value: string) => {
					control.attributes[key] = value;
				},
			};
			const api = {
				inputEl: element,
				selectEl: element,
				toggleEl: element,
				addOption: (value: string, label: string) => {
					control.options.push([value, label]);
					return api;
				},
				setValue: (value: unknown) => {
					control.value = value;
					return api;
				},
				setPlaceholder: () => api,
				setDisabled: (disabled: boolean) => {
					control.disabled = disabled;
					return api;
				},
				onChange: (change: (value: unknown) => void) => {
					control.change = change;
					return api;
				},
			};
			this.row.control = control;
			build(api);
			return this;
		}
		addToggle(build: (control: object) => void) {
			return this.add(build);
		}
		addDropdown(build: (control: object) => void) {
			return this.add(build);
		}
		addText(build: (control: object) => void) {
			return this.add(build);
		}
	}
	return {
		AbstractInputSuggest: Base,
		Component: Base,
		editorInfoField: {},
		editorLivePreviewField: {},
		FuzzySuggestModal: Base,
		ItemView: Base,
		MarkdownView: class {},
		Modal: Base,
		Notice: Base,
		Platform: { isMobile: false },
		PluginSettingTab: Base,
		Setting,
		SettingGroup: Base,
		SuggestModal: Base,
	};
});

afterEach(() => vi.unstubAllEnvs());

const DAILY_A = "Daily/2026-12-30.md";
const DAILY_B = "Daily/2026-12-31.md";

function detecting() {
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.journaling.autoDetect = true;
	return settings;
}

/** Stands in for another plugin, whose settings can change at any moment. */
function fakeSource(id: "core" | "navigator") {
	const live = { folder: "Daily", off: null as string | null };
	const now = () => customSource(live.folder, "YYYY-MM-DD");
	const source: DailySource = {
		id,
		unavailable: () => live.off,
		match: (path) => now().match(path),
		pathFor: (date) => now().pathFor(date),
	};
	return { live, source };
}

function fakeSources() {
	const core = fakeSource("core");
	const navigator = fakeSource("navigator");
	const sources = { core: core.source, navigator: navigator.source };
	return { core: core.live, navigator: navigator.live, sources };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A detector whose answers are computed when asked and delivered when the test says so. */
function gated(settings: UnisastraSettings) {
	const real = dailyNoteDetector(() => settings, fakeSources().sources);
	const releases: (() => void)[] = [];
	const detector = async (target: WritingModeTarget) => {
		const answer = real(target);
		await new Promise<void>((resolve) => releases.push(resolve));
		return answer;
	};
	return { detector, releases };
}

function fixture(settings = detecting()) {
	let generation = 0;
	const open = new Map<object, WritingModeTarget>();
	const apply = vi.fn();
	const sessions = new WritingModeSessions(
		() => settings,
		(target) => open.get(target.leaf) === target,
		apply,
	);
	const external = fakeSources();
	sessions.setDetector(dailyNoteDetector(() => settings, external.sources));
	const targets = () => [...open.values()];
	async function show(path: string, leaf: object = {}) {
		const target = { leaf, file: { path }, generation: ++generation } as WritingModeTarget;
		open.set(leaf, target);
		sessions.reconcile(targets());
		await settle();
		return target;
	}
	async function refocus() {
		sessions.reconcile(targets());
		await settle();
	}
	async function redetect() {
		sessions.redetect(targets());
		await settle();
	}
	async function rename(target: WritingModeTarget, path: string) {
		// Obsidian renames the same TFile in place, so the target does not change.
		(target.file as { path: string }).path = path;
		await redetect();
	}
	return { sessions, settings, show, refocus, redetect, rename, apply, external };
}

describe("daily note sources", () => {
	it("never falls back when an unavailable source is chosen explicitly", () => {
		const journaling = detecting().journaling;
		for (const source of ["core", "navigator"] as const) {
			const external = fakeSources();
			external[source].off = `${source} is turned off`;
			const all = dailySources(journaling, external.sources);
			expect(resolvePath(source, all, DAILY_A)).toMatchObject({
				status: "unavailable",
				reason: expect.stringContaining("is turned off"),
			});
			expect(resolvePath("custom", all, DAILY_A)).toMatchObject({ sources: ["custom"] });
		}
	});

	it("combines only Core and Navigator under Automatic", () => {
		const settings = detecting();
		settings.journaling.source = "auto";
		settings.journaling.folder = "Custom";
		const external = fakeSources();
		const resolve = (path: string) =>
			resolvePath("auto", dailySources(settings.journaling, external.sources), path);
		expect(resolve(DAILY_A)).toMatchObject({ status: "match", sources: ["core", "navigator"] });
		expect(resolve("Custom/2026-12-30.md")).toEqual({ status: "none" });
		external.navigator.off = "not installed";
		expect(resolve(DAILY_A)).toMatchObject({ status: "match", sources: ["core"] });
		external.navigator.off = null;
		external.navigator.folder = "Journal";
		expect(resolve(DAILY_A)).toMatchObject({ status: "ambiguous" });
		expect(resolve("Journal/2026-12-30.md")).toMatchObject({ status: "ambiguous" });
	});

	it("previews a disagreement with both paths and asks for one source", () => {
		const journaling = detecting().journaling;
		journaling.source = "auto";
		const external = fakeSources();
		external.navigator.folder = "Journal";
		const date = { year: 2027, month: 1, day: 1 };
		expect(previewDailyPath(journaling, date, external.sources)).toEqual({
			ok: false,
			reason:
				"Daily notes (core) and Notebook Navigator disagree: Daily/2027-01-01.md and Journal/2027-01-01.md. Choose one source",
		});
	});

	it("reads only the file path", async () => {
		const settings = detecting();
		const only = <T extends object>(value: T) =>
			new Proxy(value, {
				get(object, key) {
					if (!(key in object)) throw new Error(`read ${String(key)}`);
					return object[key as keyof T];
				},
			});
		const target = only({ file: only({ path: DAILY_A }) }) as unknown as WritingModeTarget;
		await expect(dailyNoteDetector(() => settings, fakeSources().sources)(target)).resolves.toBe(
			"journaling",
		);
	});

	it("previews the local date, not the UTC one", () => {
		const journaling = detecting().journaling;
		for (const [zone, hour] of [
			["Asia/Jakarta", 0],
			["America/Los_Angeles", 23],
		] as const) {
			vi.stubEnv("TZ", zone);
			const date = localDateOf(new Date(2027, 0, 1, hour, 30));
			expect(date).toEqual({ year: 2027, month: 1, day: 1 });
			expect(previewDailyPath(journaling, date, fakeSources().sources)).toEqual({
				ok: true,
				path: "Daily/2027-01-01.md",
			});
		}
	});
});

describe("JM-05 activation per editor", () => {
	it("restores the first baseline after daily A, daily B and a manuscript", async () => {
		const { sessions, show, apply } = fixture();
		const start = await show("Novel/one.md");
		sessions.select(start, "writing");
		const baseline = sessions.effects(start);
		const a = await show(DAILY_A, start.leaf);
		expect(sessions.current(a)).toBe("journaling");
		// A local change on A must not travel to the manuscript.
		sessions.setEffect(a, "dimming", true);
		const b = await show(DAILY_B, start.leaf);
		expect(sessions.current(b)).toBe("journaling");
		const back = await show("Novel/two.md", start.leaf);
		expect(sessions.current(back)).toBe("writing");
		expect(sessions.effects(back)).toEqual(baseline);
		expect(apply).toHaveBeenLastCalledWith(back, baseline);
	});

	it("keeps a manual choice on a daily note through focus and setting changes", async () => {
		const { sessions, show, refocus, redetect, rename } = fixture();
		const daily = await show(DAILY_A);
		expect(sessions.current(daily)).toBe("journaling");
		sessions.select(daily, "editing");
		await refocus();
		await redetect();
		expect(sessions.current(daily)).toBe("editing");
		await rename(daily, "Novel/renamed.md");
		expect(sessions.current(daily)).toBe("editing");
	});

	it("lets a saved note mode beat detection, also when detection is turned on later", async () => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		const { sessions, show, redetect } = fixture(settings);
		const open = await show(DAILY_B);
		const other = await show(DAILY_A);
		settings.writingMode.rememberNotes = true;
		settings.writingMode.noteModes = { [DAILY_A]: "editing", [DAILY_B]: "editing" };
		const reopened = await show(DAILY_A);
		settings.journaling.autoDetect = true;
		await redetect();
		expect(sessions.current(reopened)).toBe("editing");
		// Already open before the choice was saved: its running mode is left alone.
		expect(sessions.current(open)).toBe("none");
		expect(sessions.current(other)).toBe("none");
		expect(sessions.current(await show("Daily/2027-01-01.md"))).toBe("journaling");
	});

	it("re-evaluates a rename from daily to non-daily and back", async () => {
		const { sessions, show, rename, apply } = fixture();
		const note = await show(DAILY_A);
		expect(sessions.current(note)).toBe("journaling");
		await rename(note, "Novel/chapter.md");
		expect(sessions.current(note)).toBe("none");
		expect(apply).toHaveBeenLastCalledWith(note, null);
		await rename(note, DAILY_B);
		expect(sessions.current(note)).toBe("journaling");
	});

	it.each([
		["auto detection off", (s: UnisastraSettings) => (s.journaling.autoDetect = false)],
		[
			"the source to an unavailable Core",
			(s: UnisastraSettings, external: ReturnType<typeof fakeSources>) => {
				external.core.off = "turned off";
				s.journaling.source = "core";
			},
		],
		[
			"the source to a Navigator that uses another folder",
			(s: UnisastraSettings, external: ReturnType<typeof fakeSources>) => {
				external.navigator.folder = "Journal";
				s.journaling.source = "navigator";
			},
		],
		["the folder", (s: UnisastraSettings) => (s.journaling.folder = "Journal")],
		["an invalid pattern", (s: UnisastraSettings) => (s.journaling.pattern = "YYYY-[")],
	])("applies changing %s to an open editor and back again", async (_name, change) => {
		const { sessions, settings, show, redetect, apply, external } = fixture();
		const draft = await show("Novel/one.md");
		sessions.select(draft, "writing");
		const baseline = sessions.effects(draft);
		const daily = await show(DAILY_A, draft.leaf);
		expect(sessions.current(daily)).toBe("journaling");
		const saved = structuredClone(settings.journaling);
		change(settings, external);
		await redetect();
		expect(sessions.current(daily)).toBe("writing");
		expect(apply).toHaveBeenLastCalledWith(daily, baseline);
		settings.journaling = saved;
		await redetect();
		expect(sessions.current(daily)).toBe("journaling");
		expect(sessions.current(await show("Novel/two.md", draft.leaf))).toBe("writing");
	});

	it("keeps a local effect change when a re-evaluation still matches", async () => {
		const { sessions, settings, show, redetect } = fixture();
		const daily = await show(DAILY_A);
		sessions.setEffect(daily, "dimming", true);
		settings.journaling.source = "auto";
		await redetect();
		expect(sessions.effects(daily)?.dimming).toBe(true);
		settings.journaling.autoDetect = false;
		await redetect();
		expect(sessions.current(daily)).toBe("none");
	});

	it.each(["core", "navigator"] as const)(
		"follows the %s source when it changes under an open editor",
		async (source) => {
			const { sessions, settings, show, redetect, external } = fixture();
			settings.journaling.source = source;
			const daily = await show(DAILY_A);
			expect(sessions.current(daily)).toBe("journaling");
			for (const [key, value] of [
				["folder", "Journal"],
				["off", "turned off"],
			] as const) {
				external[source][key] = value;
				await redetect();
				expect(sessions.current(daily)).toBe("none");
				Object.assign(external[source], { folder: "Daily", off: null });
				await redetect();
				expect(sessions.current(daily)).toBe("journaling");
			}
		},
	);

	it("does not switch on a conflict, and returns to baseline when one appears", async () => {
		const { sessions, settings, show, redetect, external } = fixture();
		settings.journaling.source = "auto";
		const daily = await show(DAILY_A);
		expect(sessions.current(daily)).toBe("journaling");
		external.navigator.folder = "Journal";
		await redetect();
		expect(sessions.current(daily)).toBe("none");
		expect(sessions.current(await show(DAILY_B))).toBe("none");
	});

	it("is inert while auto detection is off, and manual Journaling still works", async () => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		const { sessions, show, redetect, apply } = fixture(settings);
		const daily = await show(DAILY_A);
		await redetect();
		expect(apply).not.toHaveBeenCalled();
		sessions.select(daily, "journaling");
		await redetect();
		expect(sessions.current(daily)).toBe("journaling");
		settings.journaling.autoDetect = true;
		expect(sessions.current(await show(DAILY_B))).toBe("journaling");
	});

	it("ignores event notes, other folders and impossible dates", async () => {
		const { sessions, show } = fixture();
		for (const path of [
			"Daily/2026-12-31T0900.md",
			"Archive/2026-12-31.md",
			"Daily/2026-02-29.md",
		]) {
			expect(sessions.current(await show(path))).toBe("none");
		}
		expect(sessions.current(await show("Daily/2024-02-29.md"))).toBe("journaling");
	});

	it("ignores an answer that arrives after navigating away", async () => {
		const { sessions, settings, show } = fixture();
		const { detector, releases } = gated(settings);
		sessions.setDetector(detector);
		const daily = await show(DAILY_A);
		const draft = await show("Novel/one.md", daily.leaf);
		releases[0]();
		await settle();
		expect(sessions.current(draft)).toBe("none");
		const again = await show(DAILY_A, daily.leaf);
		releases[2]();
		await settle();
		expect(sessions.current(again)).toBe("journaling");
	});

	it.each([
		[
			"a rename",
			(_: UnisastraSettings, t: WritingModeTarget) => {
				(t.file as { path: string }).path = "Novel/renamed.md";
			},
		],
		[
			"a settings change",
			(s: UnisastraSettings) => {
				s.journaling.folder = "Journal";
			},
		],
	])("ignores an answer that arrives after %s", async (_name, change) => {
		const { sessions, settings, show, redetect } = fixture();
		const { detector, releases } = gated(settings);
		sessions.setDetector(detector);
		const daily = await show(DAILY_A);
		change(settings, daily);
		await redetect();
		expect(releases).toHaveLength(2);
		releases[1]();
		releases[0]();
		await settle();
		expect(sessions.current(daily)).toBe("none");
	});
});

function ownerWindow() {
	return { requestAnimationFrame: () => 1, cancelAnimationFrame: () => true };
}

function leafFor(path: string) {
	const view = Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, {
		editor: {} as { cm?: EditorView },
		file: { path } as TFile,
		getMode: () => "source",
	});
	const leaf = { view };
	Object.assign(view, { leaf });
	// Its own window, as in a popout.
	const win = ownerWindow();
	const cm = {
		dom: { ownerDocument: { defaultView: win } },
		state: { field: () => view },
	} as unknown as EditorView;
	view.editor.cm = cm;
	return { leaf, view, cm };
}

/** The real plugin core, context and sessions, over a workspace with a main and a popout editor. */
async function plugin(settings = detecting()) {
	const main = leafFor(DAILY_A);
	const popout = leafFor("Novel/one.md");
	const listeners: [string, () => void][] = [];
	const workspace = {
		on: (name: string, callback: () => void) => listeners.push([name, callback]),
		offref: () => {},
		getLeavesOfType: () => [main.leaf, popout.leaf],
		getActiveViewOfType: () => main.view,
	};
	const vaultEvents = new Map<string, (...args: unknown[]) => void>();
	const vault = {
		on: (name: string, callback: (...args: unknown[]) => void) => vaultEvents.set(name, callback),
		create: vi.fn(),
		createBinary: vi.fn(),
		createFolder: vi.fn(),
		modify: vi.fn(),
		process: vi.fn(),
		adapter: { write: vi.fn() },
	};
	const emit = async (name: string) => {
		for (const [event, callback] of listeners) if (event === name) callback();
		await settle();
	};
	const external = fakeSources();
	const context = new WritingModeContext(workspace as unknown as Workspace);
	context.load();
	const apply = vi.fn();
	const sessions = new WritingModeSessions(
		() => settings,
		(target) => context.validate(target),
		apply,
	);
	context.observe(() => sessions.reconcile(context.targets()));
	const noop = () => {};
	const core = Object.assign(Object.create(UnisastraCore.prototype), {
		settings,
		dailySources: external.sources,
		writingModes: sessions,
		writingModeContext: context,
		plugin: {
			app: { workspace, vault, metadataCache: { on: noop } },
			registerEvent: noop,
		},
		foldPersistence: { rename: noop, delete: noop, destroy: noop },
		notePreferences: { rename: async () => {}, delete: async () => {} },
		toolbar: { setSurfaceFactory: noop, load: noop, destroy: noop },
		calloutStyles: { destroy: noop },
		commands: { "writing-focus": { dispose: noop } },
		features: {
			hemingwayMode: { "hemingwayMode.isHemingwayModeEnabled": { dispose: noop, disable: noop } },
		},
		loadSettings: async () => {},
		saveSettings: vi.fn(async () => {}),
		registerOutlineView: noop,
		loadPerWindowProps: noop,
		loadEditorExtension: noop,
		loadCalloutStyles: noop,
		getSidebarResizeFeature: () => ({ dispose: noop }),
	}) as UnisastraCore;
	await core.load();
	context.attach(main.cm);
	context.attach(popout.cm);
	await settle();
	const mode = (editor: typeof main) => {
		const target = context.capture(editor.cm);
		return target && sessions.current(target);
	};
	const rename = async (editor: typeof main, path: string) => {
		const file = editor.view.file as TFile;
		const old = file.path;
		file.path = path;
		vaultEvents.get("rename")?.(file, old);
		await settle();
	};
	const writes = () =>
		[
			vault.create,
			vault.createBinary,
			vault.createFolder,
			vault.modify,
			vault.process,
			vault.adapter.write,
		]
			.map((spy) => spy.mock.calls.length)
			.reduce((sum, count) => sum + count, 0);
	return {
		core,
		settings,
		context,
		sessions,
		main,
		popout,
		mode,
		rename,
		writes,
		apply,
		emit,
		external,
	};
}

describe("plugin wiring", () => {
	it("switches only the editor holding the daily note, in either window", async () => {
		const { mode, main, popout, rename, writes } = await plugin();
		expect([mode(main), mode(popout)]).toEqual(["journaling", "none"]);
		await rename(main, "Novel/two.md");
		await rename(popout, DAILY_B);
		expect([mode(main), mode(popout)]).toEqual(["none", "journaling"]);
		expect(writes()).toBe(0);
	});

	it("re-evaluates open editors when asked after a settings change, without writing", async () => {
		const { core, settings, mode, main, writes, external } = await plugin();
		expect(mode(main)).toBe("journaling");
		external.navigator.off = "not installed";
		settings.journaling.source = "navigator";
		core.redetectDailyNotes();
		await settle();
		expect(mode(main)).toBe("none");
		expect(writes()).toBe(0);
	});

	it.each(["active-leaf-change", "file-open", "layout-change"])(
		"picks up another plugin's settings on %s, without writing",
		async (event) => {
			const settings = detecting();
			settings.journaling.source = "core";
			const { mode, main, external, emit, writes } = await plugin(settings);
			expect(mode(main)).toBe("journaling");
			external.core.folder = "Journal";
			await emit(event);
			expect(mode(main)).toBe("none");
			external.core.folder = "Daily";
			await emit(event);
			expect(mode(main)).toBe("journaling");
			expect(writes()).toBe(0);
		},
	);

	it("drops a pending answer and stops detecting on unload", async () => {
		const { core, sessions, main, popout, context, mode, rename, apply } = await plugin();
		expect(mode(main)).toBe("journaling");
		const target = context.capture(popout.cm) as WritingModeTarget;
		const setDetector = vi.spyOn(sessions, "setDetector");
		apply.mockClear();
		// The answer for the new name is still pending when the plugin unloads.
		const pending = rename(popout, DAILY_B);
		core.unload();
		await pending;
		expect(sessions.current(target)).toBe("none");
		expect(apply).not.toHaveBeenCalled();
		expect(setDetector).toHaveBeenLastCalledWith(null);
	});
});

describe("Journaling settings", () => {
	function render(settings = structuredClone(DEFAULT_SETTINGS)) {
		ui.rows.length = 0;
		const external = fakeSources();
		const tm = {
			settings,
			dailySources: external.sources,
			redetectDailyNotes: vi.fn(),
			saveSettings: vi.fn().mockResolvedValue(undefined),
		};
		renderJournalingSettings({} as HTMLElement, tm as never);
		const row = (name: string) => {
			const found = (ui.rows as Row[]).find((item) => item.name === name);
			if (!found) throw new Error(`Missing setting: ${name}`);
			return found;
		};
		const control = (name: string) => row(name).control as Control;
		return { tm, settings, row, control, external };
	}

	it("offers the toggle, sources, folder, pattern and today's path", () => {
		vi.stubEnv("TZ", "Asia/Jakarta");
		vi.useFakeTimers({ now: new Date(2027, 0, 1, 0, 30) });
		try {
			const { row, control } = render();
			expect(control("Auto-detect daily notes").value).toBe(false);
			expect(control("Daily note source").options.map(([value]) => value)).toEqual([
				"custom",
				"core",
				"navigator",
				"auto",
			]);
			expect(row("Automatic time").desc).toBe(
				"Adds the time when you start typing in an empty bullet of today's journal.",
			);
			expect(control("Automatic time").value).toBe("desktop");
			expect(control("Automatic time").options).toEqual([
				["off", "Off"],
				["desktop", "On desktop"],
				["all", "On all devices"],
			]);
			expect(control("Daily note folder").value).toBe("Daily");
			expect(control("Daily note pattern").value).toBe("YYYY-MM-DD");
			expect(row("Daily note preview").desc).toBe("Today's daily note: Daily/2027-01-01.md");
			expect(row("Daily note preview").attributes.role).toBe("status");
			for (const name of ["Daily note source", "Daily note folder", "Daily note pattern"]) {
				expect(control(name).attributes["aria-label"]).toBe(name);
			}
		} finally {
			vi.useRealTimers();
		}
	});

	it("stores each change, re-evaluates open editors and saves", () => {
		const { tm, settings, control } = render();
		control("Auto-detect daily notes").change(true);
		control("Daily note source").change("auto");
		control("Daily note folder").change("Journal");
		control("Daily note pattern").change("YYYY/MM/DD");
		control("Automatic time").change("off");
		expect(settings.journaling).toEqual({
			autoDetect: true,
			source: "auto",
			folder: "Journal",
			pattern: "YYYY/MM/DD",
			autoTime: "off",
		});
		expect(tm.redetectDailyNotes).toHaveBeenCalledTimes(5);
		expect(tm.saveSettings).toHaveBeenCalledTimes(5);
	});

	it("explains an incomplete pattern in text and keeps what was typed", () => {
		const { settings, row, control } = render();
		control("Daily note pattern").change("YYYY-");
		expect(settings.journaling.pattern).toBe("YYYY-");
		expect(row("Daily note preview").desc).toMatch(/^Error: .*year, month and day/);
		control("Daily note pattern").change("YYYY-MM-DD");
		expect(row("Daily note preview").desc).toMatch(/^Today's daily note: Daily\//);
		// Nothing was re-rendered, so the field being typed in is never replaced.
		expect(ui.rows.filter((item) => (item as Row).name === "Daily note pattern")).toHaveLength(1);
	});

	it("explains an unavailable source and enables the Custom fields only for Custom", () => {
		const { row, control, external } = render();
		external.core.off = "The Daily notes plugin is turned off";
		control("Daily note source").change("core");
		expect(row("Daily note preview").desc).toMatch(/^Error: .*turned off/);
		for (const source of ["core", "navigator", "auto"]) {
			control("Daily note source").change(source);
			expect(control("Daily note folder").disabled).toBe(true);
			expect(control("Daily note pattern").disabled).toBe(true);
		}
		control("Daily note source").change("custom");
		expect(control("Daily note folder").disabled).toBe(false);
		expect(control("Daily note pattern").disabled).toBe(false);
	});

	it("shows both paths when Core and Navigator disagree", () => {
		const { row, control, external } = render();
		external.navigator.folder = "Journal";
		control("Daily note source").change("auto");
		expect(row("Daily note preview").desc).toMatch(
			/^Error: .*disagree: Daily\/\S+\.md and Journal\/\S+\.md\. Choose one source\.$/,
		);
	});
});
