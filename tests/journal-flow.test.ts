// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { redo, undo, undoDepth } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import { EditorSelection, type Extension, Text } from "@codemirror/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	finishActivity,
	logFinished,
	startActivity,
} from "@/capabilities/features/journaling/flow";
import {
	openStartTimeModal,
	type StartPrompt,
} from "@/capabilities/features/journaling/start-time-modal";
import { readJournalDay } from "@/cm6/journal-day";
import { type JournalTime, scanJournalLines } from "@/cm6/journal-entry";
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
const at =
	(hour: number, minute = 0) =>
	() =>
		new Date(2026, 11, 31, hour, minute, 59);
const unused = (id: "core" | "navigator") => ({
	id,
	unavailable: () => "off",
	match: () => null,
	pathFor: () => "",
});

/** The fixture's note is Daily/2026-12-31.md, today for every clock here */
function editor(marked: string, extensions: Extension = []) {
	const e = journalEditor(marked, extensions);
	Object.assign(e.tm as object, {
		dailySources: { core: unused("core"), navigator: unused("navigator") },
	});
	return e;
}
const file = (e: JournalEditor) =>
	(
		e.tm as { writingModeContext: { capture: () => { file: { path: string } } } }
	).writingModeContext.capture().file;

const answer = (start: JournalTime | null) => vi.fn<StartPrompt>(async () => start);
const start = (e: JournalEditor, clock = at(9, 45)) => startActivity(e.tm, e.view, clock);
const finish = (e: JournalEditor, clock = at(9, 45)) => finishActivity(e.tm, e.view, clock);
const log = (e: JournalEditor, clock = at(9, 45), prompt: StartPrompt = answer(null)) =>
	logFinished(e.tm, e.view, prompt, clock);

const type = (e: JournalEditor, text: string) => e.cm.dispatch(e.cm.state.replaceSelection(text));
const day = (e: JournalEditor, now: JournalTime) => {
	const result = readJournalDay(e.cm.state.doc, now, e.cm.state.tabSize);
	if (!result.ok) {
		throw new Error(result.reason);
	}
	return result.day;
};
const running = (e: JournalEditor, now: JournalTime) => day(e, now).running?.time.start ?? null;

/** Runs one action and checks that it is exactly one transaction and one undo step */
async function step(e: JournalEditor, action: () => unknown, after: string, scroll = true) {
	const before = e.marked();
	const depth = undoDepth(e.cm.state);
	const dispatch = vi.spyOn(e.cm, "dispatch");
	await action();
	expect(notices).toEqual([]);
	expect(dispatch).toHaveBeenCalledTimes(1);
	const spec = dispatch.mock.calls[0][0];
	expect(spec.scrollIntoView ?? false).toBe(scroll);
	dispatch.mockRestore();
	expect(e.marked()).toBe(after);
	expect(e.cm.focus).toHaveBeenCalled();
	expect(undoDepth(e.cm.state)).toBe(depth + 1);
	undo(e.cm);
	expect(e.marked()).toBe(before);
	redo(e.cm);
	expect(e.marked()).toBe(after);
}

async function expectRefusal(e: JournalEditor, action: () => unknown, reason: RegExp) {
	const before = { doc: e.cm.state.doc, selection: e.cm.state.selection };
	const depth = undoDepth(e.cm.state);
	await action();
	expect(e.cm.state.doc).toBe(before.doc);
	expect(e.cm.state.selection).toBe(before.selection);
	expect(undoDepth(e.cm.state)).toBe(depth);
	expect(notices).toEqual([expect.stringMatching(reason)]);
}

const actions = [
	["start", (e: JournalEditor) => start(e)],
	["finish", (e: JournalEditor) => finish(e)],
	["log finished", (e: JournalEditor) => log(e)],
] as const;

describe("JF-A1 one full cycle", () => {
	it("starts, finishes, reflects and starts again", async () => {
		const head = "- 08:15–09:40 Menulis bab 2\n- 09:42 Pembukanya terlalu panjang";
		const e = editor(`${head}\n- |`);
		await step(e, () => start(e, at(9, 55)), `${head}\n- [ ] 09:55 |`);
		expect(running(e, t(9, 55))).toEqual(t(9, 55));
		type(e, "Revisi pembuka");

		const done = `${head}\n- [x] 09:55–11:10 Revisi pembuka`;
		await step(e, () => finish(e, at(11, 10)), `${done}|`, false);
		expect(running(e, t(11, 10))).toBeNull();
		expect(day(e, t(11, 10)).lastTime).toEqual(t(11, 10));
		type(e, "\n  - Lebih lancar\n- ");

		await step(e, () => start(e, at(11, 15)), `${done}\n  - Lebih lancar\n- [ ] 11:15 |`);
		expect(running(e, t(11, 15))).toEqual(t(11, 15));
	});
});

describe("JF-A2 logging after the fact", () => {
	it("continues from a changed end without gap or overlap", async () => {
		const e = editor("- 08:00–09:00 a|");
		await step(e, () => log(e, at(11)), "- 08:00–09:00 a\n- [x] |09:00|–11:00 ");
		expect(day(e, t(11)).lastTime).toEqual(t(11));
		const from = e.text().indexOf("11:00");
		e.cm.dispatch({ changes: { from, to: from + 5, insert: "10:15" } });
		e.cm.dispatch({ selection: { anchor: e.text().length } });
		type(e, "b");
		await step(
			e,
			() => log(e, at(11)),
			"- 08:00–09:00 a\n- [x] 09:00–10:15 b\n- [x] |10:15|–11:00 ",
		);
		expect(day(e, t(11)).entries.map((entry) => [entry.time.start, entry.time.end])).toEqual([
			[t(8), t(9)],
			[t(9), t(10, 15)],
			[t(10, 15), t(11)],
		]);
	});

	it("replaces the selected start time when the writer types", async () => {
		const e = editor("- 08:00–09:00 a|");
		await log(e, at(13));
		type(e, "12:30");
		expect(e.text()).toBe("- 08:00–09:00 a\n- [x] 12:30–13:00 ");
	});

	it("starts from the start of an entry that has one time", async () => {
		const e = editor("- 09:42 note|");
		await step(e, () => log(e), "- 09:42 note\n- [x] |09:42|–09:45 ");
	});
});

describe("starting the task on the caret's line", () => {
	it.each([
		["a bullet", "- Revisi| pembuka", "- [ ] 09:45 Revisi| pembuka"],
		["a task", "- [ ] Revisi| ^id", "- [ ] 09:45 Revisi| ^id"],
		["a noted time", "- 09:36 Revisi|", "- [ ] 09:45 Revisi|"],
		["a planned time", "- [ ] 15:00 Rapat|", "- [ ] 09:45 Rapat|"],
		["an empty bullet", "- |", "- [ ] 09:45 |"],
		["a bare marker", "-|", "- [ ] 09:45 |"],
		["a numbered item", "10. a|", "10. [ ] 09:45 a|"],
		["a caret before the text", "- |Revisi", "- [ ] 09:45 |Revisi"],
		["a caret before the marker", "|- Revisi", "|- [ ] 09:45 Revisi"],
		["children", "- a|\n    - b\n- c", "- [ ] 09:45 a|\n    - b\n- c"],
		["a line above other entries", "- a|\n- 09:00–09:30 b", "- [ ] 09:45 a|\n- 09:00–09:30 b"],
	])("keeps %s where it is", async (_name, before, after) => {
		const e = editor(before);
		await step(e, () => start(e), after);
		expect(running(e, t(9, 45))).toEqual(t(9, 45));
	});

	it("keeps an unused reflection that holds text below it apart", async () => {
		const e = editor("- a|\n- 08:00–09:00 b\n  - \nText");
		await step(e, () => start(e), "- [ ] 09:45 a|\n- 08:00–09:00 b\n  - \nText");
	});

	it("also drops an unused reflection elsewhere", async () => {
		const e = editor("- a|\n- 08:00–09:00 b\n  - ");
		await step(e, () => start(e), "- [ ] 09:45 a|\n- 08:00–09:00 b");
	});

	it.each([
		["a finished task without a time", "- [x] a|"],
		["a loose range", "- 08:00-09:00 a|"],
		["a loose range after two spaces", "-  08:00-09:00 a|"],
		["another checkbox state", "- [-] a|"],
		["another checkbox state after two spaces", "-  [x] a|"],
	])("adds a line below %s instead", async (_name, before) => {
		const e = editor(before);
		await step(e, () => start(e), `${before.replace("|", "")}\n- [ ] 09:45 |`);
	});

	it("is not blocked by a forgotten open task below", async () => {
		const e = editor("- a|\n- [ ] 08:00 old\n- [ ] 09:00 b");
		await step(e, () => start(e), "- [ ] 09:45 a|\n- [ ] 08:00 old\n- [x] 09:00–09:45 b");
	});
});

describe("where a new entry goes", () => {
	const cases = [
		["an empty note", "|", "", ""],
		["a frontmatter-only note", "---\na: 1\n---|", "---\na: 1\n---\n", ""],
		["frontmatter and a final newline", "---\na: 1\n---\n|", "---\na: 1\n---\n", ""],
		["a note ending in a paragraph", "Some text|", "Some text\n", ""],
		["an entry followed by a heading", "- 08:00 a\n## Next|", "- 08:00 a\n", "\n\n## Next"],
		["a subtree", "- 08:00 a\n  - b\n\nText|", "- 08:00 a\n  - b\n", "\n\nText"],
		[
			"a future plan",
			"- 08:00 a\n  - b\n- [ ] 15:00 plan\n\nText|",
			"- 08:00 a\n  - b\n",
			"\n- [ ] 15:00 plan\n\nText",
		],
	] as const;

	it.each(cases)("starts in %s", async (_name, before, head, tail) => {
		const e = editor(before);
		await step(e, () => start(e), `${head}- [ ] 09:45 |${tail}`);
		expect(running(e, t(9, 45))).toEqual(t(9, 45));
	});

	it("appends to a note without entries, wherever the caret is", async () => {
		const e = editor("|\nText");
		await step(e, () => start(e), "\nText\n- [ ] 09:45 |");
	});

	it("separates a paragraph that follows the previous entry directly", async () => {
		const e = editor("- 08:00 a\n  - \nText|");
		await step(e, () => start(e), "- 08:00 a\n- [ ] 09:45 |\n\nText");
	});

	it.each(cases.slice(0, 4))("logs in %s after asking", async (_name, before, head) => {
		const e = editor(before);
		const prompt = answer(t(9, 35));
		await step(e, () => log(e, at(9, 45), prompt), `${head}- [x] |09:35|–09:45 `);
		expect(prompt.mock.calls[0]?.[1]).toEqual({ now: t(9, 45) });
		expect(day(e, t(9, 45)).lastTime).toEqual(t(9, 45));
	});

	it("uses the system clock by default", () => {
		vi.useFakeTimers({ now: new Date(2026, 11, 31, 7, 5) });
		try {
			const e = editor("|");
			startActivity(e.tm, e.view);
			expect(e.text()).toBe("- [ ] 07:05 ");
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("unused reflection", () => {
	it.each([
		["start", (e: JournalEditor) => start(e), "- [ ] 09:45 |"],
		["log", (e: JournalEditor) => log(e), "- [x] |09:00|–09:45 "],
	])("is removed by %s in the same step", async (_name, action, line) => {
		const e = editor("- 08:00–09:00 a\n  - b\n  - \n\nText|");
		await step(e, () => action(e), `- 08:00–09:00 a\n  - b\n${line}\n\nText`);
		expect(day(e, t(9, 45)).emptyReflection).toBeNull();
	});

	it("is started, not removed, when the caret is on it", async () => {
		const e = editor("- 08:00 a\n\t- |");
		await step(e, () => start(e), "- 08:00 a\n\t- [ ] 09:45 |");
	});
});

describe("finish activity", () => {
	it.each([
		["a bare entry", "- [ ] 09:00|", "- [x] 09:00–09:45|"],
		["text and a block ID", "- [ ] 09:00 a| ^id", "- [x] 09:00–09:45 a| ^id"],
		["a caret before the text", "- [ ] 09:00 |a", "- [x] 09:00–09:45 |a"],
		["a numbered entry", "10. [ ] 09:00 a|", "10. [x] 09:00–09:45 a|"],
		["a caret in a child", "- [ ] 09:00 a\n\t- b|", "- [x] 09:00–09:45 a\n\t- b|"],
		["a caret elsewhere", "- [ ] 09:00 a\n\nText|", "- [x] 09:00–09:45 a\n\nText|"],
		[
			"the running entry, not a later note",
			"- [ ] 09:00 a\n- 09:10 note|",
			"- [x] 09:00–09:45 a\n- 09:10 note|",
		],
		[
			"the last of several open tasks",
			"- [ ] 08:00 a\n- [ ] 09:00 b|\n- [ ] 15:00 c",
			"- [ ] 08:00 a\n- [x] 09:00–09:45 b|\n- [ ] 15:00 c",
		],
	])("fills in %s and leaves the caret in place", async (_name, before, after) => {
		const e = editor(before);
		await step(e, () => finish(e), after, false);
		const done = day(e, t(9, 45)).entries.find((entry) => entry.time.end !== null);
		expect(done?.checkbox?.state).toBe("x");
		expect(done?.time.end).toEqual(t(9, 45));
	});

	it("refuses without a running activity", async () => {
		const e = editor("- [x] 09:00–09:30 a\n- 09:31 note\n- [ ] 15:00 plan|");
		await expectRefusal(e, () => finish(e), /No activity is running/);
	});

	it("refuses in the minute the activity started", async () => {
		const e = editor("- [ ] 09:45 a|");
		await expectRefusal(e, () => finish(e), /less than a minute/);
	});
});

describe("refusals of their own", () => {
	it("start on the running activity says it is running", async () => {
		const e = editor("- [ ] Task\n  - [ ] 09:00 Writing|\n- 09:10 x");
		await expectRefusal(e, () => start(e), /already running since 09:00/);
	});

	it("switching waits a minute", async () => {
		const e = editor("- [ ] 09:45 a\n- b|");
		await expectRefusal(e, () => start(e), /less than a minute.*[Ss]witch/);
	});

	it("switching is refused when the running activity is outside the focused outline", async () => {
		const e = editor("- [ ] 09:00 a\n- b|");
		const line = e.cm.state.doc.line(2);
		e.cm.dispatch({ effects: outlinerFocusEffect.of({ from: line.from, to: line.to }) });
		await expectRefusal(e, () => start(e), /focused outline/);
	});

	it("log finished waits for the running activity to be finished", async () => {
		const e = editor("- [ ] 09:00 a|");
		const prompt = answer(t(8));
		await expectRefusal(e, () => log(e, at(9, 45), prompt), /[Ff]inish/);
		expect(prompt).not.toHaveBeenCalled();
	});

	it("log finished explains when no time has passed", async () => {
		const e = editor("- 08:00–09:45 a|");
		const prompt = answer(t(8));
		await expectRefusal(e, () => log(e, at(9, 45), prompt), /No time has passed since 09:45/);
		expect(prompt).not.toHaveBeenCalled();
	});
});

describe.each(actions)("%s guards", (name, action) => {
	// A note on which the action itself would succeed, so only the guard can refuse
	const text = name === "finish" ? "- [ ] 09:00 a\n  - b|" : "- 08:00 a\n  - b|";

	it.each<[string, (e: JournalEditor) => void, RegExp]>([
		["plugin off", (e) => (e.settings.general.isPluginActivated = false), /disabled/],
		["another active editor", (e) => (e.flags.active = false), /changed/],
		["Reading Mode", (e) => (e.flags.source = false), /changed/],
		["Hemingway", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true), /Hemingway/],
		["IME composing", (e) => (e.cm.composing = true), /compos/],
		["another note", (e) => (file(e).path = "Daily/2026-12-30.md"), /today's journal/],
		["an unusable source", (e) => (e.settings.journaling.source = "core"), /today's journal/],
		[
			"multiple selections",
			(e) =>
				e.cm.dispatch({
					selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(3)]),
				}),
			/[Mm]ultiple/,
		],
		[
			"a focused outline that hides the entry",
			(e) => {
				const line = e.cm.state.doc.line(1);
				e.cm.dispatch({ effects: outlinerFocusEffect.of({ from: line.from, to: line.to }) });
			},
			/focused outline/,
		],
	])("refuse with %s", async (_name, change, reason) => {
		const e = editor(text);
		change(e);
		await expectRefusal(e, () => action(e), reason);
	});

	it.each([
		["frontmatter", "---\n- 08:00 a|\n", /frontmatter/],
		["a code block", "- 08:00 a\n\n```\nx|", /code/],
		["an ambiguous entry", "- 08:00 a\n - b|\n- 09:00–09:00 c", /ambiguous/],
	])("refuse on %s", async (_name, marked, reason) => {
		const e = editor(marked);
		await expectRefusal(e, () => action(e), reason);
	});
});

describe("midnight", () => {
	const late = "- [ ] 23:50 late|";

	it("does not treat a later start as running", async () => {
		const e = editor(late);
		await expectRefusal(e, () => finish(e, at(0, 10)), /No activity is running/);
	});

	it("starts a new activity after it", async () => {
		const e = editor("- [ ] 23:50 late\n|");
		await step(e, () => start(e, at(0, 10)), "- [ ] 23:50 late\n- [ ] 00:10 |");
		expect(running(e, t(0, 10))).toEqual(t(0, 10));
	});

	it.each([late, "- 23:50 late|"])("asks for a start after %j", async (text) => {
		const e = editor(text);
		const prompt = answer(t(0, 5));
		await log(e, at(0, 10), prompt);
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(e.text()).toContain("\n- [x] 00:05–00:10 ");
	});
});

describe("log finished prompt", () => {
	it("writes nothing on cancel", async () => {
		const e = editor("Text|");
		await log(e);
		expect(e.marked()).toBe("Text|");
		expect(undoDepth(e.cm.state)).toBe(0);
		expect(notices).toEqual([]);
		expect(e.cm.focus).toHaveBeenCalled();
	});

	it("reads the clock once", async () => {
		const e = editor("|");
		const clock = vi.fn(at(9, 45));
		await log(e, clock, answer(t(9)));
		expect(clock).toHaveBeenCalledTimes(1);
		expect(e.text()).toBe("- [x] 09:00–09:45 ");
	});

	it.each<[string, (e: JournalEditor) => void]>([
		["the document is edited", (e) => e.cm.dispatch({ changes: { from: 0, insert: "!" } })],
		["the caret moves", (e) => e.cm.dispatch({ selection: { anchor: 0 } })],
		["the note is switched", (e) => e.flags.generation++],
		["the note is renamed", (e) => (file(e).path = "Other.md")],
		["the pane is inactive", (e) => (e.flags.active = false)],
		["Hemingway starts", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true)],
		["composition starts", (e) => (e.cm.composing = true)],
		[
			"the outline gets focused elsewhere",
			(e) => e.cm.dispatch({ effects: outlinerFocusEffect.of({ from: 0, to: 1 }) }),
		],
	])("writes nothing when %s while it is open", async (_name, change) => {
		const e = editor("x\ny|");
		let after = "";
		await log(e, at(9, 45), async () => {
			change(e);
			after = e.text();
			return t(9);
		});
		expect(e.text()).toBe(after);
		expect(e.text()).not.toContain("–");
		expect(notices).toHaveLength(1);
	});

	it("writes once when two prompts are answered", async () => {
		const e = editor("|");
		await Promise.all([log(e, at(9, 45), answer(t(9))), log(e, at(9, 45), answer(t(9)))]);
		expect(e.text()).toBe("- [x] 09:00–09:45 ");
		expect(notices).toHaveLength(1);
	});
});

describe("start time modal", () => {
	function open() {
		const doc = new FakeDocument();
		const contentEl = doc.createElement();
		host.contentEl = contentEl;
		const result = openStartTimeModal({} as never, { now: t(9, 45) });
		const modal = modals[0] as { title: string; closed: number; close: () => void };
		type Node = FakeElement & { type: string; value: string };
		const node = (match: (el: Node) => boolean) => (contentEl.all() as Node[]).find(match) as Node;
		const input = node((el) => el.attributes.get("inputmode") === "numeric");
		return {
			contentEl,
			doc,
			input,
			modal,
			result,
			form: node((el) => el.className === "unisastra-duration-form"),
			button: (text: string) => node((el) => el.textContent === text),
			message: node((el) => el.attributes.get("role") === "alert"),
		};
	}

	it("has one focused 24-hour text field", () => {
		const m = open();
		expect(m.modal.title).toBe("Set start time");
		expect(m.input.type).toBe("text");
		expect(m.input.attributes.get("placeholder")).toBe("HH:mm");
		expect((m.contentEl.all() as { type?: string }[]).map((el) => el.type)).not.toContain("time");
		expect(m.doc.activeElement).toBe(m.input);
	});

	it.each([
		["935", t(9, 35)],
		["9:35", t(9, 35)],
		["00:00", t(0)],
	])("reads %j", async (value, time) => {
		const m = open();
		m.input.value = value;
		m.input.fire("keydown", { key: "Enter" });
		m.form.fire("submit");
		expect(await m.result).toEqual(time);
		expect(m.modal.closed).toBe(1);
	});

	it.each([
		["", /24-hour/],
		["25:00", /24-hour/],
		["9:5", /24-hour/],
		["09:45", /before 09:45/],
		["23:00", /before 09:45/],
	])("rejects %j", (value, message) => {
		const m = open();
		m.input.value = value;
		m.form.fire("submit");
		expect(m.message.textContent).toMatch(message);
		expect(m.input.attributes.get("aria-invalid")).toBe("true");
		expect(m.modal.closed).toBe(0);
		m.input.fire("input");
		expect(m.message.textContent).toBe("");
		expect(m.input.attributes.has("aria-invalid")).toBe(false);
	});

	it("ignores a held Enter", () => {
		const m = open();
		m.input.value = "900";
		const preventDefault = vi.fn();
		m.input.fire("keydown", { key: "Enter", repeat: true, preventDefault });
		expect(preventDefault).toHaveBeenCalled();
		preventDefault.mockClear();
		m.button("Save").fire("keydown", { key: "Enter", repeat: true, preventDefault });
		expect(preventDefault).toHaveBeenCalled();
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

const TAB = indentUnit.of("\t");
const FOUR = indentUnit.of("    ");

/** Rows of [name, before, after, editor extension] */
type Case = [string, string, string, Extension?];

describe("sessions: a line without a range or child sessions", () => {
	it.each<Case>([
		["a nested bullet", "- Task\n    - Out|line", "- [ ] Task\n    - [ ] 09:45 Out|line"],
		["a numbered child", "1. Task\n   1. a|", "1. [ ] Task\n   1. [ ] 09:45 a|"],
		["a tab child", "- Task\n\t- a|", "- [ ] Task\n\t- [ ] 09:45 a|"],
		["a grandchild", "- G\n  - P\n    - c|", "- G\n  - [ ] P\n    - [ ] 09:45 c|"],
		["a noted time", "- p\n  - 09:00 a|", "- [ ] p\n  - [ ] 09:45 a|"],
		["an empty child", "- p\n  - |", "- [ ] p\n  - [ ] 09:45 |"],
		["under a checked task", "- [x] P ^p\n  - a| ^c", "- [ ] P ^p\n  - [ ] 09:45 a| ^c"],
		["under an open task", "- [ ] P\n  - a|", "- [ ] P\n  - [ ] 09:45 a|"],
		[
			"under a task with a range",
			"- [x] 08:00–09:00 P ^p\n    - note\n    - a|",
			"- [ ] P ^p\n    - [x] 08:00–09:00\n    - note\n    - [ ] 09:45 a|",
		],
		[
			"under an old entry with a range",
			"- 08:00–09:00 P\n\t- a|\nText",
			"- [ ] P\n\t- [x] 08:00–09:00\n\t- [ ] 09:45 a|\nText",
		],
		[
			"under a range with a continuation line",
			"- 08:00–09:00 P\n  more\n\n  - a|",
			"- [ ] P\n  more\n  - [x] 08:00–09:00\n\n  - [ ] 09:45 a|",
		],
		["under a noted time", "- 08:00 P\n  - a|", "- 08:00 P\n  - [ ] 09:45 a|"],
		["under a plan", "- [ ] 15:00 P\n  - a|", "- [ ] 15:00 P\n  - [ ] 09:45 a|"],
		["under another state", "- [-] P\n  - a|", "- [-] P\n  - [ ] 09:45 a|"],
		["under a loose range", "- 08:00-09:00 P\n  - a|", "- 08:00-09:00 P\n  - [ ] 09:45 a|"],
	])("starts %s in place", async (_name, before, after) => {
		const e = editor(before);
		await step(e, () => start(e), after);
		expect(running(e, t(9, 45))).toEqual(t(9, 45));
	});
});

describe("sessions: resuming", () => {
	it.each<Case>([
		[
			"a finished task",
			"- [x] 08:00–09:00 Write| ^id",
			"- [ ] Write ^id\n  - [x] 08:00–09:00\n  - [ ] 09:45 |",
		],
		["an old entry", "- 08:00–09:00 a|", "- [ ] a\n  - [x] 08:00–09:00\n  - [ ] 09:45 |"],
		["a bare range", "- 08:00–09:00|", "- [ ] \n  - [x] 08:00–09:00\n  - [ ] 09:45 |"],
		[
			"an open range with grandchildren above a paragraph",
			"- [ ] 08:00–09:00 a|\n\t- note ^n\n\t\t- deep\n# H",
			"- [ ] a\n\t- [x] 08:00–09:00\n\t- note ^n\n\t\t- deep\n\t- [ ] 09:45 |\n\n# H",
		],
		[
			"a task right above a paragraph",
			"- 08:00–09:00 a|\n\nText",
			"- [ ] a\n  - [x] 08:00–09:00\n  - [ ] 09:45 |\n\nText",
		],
		[
			"a numbered task",
			"10. [x] 08:00–09:00 a|",
			"10. [ ] a\n    - [x] 08:00–09:00\n    - [ ] 09:45 |",
		],
		["with tabs", "- [x] 08:00–09:00 a|", "- [ ] a\n\t- [x] 08:00–09:00\n\t- [ ] 09:45 |", TAB],
		[
			"with four spaces, nested",
			"- P\n    - [x] 08:00–09:00 a|",
			"- [ ] P\n    - [ ] a\n        - [x] 08:00–09:00\n        - [ ] 09:45 |",
			FOUR,
		],
		[
			"under a range of its own",
			"- 07:00–08:00 P\n  - [x] 08:00–09:00 a|",
			"- [ ] P\n  - [x] 07:00–08:00\n  - [ ] a\n    - [x] 08:00–09:00\n    - [ ] 09:45 |",
		],
		[
			"a range across midnight",
			"- [x] 23:00–01:00 s|",
			"- [ ] s\n  - [x] 23:00–01:00\n  - [ ] 09:45 |",
		],
		[
			"a task with sessions and reflections between them",
			"- [x] Task|\n    - [x] 08:00–09:00 part\n        - thought\n    - between\n    - [x] 09:00–09:10\n- next",
			"- [ ] Task\n    - [x] 08:00–09:00 part\n        - thought\n    - between\n    - [x] 09:00–09:10\n    - [ ] 09:45 |\n- next",
		],
		[
			"a plain bullet with sessions",
			"- Task|\n  - [x] 08:00–09:00",
			"- [ ] Task\n  - [x] 08:00–09:00\n  - [ ] 09:45 |",
		],
		[
			"a noted time with sessions, unchanged",
			"- 08:00 Task|\n  - [x] 08:00–09:00",
			"- 08:00 Task\n  - [x] 08:00–09:00\n  - [ ] 09:45 |",
		],
		[
			"a range that already has sessions",
			"- [x] 07:00–08:00 Task|\n  - [x] 08:00–09:00",
			"- [ ] Task\n  - [x] 07:00–08:00\n  - [x] 08:00–09:00\n  - [ ] 09:45 |",
		],
		[
			"the parent of a bare session",
			"- [x] Task\n  - [x] 08:00–09:00|",
			"- [ ] Task\n  - [x] 08:00–09:00\n  - [ ] 09:45 |",
		],
		[
			"the parent of a bare session with a block ID",
			"- 07:00–08:00 Task\n  - [x] 08:00–09:00 ^s|",
			"- [ ] Task\n  - [x] 07:00–08:00\n  - [x] 08:00–09:00 ^s\n  - [ ] 09:45 |",
		],
		[
			"a nested parent of a bare session",
			"- G\n  - Task\n    - [x] 08:00–09:00|",
			"- [ ] G\n  - [ ] Task\n    - [x] 08:00–09:00\n    - [ ] 09:45 |",
		],
		[
			"a task whose only child is an unused reflection",
			"- 08:00–09:00 a|\n  - ",
			"- [ ] a\n  - [x] 08:00–09:00\n  - [ ] 09:45 |",
		],
	])("resumes %s", async (_name, before, after, extension) => {
		const e = editor(before, extension);
		await step(e, () => start(e), after);
		expect(running(e, t(9, 45))).toEqual(t(9, 45));
	});

	it("keeps every session when resumed twice around another task", async () => {
		const e = editor("- [x] 08:00–08:30 Draft| ^d\n- Mail");
		await step(
			e,
			() => start(e, at(8, 40)),
			"- [ ] Draft ^d\n  - [x] 08:00–08:30\n  - [ ] 08:40 |\n- Mail",
		);
		e.cm.dispatch({ selection: { anchor: e.text().length } });
		await step(
			e,
			() => start(e, at(8, 50)),
			"- [ ] Draft ^d\n  - [x] 08:00–08:30\n  - [x] 08:40–08:50 \n- [ ] 08:50 Mail|",
		);
		e.cm.dispatch({ selection: { anchor: 3 } });
		await step(
			e,
			() => start(e, at(9, 0)),
			"- [ ] Draft ^d\n  - [x] 08:00–08:30\n  - [x] 08:40–08:50 \n  - [ ] 09:00 |\n- [x] 08:50–09:00 Mail",
		);
	});
});

describe("sessions: uneven or fenced trees", () => {
	it.each<Case>([
		[
			"a parent whose first child is indented deeper",
			"- 08:00–09:00 p\n    - a\n  - b|",
			"- [ ] p\n    - [x] 08:00–09:00\n    - a\n  - [ ] 09:45 b|",
		],
		[
			"a task whose first child is indented deeper",
			"- 08:00–09:00 p|\n    - a\n  - b",
			"- [ ] p\n    - [x] 08:00–09:00\n    - a\n  - b\n  - [ ] 09:45 |",
		],
	])("keeps the siblings of %s level", async (_name, before, after) => {
		const e = editor(before);
		await step(e, () => start(e), after);
	});

	it("leaves a parent line that opens a code block alone", async () => {
		const e = editor("- ```\n  x\n  ```\n  - a|");
		await step(e, () => start(e), "- ```\n  x\n  ```\n  - [ ] 09:45 a|");
	});

	it("does not resume through a parent line that opens a code block", async () => {
		const e = editor("- ```\n  x\n  ```\n  - [x] 08:00–09:00|");
		await step(e, () => start(e), "- ```\n  x\n  ```\n  - [x] 08:00–09:00\n- [ ] 09:45 |");
	});
});

describe("sessions: switching", () => {
	it.each<Case>([
		[
			"from a child to its sibling",
			"- [ ] T\n  - [ ] 09:00 a\n  - b|",
			"- [ ] T\n  - [x] 09:00–09:45 a\n  - [ ] 09:45 b|",
		],
		[
			"from a child to its parent",
			"- [ ] T|\n  - [ ] 09:00 a",
			"- [ ] T\n  - [x] 09:00–09:45 a\n  - [ ] 09:45 |",
		],
		[
			"from a parent to its child",
			"- [ ] 09:00 T\n  - a|",
			"- [ ] T\n  - [x] 09:00–09:45\n  - [ ] 09:45 a|",
		],
		[
			"to a tree above",
			"- A|\n- [ ] B\n  - [ ] 09:00 b",
			"- [ ] 09:45 A|\n- [ ] B\n  - [x] 09:00–09:45 b",
		],
		[
			"to a tree below",
			"- [ ] A\n  - [ ] 09:00 a\n- B\n  - b|",
			"- [ ] A\n  - [x] 09:00–09:45 a\n- [ ] B\n  - [ ] 09:45 b|",
		],
		[
			"to a new line from a paragraph",
			"- [ ] A\n  - [ ] 09:00 a\n\nText|",
			"- [ ] A\n  - [x] 09:00–09:45 a\n- [ ] 09:45 |\n\nText",
		],
		[
			"from the parent of a bare session",
			"- [ ] 09:00 T\n  - [x] 08:00–08:30|",
			"- [ ] T\n  - [x] 09:00–09:45\n  - [x] 08:00–08:30\n  - [ ] 09:45 |",
		],
	])("finishes the old one %s", async (_name, before, after) => {
		const e = editor(before);
		await step(e, () => start(e), after);
		expect(running(e, t(9, 45))).toEqual(t(9, 45));
	});

	it("leaves a parent with an older open time alone", async () => {
		const e = editor("- [ ] 08:00 P\n  - a|\n- [ ] 09:00 b");
		await step(e, () => start(e), "- [ ] 08:00 P\n  - [ ] 09:45 a|\n- [x] 09:00–09:45 b");
	});

	it("switches when the note was just opened", async () => {
		const e = editor("- [ ] 09:00 a|");
		await step(
			e,
			() => startActivity(e.tm, e.view, at(9, 45), false),
			"- [x] 09:00–09:45 a\n- [ ] 09:45 |",
		);
	});
});

describe("sessions: a new line instead", () => {
	it.each<Case>([
		["a continuation line", "- a\n  more|", "- a\n  more\n- [ ] 09:45 |"],
		["another state in a child", "- a\n  - [-] b|", "- a\n  - [-] b\n- [ ] 09:45 |"],
		[
			"a loose range in a child",
			"- a\n  - 08:00-09:00 b|",
			"- a\n  - 08:00-09:00 b\n- [ ] 09:45 |",
		],
		[
			"a bare session under another state",
			"- [-] a\n  - [x] 08:00–09:00|",
			"- [-] a\n  - [x] 08:00–09:00\n- [ ] 09:45 |",
		],
	])("writes below the tree from %s", async (_name, before, after) => {
		const e = editor(before);
		await step(e, () => start(e), after);
		expect(running(e, t(9, 45))).toEqual(t(9, 45));
	});
});

describe("sessions: finishing and midnight", () => {
	it("changes only the running line of a nested session", async () => {
		const e = editor("- [ ] T|\n    - [ ] 09:00 a ^a\n        - why\n    - [ ] 15:00 p");
		await step(
			e,
			() => finish(e),
			"- [ ] T|\n    - [x] 09:00–09:45 a ^a\n        - why\n    - [ ] 15:00 p",
			false,
		);
	});

	it("refuses to log while a nested session runs", async () => {
		const e = editor("- [ ] T\n  - [ ] 09:00 a|");
		await expectRefusal(e, () => log(e), /[Ff]inish/);
	});

	it("starts a child under yesterday's open time", async () => {
		const e = editor("- [ ] 23:50 late\n  - a|");
		await step(e, () => start(e, at(0, 10)), "- [ ] 23:50 late\n  - [ ] 00:10 a|");
	});
});

describe("sessions: random trees", () => {
	/** Deterministic, so a failure can be replayed from its seed */
	function random(seed: number) {
		let state = seed;
		return (limit: number) => {
			state = (state * 48_271) % 2_147_483_647;
			return state % limit;
		};
	}

	function generate(next: (limit: number) => number) {
		const unit = ["  ", "    ", "\t"][next(3)] as string;
		const rows: string[] = [];
		let depth = 0;
		let open = false;
		for (let i = 0; i < 2 + next(7); i++) {
			depth = i === 0 ? 0 : next(Math.min(depth + 2, 4));
			const hour = `0${next(8)}`;
			const time = [
				"",
				"",
				`[x] ${hour}:00–${hour}:30 `,
				`[ ] `,
				`[x] `,
				`${hour}:10–${hour}:20 `,
				`${hour}:40 `,
			][next(7)] as string;
			const begins: boolean = !open && next(6) === 0;
			open ||= begins;
			const box = begins ? `[ ] ${hour}:50 ` : time;
			const words = next(6) === 0 && box.includes("–") ? "" : `w${i}w ^id${i}`;
			// Siblings do not always line up.
			const uneven = depth > 0 && unit !== "\t" && next(5) === 0 ? " " : "";
			rows.push(`${unit.repeat(depth)}${uneven}- ${box}${words}`);
			const extra = next(8);
			if (extra === 0) {
				rows.push(`${unit.repeat(depth)}  more${i}`);
			} else if (extra === 1) {
				rows.push("", `text${i}`);
			}
		}
		return { source: rows.join("\n"), unit };
	}

	const words = (source: string): string[] => source.match(/w\d+w|\^id\d+|more\d+|text\d+/g) ?? [];
	const ranges = (source: string): string[] => source.match(/\d\d:\d\d–\d\d:\d\d/g) ?? [];

	/** Which named item each named item sits under */
	function tree(source: string, tabSize: number): string[] {
		const rows = source.split("\n");
		const { lines } = scanJournalLines(Text.of(rows), tabSize);
		const name = (number: number) => /w\d+w/.exec(rows[number - 1] ?? "")?.[0];
		return rows.flatMap((_row, index) => {
			let item = lines[index + 1]?.item;
			const own = item?.first === index + 1 ? name(index + 1) : undefined;
			if (!own) {
				return [];
			}
			for (item = item?.parent ?? null; item && !name(item.first); item = item.parent) {}
			return [`${own} under ${item ? name(item.first) : "the note"}`];
		});
	}

	it("keeps all text, runs the right session and undoes in one step", () => {
		const done = { start: 0, switch: 0, finish: 0 };
		for (let seed = 1; seed <= 600; seed++) {
			const next = random(seed);
			const { source, unit } = generate(next);
			const e = editor("|", indentUnit.of(unit));
			e.cm.dispatch({ changes: { from: 0, insert: source } });
			const line = e.cm.state.doc.line(1 + next(e.cm.state.doc.lines));
			e.cm.dispatch({ selection: { anchor: line.from + next(line.length + 1) } });
			const read = readJournalDay(e.cm.state.doc, t(9, 45), e.cm.state.tabSize);
			const before = read.ok ? read.day.running : null;
			const finishing = next(4) === 0;
			const depth = undoDepth(e.cm.state);
			const dispatch = vi.spyOn(e.cm, "dispatch");
			notices.length = 0;
			if (finishing) {
				finish(e);
			} else {
				start(e);
			}
			const context = `seed ${seed} line ${line.number}\n${source}\n---\n${e.text()}`;
			const calls = dispatch.mock.calls.length;
			dispatch.mockRestore();
			if (notices.length) {
				expect(e.text(), context).toBe(source);
				expect(calls, context).toBe(0);
				continue;
			}
			expect(calls, context).toBe(1);
			expect(undoDepth(e.cm.state), context).toBe(depth + 1);
			const after = e.text();
			expect(words(after), context).toEqual(words(source));
			const { tabSize } = e.cm.state;
			expect(tree(after, tabSize), context).toEqual(tree(source, tabSize));
			const kept = ranges(after);
			for (const range of ranges(source)) {
				expect(kept, context).toContain(range);
				kept.splice(kept.indexOf(range), 1);
			}
			const now = day(e, t(9, 45));
			const ended = ranges(after).filter((range) => range.endsWith("–09:45"));
			expect(ended.length, context).toBe(before ? 1 : 0);
			if (finishing) {
				done.finish++;
				expect(now.running?.time.start, context).not.toEqual(t(9, 45));
			} else {
				done[before ? "switch" : "start"]++;
				expect(now.running?.time.start, context).toEqual(t(9, 45));
				expect(after.match(/\[ \] 09:45/g), context).toHaveLength(1);
			}
			undo(e.cm);
			expect(e.text(), context).toBe(source);
		}
		expect(Math.min(done.start, done.switch, done.finish)).toBeGreaterThan(10);
		notices.length = 0;
	});
});
