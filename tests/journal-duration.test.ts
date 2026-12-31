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
const formAt = (start: JournalTime, end: JournalTime, now = t(9, 45)) =>
	createDurationForm(start, end, () => now);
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
		const request = prompt.mock.calls[0]?.[1];
		expect(request).toEqual({ start: t(9), initialEnd, now: expect.any(Function) });
		expect(request?.now()).toEqual(t(9, 45));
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
		const form = formAt(t(9), t(9, 45));
		expect(form.value).toBe("09:45");
		expect(form.submit()).toEqual({ kind: "save", end: t(9, 45) });
		expect(form.submit()).toEqual({ kind: "ignore" });
	});

	it.each(["9:35", "09:35", "0935", "935", "9.35"])("reads %j as 09:35", (value) => {
		const blurred = formAt(t(9), t(10));
		blurred.setValue(value);
		expect(blurred.blur("end")).toBeNull();
		expect(blurred.value).toBe("09:35");
		const saved = formAt(t(9), t(10));
		saved.setValue(value);
		expect(saved.submit()).toEqual({ kind: "save", end: t(9, 35) });
		expect(saved.value).toBe("09:35");
	});

	it.each(["", "24:00", "25:00", "9:5", "12:60", "95", "9-35", "9:35 AM", "1:35pm", "09:35:00"])(
		"rejects the end %j and keeps the duration",
		(value) => {
			const form = formAt(t(9), t(10));
			form.setValue(value);
			const error = { kind: "error", field: "end", message: expect.stringMatching(/24-hour/) };
			expect(form.blur("end")).toEqual(error);
			expect(form.submit()).toEqual(error);
			expect(form.submit()).toEqual(error);
			expect(form.value).toBe(value);
			expect(form.duration).toBe("60");
			expect(form.nextDay).toBe(false);
		},
	);

	it("refuses an end equal to the start", () => {
		const form = formAt(t(9), t(10));
		form.setValue("900");
		expect(form.submit()).toMatchObject({ kind: "error", field: "end", message: /differ/ });
		expect(form.duration).toBe("60");
	});

	it.each([
		[t(9), t(9, 45), "45"],
		[t(9), t(9), ""],
		[t(23), t(1), "120"],
	])("starts from %j to %j with the duration %j", (start, end, duration) => {
		expect(formAt(start, end).duration).toBe(duration);
	});

	it("keeps the duration in step with the end", () => {
		const form = formAt(t(9), t(9, 45));
		form.setValue("1035");
		expect([form.duration, form.nextDay]).toEqual(["95", false]);
		form.setValue("8:59");
		expect([form.duration, form.nextDay]).toEqual(["1439", true]);
	});

	it.each([
		["1", "09:01", false],
		["45", "09:45", false],
		["900", "00:00", true],
		["1439", "08:59", true],
	])("turns %s minutes into the end %s", (duration, end, nextDay) => {
		const form = formAt(t(9), t(10));
		form.setDuration(duration);
		expect([form.value, form.duration, form.nextDay]).toEqual([end, duration, nextDay]);
		expect(form.blur("duration")).toBeNull();
	});

	it.each(["", "0", "1440", "-5", "1.5", "1e2", "abc"])(
		"rejects the duration %j and keeps the end",
		(duration) => {
			const form = formAt(t(9), t(10));
			form.setDuration(duration);
			const error = { kind: "error", field: "duration", message: expect.stringMatching(/1439/) };
			expect(form.blur("duration")).toEqual(error);
			expect(form.submit()).toEqual(error);
			expect([form.value, form.duration]).toEqual(["10:00", duration]);
		},
	);

	it.each([15, 30, 45, 60])("sets the end %i minutes after the start", (length) => {
		const form = formAt(t(9), t(10));
		form.setValue("nonsense");
		expect(form.choose(length)).toBeNull();
		expect(form.submit()).toEqual({ kind: "save", end: t(length === 60 ? 10 : 9, length % 60) });
		expect(form.duration).toBe(String(length));
	});

	it("reads the time when Now is chosen, not when the form opened", () => {
		let time = t(9, 45);
		const form = createDurationForm(t(9), t(9, 45), () => time);
		time = t(10, 5);
		expect(form.chooseNow()).toBeNull();
		expect([form.value, form.duration]).toEqual(["10:05", "65"]);
	});

	it("says at once that Now equals the start", () => {
		const form = formAt(t(9), t(10), t(9));
		expect(form.chooseNow()).toMatchObject({ kind: "error", field: "end", message: /differ/ });
		expect([form.value, form.duration]).toEqual(["09:00", "60"]);
	});

	it.each<[string, (form: ReturnType<typeof formAt>) => unknown]>([
		["a quick choice", (form) => form.choose(120)],
		["Now", (form) => form.chooseNow()],
		["a duration", (form) => form.setDuration("120")],
		["an end", (form) => form.setValue("01:00")],
	])("asks twice before crossing midnight after %s", (_name, change) => {
		const form = formAt(t(23), t(0, 30), t(1));
		expect(form.submit()).toMatchObject({ kind: "confirm" });
		change(form);
		expect(form.nextDay).toBe(true);
		expect(form.submit()).toMatchObject({ kind: "confirm", message: /next day/ });
		expect(form.submit()).toMatchObject({ kind: "save" });
	});

	it("keeps a pending confirmation when a field only loses focus", () => {
		const form = formAt(t(23), t(1));
		form.setValue("100");
		expect(form.submit()).toMatchObject({ kind: "confirm" });
		expect(form.blur("end")).toBeNull();
		expect(form.blur("duration")).toBeNull();
		expect(form.submit()).toEqual({ kind: "save", end: t(1) });
	});
});

describe("duration modal", () => {
	function open(start = t(23), initialEnd = t(23, 30), now = t(23, 40)) {
		const doc = new FakeDocument();
		const contentEl = doc.createElement();
		host.contentEl = contentEl;
		const result = openDurationModal({} as never, { start, initialEnd, now: () => now });
		const modal = modals[0] as { title: string; closed: number; close: () => void };
		type Node = FakeElement & { type: string; value: string; selected: boolean };
		const all = () => contentEl.all() as Node[];
		const node = (match: (el: Node) => boolean) => all().find(match) as Node;
		const byId = (id: string) => node((el) => el.attributes.get("id") === id);
		const labelled = (text: string) =>
			byId(
				node((el) => el.textContent === text && el.attributes.has("for")).attributes.get(
					"for",
				) as string,
			);
		const end = labelled("End");
		const duration = labelled("Duration");
		const message = node((el) => el.attributes.get("role") === "alert");
		return {
			all,
			byId,
			contentEl,
			doc,
			end,
			duration,
			message,
			modal,
			result,
			form: node((el) => el.className === "unisastra-duration-form"),
			button: (text: string) => node((el) => el.textContent === text),
			hint: () => node((el) => el.textContent === "next day"),
			type: (input: Node, value: string) => {
				input.value = value;
				input.fire("input");
			},
		};
	}

	it("shows the start and two labelled, prefilled fields, with End selected", () => {
		const m = open();
		expect(m.modal.title).toBe("Set entry duration");
		const texts = m.all().map((el) => el.textContent);
		expect(texts).toContain("Start");
		expect(texts).toContain("23:00");
		expect([m.end.value, m.duration.value]).toEqual(["23:30", "30"]);
		expect(m.doc.activeElement).toBe(m.end);
		expect(m.end.selected).toBe(true);
	});

	it("uses plain text fields, never the system time input", () => {
		const m = open();
		expect(m.all().map((el) => el.type)).not.toContain("time");
		for (const input of [m.end, m.duration]) {
			expect(input.type).toBe("text");
			expect(input.attributes.get("inputmode")).toBe("numeric");
			expect(input.attributes.get("autocomplete")).toBe("off");
		}
		expect(m.end.attributes.get("placeholder")).toBe("HH:mm");
	});

	it("names the duration field with its unit", () => {
		const m = open();
		const ids = m.duration.attributes.get("aria-labelledby")?.split(" ") ?? [];
		expect(ids.map((id) => m.byId(id).textContent)).toEqual(["Duration", "min"]);
	});

	it("keeps both fields in step and marks the next day before saving", () => {
		const m = open();
		expect(m.hint().hidden).toBe(true);
		m.type(m.end, "0015");
		expect(m.end.value).toBe("0015");
		expect(m.duration.value).toBe("75");
		expect(m.hint().hidden).toBe(false);
		expect(m.end.attributes.get("aria-describedby")).toBe(m.hint().attributes.get("id"));
		m.type(m.duration, "20");
		expect(m.end.value).toBe("23:20");
		expect(m.hint().hidden).toBe(true);
		expect(m.end.attributes.has("aria-describedby")).toBe(false);
	});

	it("normalises the end on blur", () => {
		const m = open();
		m.type(m.end, "2345");
		m.end.fire("blur");
		expect(m.end.value).toBe("23:45");
	});

	it.each([
		["end", "24:00"],
		["duration", "0"],
	] as const)("links an inline error to the %s field until it changes", (field, value) => {
		const m = open();
		const input = m[field];
		m.type(input, value);
		expect(m.message.textContent).toBe("");
		input.fire("blur");
		expect(m.message.textContent).not.toBe("");
		expect(input.attributes.get("aria-invalid")).toBe("true");
		expect(input.attributes.get("aria-describedby")).toBe(m.message.attributes.get("id"));
		m.type(input, "1");
		expect(m.message.textContent).toBe("");
		expect(input.attributes.has("aria-invalid")).toBe(false);
		expect(m.modal.closed).toBe(0);
	});

	it.each([
		["15 min", "23:15", "15"],
		["30 min", "23:30", "30"],
		["45 min", "23:45", "45"],
		["60 min", "00:00", "60"],
		["Now", "23:40", "40"],
	])("the %s button fills both fields without saving", (text, end, duration) => {
		const m = open(t(23), t(23, 5));
		expect(m.button(text).type).toBe("button");
		m.type(m.end, "x");
		m.end.fire("blur");
		m.button(text).click();
		expect([m.end.value, m.duration.value]).toEqual([end, duration]);
		expect(m.message.textContent).toBe("");
		expect(m.end.attributes.has("aria-invalid")).toBe(false);
		expect(m.modal.closed).toBe(0);
	});

	it.each(["end", "duration"] as const)("Enter in the %s field saves once", async (field) => {
		const m = open();
		m[field].fire("keydown", { key: "Enter" });
		m.form.fire("submit");
		expect(await m.result).toEqual(t(23, 30));
		expect(m.modal.closed).toBe(1);
	});

	it.each(["end", "duration"] as const)(
		"needs a second, non-repeated submit in the %s field to cross midnight",
		async (field) => {
			const m = open();
			m.type(m.end, "01:00");
			m[field].fire("keydown", { key: "Enter" });
			expect(m.message.textContent).toMatch("next day");
			m[field].fire("keydown", { key: "Enter", repeat: true });
			expect(m.modal.closed).toBe(0);
			expect(m[field].attributes.has("aria-invalid")).toBe(false);
			m.end.fire("blur");
			m.button("Save as next day").click();
			m.form.fire("submit");
			expect(await m.result).toEqual(t(1));
		},
	);

	it("puts Cancel before Save and ignores a held Enter on the buttons", () => {
		const m = open();
		const save = m.button("Save");
		expect(save.parent?.children.map((el) => el.textContent)).toEqual(["Cancel", "Save"]);
		const preventDefault = vi.fn();
		save.fire("keydown", { key: "Enter", repeat: true, preventDefault });
		expect(preventDefault).toHaveBeenCalled();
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
