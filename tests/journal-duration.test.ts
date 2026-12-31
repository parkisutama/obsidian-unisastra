// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { undo, undoDepth } from "@codemirror/commands";
import { EditorSelection, EditorState, Text } from "@codemirror/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { journalCommands } from "@/capabilities/commands/journal";
import {
	createDurationForm,
	type DurationPrompt,
	planDuration,
	setJournalDuration,
} from "@/capabilities/features/journaling/duration";
import { openDurationModal } from "@/capabilities/features/journaling/duration-modal";
import type { JournalTime } from "@/cm6/journal-entry";
import { outlinerFocusEffect } from "@/cm6/outliner/effects";
import { type JournalEditor, journalEditor } from "./fixtures/journal-editor";
import { FakeDocument, type FakeElement } from "./fixtures/toolbar-dom";

const notices = vi.hoisted(() => [] as string[]);
const modals = vi.hoisted(() => [] as unknown[]);
const host = vi.hoisted(() => ({ contentEl: null as unknown }));
vi.mock("obsidian", () => ({
	editorInfoField: {},
	ItemView: class {},
	MarkdownView: class {},
	Modal: class {
		contentEl = host.contentEl;
		title = "";
		closed = 0;
		onClose = () => {};
		constructor() {
			modals.push(this);
		}
		setTitle(title: string) {
			this.title = title;
		}
		open() {}
		close() {
			this.closed++;
			this.onClose();
		}
	},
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
	modals.length = 0;
});

const t = (hour: number, minute = 0): JournalTime => ({ hour, minute });
const clock = () => new Date(2026, 11, 31, 9, 45);
const answer = (end: JournalTime | null) => vi.fn<DurationPrompt>(async () => end);
const run = (e: JournalEditor, prompt: DurationPrompt) =>
	setJournalDuration(e.tm, e.view, prompt, clock);

async function expectRefusal(e: JournalEditor, reason: RegExp) {
	const before = { doc: e.cm.state.doc, selection: e.cm.state.selection };
	const prompt = answer(t(9, 45));
	await run(e, prompt);
	expect(prompt).not.toHaveBeenCalled();
	expect(e.cm.state.doc).toBe(before.doc);
	expect(e.cm.state.selection).toBe(before.selection);
	expect(undoDepth(e.cm.state)).toBe(0);
	expect(notices).toEqual([expect.stringMatching(reason)]);
}

describe("JM-03 duration edit", () => {
	it.each([
		["adds an end time", "- 09:00 Talk|", "- 09:00–09:45 Talk|"],
		["replaces an end time", "- 09:00–10:00 Talk|", "- 09:00–09:45 Talk|"],
		["keeps the caret before the token", "|- 09:00 Talk", "|- 09:00–09:45 Talk"],
		["keeps the caret inside the start time", "- 09|:00 Talk", "- 09|:00–09:45 Talk"],
		["moves a caret right after the start time past the end", "- 09:00|", "- 09:00–09:45|"],
		["keeps the caret inside a replaced end", "- 09:00–10|:00 x", "- 09:00–09|:45 x"],
		["keeps a selection on its text", "- 09:00 |Talk|", "- 09:00–09:45 |Talk|"],
		[
			"keeps checkbox, children and block IDs",
			"- [x] 09:00 Talk ^abc\n\t- child| ^def\n\t  10:00 - 11:00\n- 12:00 next",
			"- [x] 09:00–09:45 Talk ^abc\n\t- child| ^def\n\t  10:00 - 11:00\n- 12:00 next",
		],
		["edits a nested entry", "- 08:00 a\n  - 09:00 b|", "- 08:00 a\n  - 09:00–09:45 b|"],
	])("%s", async (_name, before, after) => {
		const e = journalEditor(before);
		await run(e, answer(t(9, 45)));
		expect(e.marked()).toBe(after);
		expect(notices).toEqual([]);
		expect(e.cm.focus).toHaveBeenCalled();
	});

	it("is one input.journal undo step", async () => {
		const e = journalEditor("- 09:00| Talk");
		const dispatch = vi.spyOn(e.cm, "dispatch");
		await run(e, answer(t(9, 45)));
		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(e.cm.state.update(dispatch.mock.calls[0][0]).isUserEvent("input.journal")).toBe(true);
		expect(undoDepth(e.cm.state)).toBe(1);
		undo(e.cm);
		expect(e.marked()).toBe("- 09:00| Talk");
	});

	it.each([
		["- 09:00 x|", t(9, 45)],
		["- 09:00–10:00 x|", t(10)],
	])("prefills %s", async (text, initialEnd) => {
		const e = journalEditor(text);
		const prompt = answer(null);
		await run(e, prompt);
		expect(prompt.mock.calls[0]?.[1]).toEqual({ start: t(9), initialEnd });
	});

	it.each([
		["Cancel", null],
		["an unchanged end", t(10)],
	])("writes nothing on %s", async (_name, end) => {
		const e = journalEditor("- 09:00–10:00 x|");
		await run(e, answer(end));
		expect(e.text()).toBe("- 09:00–10:00 x");
		expect(undoDepth(e.cm.state)).toBe(0);
		expect(notices).toEqual([]);
		expect(e.cm.focus).toHaveBeenCalled();
	});

	it.each([
		"- 08:00 – 09:00 x|",
		"- 08:00 - 09:00|",
		"- 08:00-09:00|",
		"- [ ] 08:00—09:00 x|",
		"- 08:00– 09:00|",
		"- 08:00–9:00|",
		"- 08:00 - 09:00 x\n  child|",
		"- 07:00 a\n  - 08:00-09:00|",
	])("refuses to add a second end time: %s", async (text) => {
		await expectRefusal(journalEditor(text), /already has a time range/);
	});

	it.each([
		["a paragraph", "09:00 te|xt", /timed journal entry/],
		["a code block", "- 09:00 a\n  ```\n  c|\n  ```", /code/],
		["a selection over two entries", "- 09:00 |a\n- 10:00| b", /one journal entry/],
	])("refuses on %s", async (_name, text, reason) => {
		await expectRefusal(journalEditor(text), reason);
	});

	it.each<[string, (e: JournalEditor) => void, RegExp]>([
		["Hemingway", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true), /Hemingway/],
		["IME composing", (e) => (e.cm.composing = true), /compos/],
		["Reading Mode", (e) => (e.flags.source = false), /changed/],
		["note opt-out", (e) => (e.frontmatter.unisastra = false), /disabled/],
	])("refuses before asking with %s", async (_name, change, reason) => {
		const e = journalEditor("- 09:00 x|");
		change(e);
		await expectRefusal(e, reason);
	});

	it("refuses an entry whose time is outside the focused outline", async () => {
		const e = journalEditor("- 09:00 a\n  - b|");
		const line = e.cm.state.doc.line(2);
		e.cm.dispatch({ effects: outlinerFocusEffect.of({ from: line.from, to: line.to }) });
		await expectRefusal(e, /focused outline/);
	});

	it.each<[string, (e: JournalEditor) => void]>([
		["the document", (e) => e.cm.dispatch({ changes: { from: e.text().length, insert: "!" } })],
		["the range", (e) => e.cm.dispatch({ selection: { anchor: 0 } })],
		[
			"the range count",
			(e) =>
				e.cm.dispatch({
					selection: EditorSelection.create(
						[e.cm.state.selection.main, EditorSelection.cursor(0)],
						0,
					),
				}),
		],
		["the file", (e) => e.flags.generation++],
		["the active editor", (e) => (e.flags.active = false)],
		["Hemingway", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true)],
		["the plugin", (e) => (e.settings.general.isPluginActivated = false)],
		[
			"read-only",
			(e) => {
				e.cm.state = EditorState.create({
					doc: e.cm.state.doc,
					selection: e.cm.state.selection,
					extensions: [EditorState.readOnly.of(true)],
				});
			},
		],
	])("writes nothing when %s changes while the modal is open", async (_name, change) => {
		const e = journalEditor("- 09:00 Talk|");
		let after = "";
		await run(e, async () => {
			change(e);
			after = e.text();
			return t(9, 45);
		});
		expect(e.text()).toBe(after);
		expect(e.text()).not.toContain("–");
		expect(notices).toHaveLength(1);
		expect(e.cm.focus).toHaveBeenCalled();
	});

	it("plans without touching an editor", () => {
		const doc = Text.of(["- 09:00 x"]);
		expect(planDuration(doc, 0, 0, 4)).toMatchObject({ ok: true });
		expect(planDuration(Text.of(["x"]), 0, 0, 4)).toMatchObject({ ok: false });
	});
});

describe("duration form", () => {
	it("saves a later end once", () => {
		const form = createDurationForm(t(9), t(9, 45));
		expect(form.value).toBe("09:45");
		expect(form.submit()).toEqual({ kind: "save", end: t(9, 45) });
		expect(form.submit()).toEqual({ kind: "ignore" });
	});

	it.each(["09:00", "", "25:00"])("rejects the end %j", (value) => {
		const form = createDurationForm(t(9), t(10));
		form.setValue(value);
		expect(form.submit()).toMatchObject({ kind: "error" });
		expect(form.submit()).toMatchObject({ kind: "error" });
	});

	it("asks twice before crossing midnight, and again after a change", () => {
		const form = createDurationForm(t(23), t(1));
		expect(form.submit()).toMatchObject({ kind: "confirm", message: /next day/ });
		form.setValue("02:00");
		expect(form.submit()).toMatchObject({ kind: "confirm" });
		expect(form.submit()).toEqual({ kind: "save", end: t(2) });
	});
});

describe("duration modal", () => {
	function open() {
		const doc = new FakeDocument();
		const contentEl = doc.createElement();
		host.contentEl = contentEl;
		const result = openDurationModal({} as never, { start: t(23), initialEnd: t(23, 30) });
		const modal = modals[0] as { title: string; closed: number; close: () => void };
		const node = (match: (el: FakeElement & { type?: string; value?: string }) => boolean) =>
			contentEl.all().find(match) as FakeElement & { value: string };
		const input = node((el) => el.type === "time");
		return {
			contentEl,
			doc,
			input,
			modal,
			result,
			form: input.parent?.parent as FakeElement,
			button: (text: string) => node((el) => el.textContent === text),
			alert: () => node((el) => el.attributes.get("role") === "alert").textContent,
		};
	}

	it("shows the start, a labelled prefilled input and focuses it", () => {
		const m = open();
		expect(m.modal.title).toBe("Set entry duration");
		expect(m.contentEl.all().map((el) => el.textContent)).toContain("Starts at 23:00.");
		expect(m.input.value).toBe("23:30");
		expect(m.input.parent?.textContent).toBe("End time");
		expect(m.doc.activeElement).toBe(m.input);
	});

	it("Enter saves once", async () => {
		const m = open();
		m.input.fire("keydown", { key: "Enter" });
		m.form.fire("submit");
		expect(await m.result).toEqual(t(23, 30));
		expect(m.modal.closed).toBe(1);
	});

	it("needs a second, non-repeated submit to cross midnight", async () => {
		const m = open();
		m.input.value = "01:00";
		m.input.fire("input");
		m.input.fire("keydown", { key: "Enter" });
		expect(m.alert()).toMatch("next day");
		m.input.fire("keydown", { key: "Enter", repeat: true });
		expect(m.modal.closed).toBe(0);
		m.button("Save as next day").click();
		m.form.fire("submit");
		expect(await m.result).toEqual(t(1));
	});

	it("ignores a held Enter on the focused Save button", () => {
		const m = open();
		const preventDefault = vi.fn();
		m.button("Save").fire("keydown", { key: "Enter", repeat: true, preventDefault });
		expect(preventDefault).toHaveBeenCalled();
	});

	it("shows an error inline, and a change clears it", () => {
		const m = open();
		m.input.value = "23:00";
		m.input.fire("input");
		m.form.fire("submit");
		expect(m.alert()).not.toBe("");
		m.input.value = "23:10";
		m.input.fire("input");
		expect(m.alert()).toBe("");
		expect(m.modal.closed).toBe(0);
	});

	it.each([
		["Cancel", (m: ReturnType<typeof open>) => m.button("Cancel").click()],
		["Escape", (m: ReturnType<typeof open>) => m.modal.close()],
	])("%s resolves to nothing", async (_name, dismiss) => {
		const m = open();
		dismiss(m);
		expect(await m.result).toBeNull();
	});
});

describe("set-journal-duration command", () => {
	it("opens nothing while checking", () => {
		const e = journalEditor("- 09:00 x|");
		journalCommands(e.tm)[1]?.load();
		const registered = e.addCommand.mock.calls[0]?.[0];
		expect(registered).toMatchObject({ id: "set-journal-duration", name: "Set entry duration" });
		const target = vi.spyOn(e.toolbar, "target");
		expect(registered.editorCheckCallback(true, { cm: e.view })).toBe(true);
		expect(target).not.toHaveBeenCalled();
		expect(modals).toHaveLength(0);
	});
});
