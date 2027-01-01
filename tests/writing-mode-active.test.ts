// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { history, undoDepth } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import SetWritingModeCommand from "@/capabilities/commands/set-writing-mode";
import { ToggleHemingwayMode } from "@/capabilities/commands/toggle-hemingway-mode";
import { ToggleTypewriterAndDimming } from "@/capabilities/commands/toggle-typewriter-and-dimming";
import WritingModeActive from "@/capabilities/features/writing-modes/active-mode";
import {
	dispatchMode,
	effectiveSettings,
	refreshModeClasses,
	writingModeEffects,
} from "@/capabilities/features/writing-modes/effects";
import { WritingModeSessions } from "@/capabilities/features/writing-modes/sessions";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { createOutlinerExtension } from "@/cm6/outliner";
import { getEditorDom, getScrollDom, getSizerDom } from "@/cm6/selectors";

vi.mock("obsidian", async (load) => ({
	...(await load<object>()),
	Notice: class {},
	Platform: {},
}));

it("WM-01/02 applies both Line Width flags in one local transaction without mutating recipes or selection", () => {
	const settings = structuredClone(DEFAULT_SETTINGS);
	const getFileCache = vi.fn().mockReturnValue({});
	const tm = {
		settings,
		plugin: { app: { metadataCache: { getFileCache } } },
		writingModeContext: { validate: () => true },
	};
	function editor() {
		const cm = {
			state: EditorState.create({
				doc: "test",
				selection: { anchor: 1, head: 3 },
				extensions: [writingModeEffects, createOutlinerExtension(settings.outliner, vi.fn())],
			}),
			dispatch: vi.fn((spec: Parameters<EditorState["update"]>[0]) => {
				cm.state = cm.state.update(spec).state;
			}),
		};
		return cm;
	}
	const a = editor(),
		b = editor();
	const initial = b.state;
	const preset = settings.writingMode.presets.editing;
	dispatchMode(tm as never, { cm: a } as never, preset);
	const classes = () => a.state.facet(EditorView.editorAttributes);
	expect(classes()).toContainEqual({
		class: expect.stringContaining("unisastra-max-chars-per-line unisastra-warn-long-line"),
	});
	preset.maxChars = false;
	const read = () => effectiveSettings(tm as never, a as never).maxChars;
	expect(read()).toMatchObject({ isWarnLongLineEnabled: true, isMaxCharsPerLineEnabled: true });
	expect(a.dispatch).toHaveBeenCalledTimes(1);
	expect(a.state.selection.eq(initial.selection)).toBe(true);
	expect(a.state.doc.eq(initial.doc)).toBe(true);
	expect(effectiveSettings(tm as never, b as never)).toBe(settings);
	dispatchMode(tm as never, { cm: a } as never, preset);
	expect(read()).toMatchObject({ isWarnLongLineEnabled: false, isMaxCharsPerLineEnabled: false });
	getFileCache.mockReturnValue({ frontmatter: { unisastra: false } });
	dispatchMode(tm as never, { cm: a } as never, { ...preset, dimming: true });
	expect(classes()).toContainEqual({ class: "unisastra-local-mode" });
	dispatchMode(tm as never, { cm: a } as never, null);
	expect(effectiveSettings(tm as never, a as never)).toBe(settings);
});

it("WM-01 queries only the target editor even when another split is focused", () => {
	const sizer = {};
	const view = { dom: { querySelector: () => sizer }, scrollDOM: { querySelector: () => sizer } };
	expect(getEditorDom(view as never)).toBe(view.dom);
	expect(getScrollDom(view as never)).toBe(view.scrollDOM);
	expect(getSizerDom(view as never)).toBe(sizer);
});

it("WM-01/07 keeps legacy commands inert without an eligible active editor", () => {
	const addCommand = vi.fn(),
		select = vi.fn(),
		saveSettings = vi.fn();
	const tm = {
		plugin: { addCommand },
		writingModeContext: { captureActive: () => null },
		writingModes: { select },
		toolbar: { platformAllowed: () => true },
		saveSettings,
	};
	new SetWritingModeCommand(tm as never, "editing", "Editing").load();
	const command = addCommand.mock.calls[0][0];
	expect(command.id).toBe("set-writing-mode-editing");
	command.checkCallback(false);
	expect(select).not.toHaveBeenCalled();
	expect(saveSettings).not.toHaveBeenCalled();
});

it("WM-07 toggle commands change the active editor's recipe, or the setting when it has none", () => {
	const addCommand = vi.fn();
	const settings = structuredClone(DEFAULT_SETTINGS);
	const target = {};
	let effects: Record<string, boolean> | null = { ...settings.writingMode.presets.idea };
	const feature = (key: string) => ({
		getSettingKey: () => key,
		getSettingValue: () => false,
		toggle: vi.fn(),
	});
	const hemingway = feature("hemingwayMode.isHemingwayModeEnabled");
	const typewriter = feature("typewriter.isTypewriterScrollEnabled");
	const dimming = feature("dimming.isDimUnfocusedEnabled");
	const tm = {
		features: {
			dimming: { "dimming.isDimUnfocusedEnabled": dimming },
			hemingwayMode: { "hemingwayMode.isHemingwayModeEnabled": hemingway },
			typewriter: { "typewriter.isTypewriterScrollEnabled": typewriter },
		},
		plugin: { addCommand },
		settings,
		writingModeContext: { captureActive: () => target },
		writingModes: {
			effects: () => effects,
			setEffect: (_target: unknown, key: string, value: boolean | null) => {
				if (!effects) return false;
				effects = { ...effects, [key]: value ?? !effects[key] };
				return true;
			},
		},
	};
	new ToggleHemingwayMode(tm as never).load();
	new ToggleTypewriterAndDimming(tm as never).load();
	const run = (id: string) =>
		addCommand.mock.calls
			.map(([command]) => command)
			.find((c) => c.id === id)
			.callback();
	run("hemingway-mode-toggle");
	expect(effects).toMatchObject({ hemingwayMode: false });
	run("hemingway-mode-enable");
	expect(effects).toMatchObject({ hemingwayMode: true });
	const both = "typewriter-scrolling-and-paragraph-dimming-toggle";
	run(both);
	expect(effects).toMatchObject({ typewriter: true, dimming: true });
	run(both);
	expect(effects).toMatchObject({ typewriter: false, dimming: false });
	for (const { toggle } of [hemingway, typewriter, dimming]) expect(toggle).not.toHaveBeenCalled();
	effects = null;
	run("hemingway-mode-toggle");
	expect(hemingway.toggle).toHaveBeenCalledWith(null);
	run(both);
	expect(typewriter.toggle).toHaveBeenCalledWith(true);
	expect(dimming.toggle).toHaveBeenCalledWith(true);
});

it("WM-01 refreshes local classes after opt-out or deactivation, and only then", () => {
	const settings = structuredClone(DEFAULT_SETTINGS);
	let frontmatter: Record<string, unknown> | undefined;
	const tm = {
		settings,
		plugin: { app: { metadataCache: { getFileCache: () => ({ frontmatter }) } } },
		writingModeContext: { validate: () => true },
	};
	const cm = {
		state: EditorState.create({ extensions: [writingModeEffects] }),
		dispatch: vi.fn((spec: Parameters<EditorState["update"]>[0]) => {
			cm.state = cm.state.update(spec).state;
		}),
	};
	const target = { cm } as never;
	const classes = () => cm.state.facet(EditorView.editorAttributes);
	const refresh = () => refreshModeClasses(tm as never, target);
	refresh();
	expect(cm.dispatch).not.toHaveBeenCalled();
	frontmatter = { unisastra: false };
	refresh();
	expect(classes()).toEqual([{ class: "unisastra-local-mode" }]);
	expect(effectiveSettings(tm as never, cm as never)).toBe(settings);
	frontmatter = undefined;
	refresh();
	expect(classes()).toEqual([]);
	dispatchMode(tm as never, target, settings.writingMode.presets.writing);
	const applied = classes();
	const count = cm.dispatch.mock.calls.length;
	refresh();
	expect(cm.dispatch).toHaveBeenCalledTimes(count);
	settings.general.isPluginActivated = false;
	refresh();
	expect(classes()).toEqual([{ class: "unisastra-local-mode" }]);
	settings.general.isPluginActivated = true;
	refresh();
	expect(classes()).toEqual(applied);
});

it.each(["none", "normal"] as const)(
	"JM-01 enters Journaling in one editor and leaves through %s without touching text or the other",
	(exit) => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		const addCommand = vi.fn();
		const tm = {
			settings,
			plugin: { addCommand, app: { metadataCache: { getFileCache: () => ({}) } } },
			toolbar: { platformAllowed: () => true },
			writingModeContext: { validate: () => true, captureActive: () => a },
			writingModes: undefined as unknown as WritingModeSessions,
		};
		const file = { path: "Daily/2026-12-31.md" };
		function editor() {
			const cm = {
				state: EditorState.create({
					doc: "- 08:15 draft",
					extensions: [
						history(),
						writingModeEffects,
						createOutlinerExtension(settings.outliner, vi.fn()),
					],
				}),
				dispatch: vi.fn((spec: Parameters<EditorState["update"]>[0]) => {
					cm.state = cm.state.update(spec).state;
				}),
			};
			// One typed edit, so there is an undo step and a selection to lose.
			cm.state = cm.state.update({
				changes: { from: 13, insert: "!" },
				selection: { anchor: 2, head: 7 },
			}).state;
			return { leaf: {}, file, cm };
		}
		const a = editor(),
			b = editor();
		tm.writingModes = new WritingModeSessions(
			() => settings,
			() => true,
			(target, preset) => dispatchMode(tm as never, target, preset),
		);
		const snapshot = ({ cm }: typeof a) => ({
			doc: cm.state.doc.toString(),
			selection: cm.state.selection.toJSON(),
			undo: undoDepth(cm.state),
		});
		const before = { a: snapshot(a), b: snapshot(b) };
		const otherState = b.cm.state;
		const run = (mode: "journaling" | "none" | "normal") => {
			new SetWritingModeCommand(tm as never, mode, mode).load();
			addCommand.mock.lastCall?.[0].checkCallback(false);
		};

		run("journaling");
		const local = () => effectiveSettings(tm as never, a.cm as never);
		expect(local().outliner.isOutlinerEnabled).toBe(true);
		expect(local().typewriter.isTypewriterScrollEnabled).toBe(true);
		expect(local().currentLine.isHighlightCurrentLineEnabled).toBe(false);
		run(exit);
		// Manual keeps the effects in force; Normal replaces them.
		expect(local().typewriter.isTypewriterScrollEnabled).toBe(exit === "none");

		expect({ a: snapshot(a), b: snapshot(b) }).toEqual(before);
		expect(b.cm.state).toBe(otherState);
		expect(effectiveSettings(tm as never, b.cm as never)).toBe(settings);
		expect(settings.writingMode.activeMode).toBe("none");
	},
);

it("JM-01 offers every writing mode in the Active writing mode dropdown", () => {
	const options: [string, string][] = [];
	const dropdown = {
		addOption: (value: string, label: string) => {
			options.push([value, label]);
			return dropdown;
		},
		setValue: () => dropdown,
		setDisabled: () => dropdown,
		onChange: () => dropdown,
	};
	const toggle = { setValue: () => toggle, onChange: () => toggle };
	const setting = {
		setName: () => setting,
		setDesc: () => setting,
		setClass: () => setting,
		addDropdown: (build: (d: typeof dropdown) => void) => {
			build(dropdown);
			return setting;
		},
		addToggle: (build: (t: typeof toggle) => void) => {
			build(toggle);
			return setting;
		},
	};
	const tm = {
		settings: structuredClone(DEFAULT_SETTINGS),
		writingModeContext: { captureActive: () => null },
	};
	new WritingModeActive(tm as never).registerSetting({
		addSetting: (build: (s: typeof setting) => void) => build(setting),
	} as never);
	expect(options).toEqual([
		["idea", "Idea"],
		["writing", "Writing"],
		["editing", "Editing"],
		["normal", "Normal"],
		["journaling", "Journaling"],
		["none", "Manual"],
	]);
});
