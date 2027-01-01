// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { redo, undo, undoDepth } from "@codemirror/commands";
import { foldEffect, foldedRanges } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { Platform } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getCommands } from "@/capabilities/commands";
import { journalCommands } from "@/capabilities/commands/journal";
import { newJournalEntry } from "@/capabilities/features/journaling/new-entry";
import { outlinerFocusEffect } from "@/cm6/outliner/effects";
import { type JournalEditor, journalEditor } from "./fixtures/journal-editor";

const notices = vi.hoisted(() => [] as string[]);
vi.mock("obsidian", () => ({
	editorInfoField: {},
	ItemView: class {},
	MarkdownView: class {},
	Notice: class {
		constructor(text: string) {
			notices.push(text);
		}
	},
	Platform: { isMobile: false, isDesktop: true },
	setIcon: () => {},
}));

afterEach(() => {
	notices.length = 0;
	Platform.isMobile = false;
});

const at = (hour: number, minute: number) => () => new Date(2026, 11, 31, hour, minute, 59);
const run = (e: JournalEditor, clock = at(8, 15)) => newJournalEntry(e.tm, e.view, clock);

/** Text, selection and history all stay as they were, and one notice says why */
function expectRefusal(e: JournalEditor, reason: RegExp) {
	const before = { doc: e.cm.state.doc, selection: e.cm.state.selection };
	run(e);
	expect(e.cm.state.doc).toBe(before.doc);
	expect(e.cm.state.selection).toBe(before.selection);
	expect(undoDepth(e.cm.state)).toBe(0);
	expect(notices).toEqual([expect.stringMatching(reason)]);
}

describe("JM-02 New Entry", () => {
	it.each([
		[8, 15, "- 08:15 "],
		[0, 0, "- 00:00 "],
		[23, 59, "- 23:59 "],
	])("writes local 24 h time %i:%i with one trailing space", (hour, minute, line) => {
		const e = journalEditor("|");
		run(e, at(hour, minute));
		expect(e.marked()).toBe(`${line}|`);
		expect(notices).toEqual([]);
		expect(e.cm.focus).toHaveBeenCalled();
	});

	it.each([
		[
			"after a nested subtree",
			"- 08:00 a|\n  - child\n    more\n- 09:00 b",
			"- 08:00 a\n  - child\n    more\n- 08:15 |\n- 09:00 b",
		],
		[
			"after the top-level entry from a child",
			"- 08:00 a\n  - child|\n",
			"- 08:00 a\n  - child\n- 08:15 |\n",
		],
		["after an untimed bullet", "- note|", "- note\n- 08:15 |"],
		["without a final newline", "- 08:00 a|", "- 08:00 a\n- 08:15 |"],
		["on a final empty line", "- 08:00 a\n|", "- 08:00 a\n- 08:15 |"],
		["on a blank line", "Text\n\n|\n\nMore", "Text\n\n- 08:15 |\n\nMore"],
		["replacing only the whitespace of its line", "a\n\n  \t|\n", "a\n\n- 08:15 |\n"],
		["before a list item", "|\n- 09:00 b", "- 08:15 |\n- 09:00 b"],
		["before a paragraph", "|\nText", "- 08:15 |\n\nText"],
		["before a heading", "|\n## Next", "- 08:15 |\n\n## Next"],
	])("inserts %s", (_name, before, after) => {
		const e = journalEditor(before);
		run(e);
		expect(e.marked()).toBe(after);
		expect(notices).toEqual([]);
	});

	it.each([
		["a paragraph", "Some te|xt", /empty line/],
		["a code block", "```\n|\n```", /code/],
		["frontmatter", "---\nkey: |v\n---\n", /frontmatter/],
		["an ambiguous list", "- a\n - b|", /ambiguous/],
	])("refuses on %s", (_name, marked, reason) => {
		expectRefusal(journalEditor(marked), reason);
	});

	it("keeps selected text and undo restores text and selection", () => {
		const e = journalEditor("- 08:00 |keep| me");
		const before = e.marked();
		run(e);
		expect(e.text()).toBe("- 08:00 keep me\n- 08:15 ");
		expect(undoDepth(e.cm.state)).toBe(1);
		undo(e.cm);
		expect(e.marked()).toBe(before);
		redo(e.cm);
		expect(e.text()).toBe("- 08:00 keep me\n- 08:15 ");
	});

	it("dispatches one input.journal transaction", () => {
		const e = journalEditor("|");
		const dispatch = vi.spyOn(e.cm, "dispatch");
		run(e);
		expect(dispatch).toHaveBeenCalledTimes(1);
		const tr = e.cm.state.update(dispatch.mock.calls[0][0]);
		expect(tr.isUserEvent("input.journal")).toBe(true);
	});

	it("gives consecutive uses separate undo steps", () => {
		const e = journalEditor("|");
		run(e, at(8, 15));
		run(e, at(8, 16));
		expect(e.text()).toBe("- 08:15 \n- 08:16 ");
		expect(undoDepth(e.cm.state)).toBe(2);
		undo(e.cm);
		expect(e.text()).toBe("- 08:15 ");
		undo(e.cm);
		expect(e.text()).toBe("");
	});

	it("leaves a folded child folded", () => {
		const e = journalEditor("- 08:00| a\n  - b\n    - c");
		const fold = { from: e.cm.state.doc.line(2).to, to: e.cm.state.doc.length };
		e.cm.dispatch({ effects: foldEffect.of(fold) });
		run(e);
		const folds = foldedRanges(e.cm.state).iter();
		expect([folds.from, folds.to]).toEqual([fold.from, fold.to]);
		expect(e.text()).toBe("- 08:00 a\n  - b\n    - c\n- 08:15 ");
	});

	it("uses the system clock by default", () => {
		vi.useFakeTimers({ now: new Date(2026, 11, 31, 7, 5) });
		try {
			const e = journalEditor("|");
			newJournalEntry(e.tm, e.view);
			expect(e.text()).toBe("- 07:05 ");
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("journal guard", () => {
	it.each([false, true])("works with both toolbar surfaces off (mobile: %s)", (mobile) => {
		Platform.isMobile = mobile;
		const e = journalEditor("|");
		expect(e.toolbar.target(e.view).policy().enabled).toBe(mobile);
		run(e);
		expect(e.text()).toBe("- 08:15 ");
	});

	it.each<[string, (e: JournalEditor) => void, RegExp]>([
		["plugin off", (e) => (e.settings.general.isPluginActivated = false), /disabled/],
		["platform opt-out", (e) => (e.settings.general.enabledPlatforms = "mobile"), /disabled/],
		["note opt-out", (e) => (e.frontmatter.unisastra = false), /disabled/],
		["another active editor", (e) => (e.flags.active = false), /changed/],
		["Reading Mode", (e) => (e.flags.source = false), /changed/],
		["a detached editor", (e) => (e.cm.dom.isConnected = false), /changed/],
		["Hemingway", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true), /Hemingway/],
		["IME composing", (e) => (e.cm.composing = true), /compos/],
		["IME composition started", (e) => (e.cm.compositionStarted = true), /compos/],
	])("refuses with %s", (_name, change, reason) => {
		const e = journalEditor("|");
		change(e);
		expectRefusal(e, reason);
	});

	it("refuses a read-only editor", () => {
		expectRefusal(journalEditor("|", EditorState.readOnly.of(true)), /changed/);
	});

	it("refuses multiple selections", () => {
		const e = journalEditor("\n\n");
		e.cm.state = e.cm.state.update({
			selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(1)]),
		}).state;
		expectRefusal(e, /[Mm]ultiple/);
	});

	it("refuses an entry that would land outside the focused outline", () => {
		const e = journalEditor("- a\n  - b|\n  - c");
		const line = e.cm.state.doc.line(2);
		e.cm.dispatch({ effects: outlinerFocusEffect.of({ from: line.from, to: line.to }) });
		expectRefusal(e, /focused outline/);
	});

	it("inserts at the end of a focused subtree", () => {
		const e = journalEditor("# x\n- a|\n# y");
		const line = e.cm.state.doc.line(2);
		e.cm.dispatch({ effects: outlinerFocusEffect.of({ from: line.from, to: line.to }) });
		run(e);
		expect(e.text()).toBe("# x\n- a\n- 08:15 \n# y");
	});
});

describe("new-journal-entry command", () => {
	function command() {
		const e = journalEditor("|");
		journalCommands(e.tm)[0]?.load();
		const registered = e.addCommand.mock.calls[0]?.[0];
		return { e, registered };
	}

	it("is part of the command registry", () => {
		const stub: unknown = new Proxy(() => undefined, { get: () => stub });
		expect(Object.keys(getCommands(stub as never))).toContain("new-journal-entry");
	});

	it("has no side effect while checking", () => {
		const { e, registered } = command();
		expect(registered).toMatchObject({ id: "new-journal-entry", name: "New journal entry" });
		const target = vi.spyOn(e.toolbar, "target");
		expect(registered.editorCheckCallback(true, { cm: e.view })).toBe(true);
		expect(target).not.toHaveBeenCalled();
		expect(e.text()).toBe("");
		expect(registered.editorCheckCallback(false, { cm: e.view })).toBe(true);
		expect(e.text()).toMatch(/^- \d\d:\d\d $/);
	});

	it("is hidden without a CM6 editor or on a disallowed platform", () => {
		const { e, registered } = command();
		expect(registered.editorCheckCallback(false, {})).toBe(false);
		e.settings.general.enabledPlatforms = "mobile";
		expect(registered.editorCheckCallback(false, { cm: e.view })).toBe(false);
		expect(e.text()).toBe("");
	});
});
