// @vitest-environment happy-dom
// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorState } from "@codemirror/state";
import { type Decoration, EditorView } from "@codemirror/view";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import RestoreCursorPosition from "@/capabilities/features/restore-cursor-position/restore-cursor-position";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import createUnisastraViewPlugin from "@/cm6/plugin";
import type UnisastraCore from "@/lib";
import "./fixtures/obsidian-dom";

vi.mock("obsidian", () => ({
	editorInfoField: undefined,
	editorLivePreviewField: undefined,
	ItemView: class {},
	MarkdownView: class {},
	Platform: { isDesktop: true, isMobile: false },
}));

const crashes: unknown[][] = [];
let frames: Map<number, () => void>;
beforeEach(() => {
	let id = 0;
	frames = new Map();
	vi.stubGlobal("requestAnimationFrame", (run: () => void) => {
		frames.set(++id, run);
		return id;
	});
	vi.stubGlobal("cancelAnimationFrame", (frame: number) => frames.delete(frame));
	// CodeMirror catches a crashing plugin, drops it and only logs.
	vi.spyOn(console, "error").mockImplementation((...args) => {
		crashes.push(args);
	});
	crashes.length = 0;
});
afterEach(() => {
	vi.unstubAllGlobals();
	expect(crashes).toEqual([]);
	document.body.replaceChildren();
});

function flushFrames() {
	const queued = [...frames.values()];
	frames.clear();
	for (const run of queued) run();
}

function setup() {
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.general.isPluginActivated = true;
	settings.dimming.isDimUnfocusedEnabled = true;
	settings.dimming.dimUnfocusedMode = "sentences";
	settings.restoreCursorPosition.isRestoreCursorPositionEnabled = true;
	const leaves: { view: { editor: { cm: EditorView }; file: { path: string } } }[] = [];
	const targetOf = (cm: EditorView) => {
		const leaf = leaves.find(({ view }) => view.editor.cm === cm);
		return leaf ? { cm, file: leaf.view.file } : null;
	};
	const tm = {
		perWindowProps: {
			allBodyClasses: [],
			bodyAttrs: {},
			bodyClasses: [],
			cssVariables: {},
			persistentBodyClasses: [],
		},
		plugin: {
			app: {
				metadataCache: { getFileCache: () => null },
				workspace: { containerEl: document.body, getLeavesOfType: () => leaves },
			},
		},
		saveSettings: () => Promise.resolve(),
		settings,
		writingModeContext: {
			attach: () => () => {},
			capture: targetOf,
			targets: () => leaves.map(({ view }) => targetOf(view.editor.cm)),
			update: () => {},
			validate: () => true,
		},
	};
	const cursor = new RestoreCursorPosition(tm as unknown as UnisastraCore);
	const plugin = createUnisastraViewPlugin({
		...tm,
		getRestoreCursorPositionFeature: () => cursor,
	} as unknown as UnisastraCore);
	function open(path: string, doc: string) {
		const host = document.body.appendChild(document.createElement("div"));
		host.className = "markdown-source-view";
		const cm = new EditorView({ parent: host, state: EditorState.create({ doc }) });
		leaves.push({ view: { editor: { cm }, file: { path } } });
		cm.setState(EditorState.create({ doc, extensions: [plugin] }));
		const decorated = () => {
			const ranges: string[] = [];
			cm.plugin(plugin)?.decorations.between(0, cm.state.doc.length, (from, to, _: Decoration) => {
				ranges.push(cm.state.sliceDoc(from, to));
			});
			return ranges;
		};
		return { cm, decorated };
	}
	return { open, settings };
}

it("keeps the other editor working after one of two is closed", () => {
	const { open } = setup();
	const closed = open("a.md", "One. Two.");
	const kept = open("b.md", "Three. Four.");
	const removed = vi.spyOn(window, "removeEventListener");
	closed.cm.destroy();
	expect(removed.mock.calls.filter(([type]) => type === "moveByCommand")).toHaveLength(1);
	kept.cm.dispatch({ selection: { anchor: 9 }, userEvent: "select" });
	expect(kept.decorated()).toContain("Four.");
});

it("highlights the sentence of the latest document after quick edits", () => {
	const { open } = setup();
	const { cm, decorated } = open("a.md", "One. Two.");
	cm.dispatch({ changes: { from: 0, to: 9, insert: "New text. Last." }, userEvent: "input" });
	cm.dispatch({ selection: { anchor: 2 }, userEvent: "select" });
	cm.dispatch({ changes: { from: 0, to: 4 }, userEvent: "delete" });
	expect(decorated()).toContain("text.");
});

it("does not touch an editor destroyed before its first frame", () => {
	const { open, settings } = setup();
	settings.restoreCursorPosition.cursorPositions = { "a.md": { anchor: 3, head: 3 } };
	const { cm } = open("a.md", "One. Two.");
	const dispatch = vi.spyOn(cm, "dispatch");
	cm.destroy();
	flushFrames();
	expect(dispatch).not.toHaveBeenCalled();
});

it("restores a stale saved position inside a note that became shorter", () => {
	const { open, settings } = setup();
	settings.restoreCursorPosition.cursorPositions = { "a.md": { anchor: 900, head: 900 } };
	const { cm } = open("a.md", "One.");
	flushFrames();
	expect(cm.state.selection.main.head).toBe(4);
});
