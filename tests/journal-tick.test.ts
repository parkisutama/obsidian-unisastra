// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { redo, undo, undoDepth } from "@codemirror/commands";
import { EditorSelection, Transaction, type TransactionSpec } from "@codemirror/state";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { finishActivity } from "@/capabilities/features/journaling/flow";
import { journalTickAllowed } from "@/capabilities/features/journaling/tick";
import { readJournalDay } from "@/cm6/journal-day";
import { createJournalTickExtension } from "@/cm6/journal-tick";
import { journalEditor } from "./fixtures/journal-editor";

vi.mock("obsidian", () => ({
	editorInfoField: {},
	ItemView: class {},
	MarkdownView: class {},
	Modal: class {},
	Notice: class {},
	Platform: { isMobile: false, isDesktop: true },
	setIcon: () => {},
}));
vi.mock("@/cm6/journal-day", async (original) => {
	const actual = await original<typeof import("@/cm6/journal-day")>();
	return { ...actual, readJournalDay: vi.fn(actual.readJournalDay) };
});

const unused = (id: "core" | "navigator") => ({
	id,
	unavailable: () => "off",
	match: () => null,
	pathFor: () => "",
});

let clock = new Date(2026, 11, 31, 11, 10, 30);
beforeEach(() => {
	clock = new Date(2026, 11, 31, 11, 10, 30);
	vi.mocked(readJournalDay).mockClear();
});

/** The fixture's note is Daily/2026-12-31.md, today for the default clock */
function editor(marked: string) {
	const e: ReturnType<typeof journalEditor> = journalEditor(
		marked,
		createJournalTickExtension(
			(state, date) => journalTickAllowed(e.tm)(state, date),
			() => clock,
		),
	);
	const context = (e.tm as { writingModeContext: { capture: () => unknown } }).writingModeContext;
	Object.assign(context, { captureActive: () => (e.flags.active ? context.capture() : null) });
	Object.assign(e.tm as object, {
		dailySources: { core: unused("core"), navigator: unused("navigator") },
	});
	return e;
}
type Editor = ReturnType<typeof editor>;
const file = (e: Editor) =>
	(
		e.tm as { writingModeContext: { capture: () => { file: { path: string } } } }
	).writingModeContext.capture().file;

const DRAFT = "- [ ] 09:55 Draft";
const DONE = "- [x] 09:55–11:10 Draft";

/** The shapes a tick may arrive in: the state char, the brackets, or the whole line */
type Shape = (doc: string, box: number, state: string) => TransactionSpec;
const shapes: [string, Shape][] = [
	["one character", (_d, box, s) => ({ changes: { from: box + 1, to: box + 2, insert: s } })],
	["the brackets", (_d, box, s) => ({ changes: { from: box, to: box + 3, insert: `[${s}]` } })],
	[
		"the whole line",
		(doc, box, s) => {
			const from = doc.lastIndexOf("\n", box) + 1;
			const end = doc.indexOf("\n", box);
			const to = end < 0 ? doc.length : end;
			const line = `${doc.slice(from, box)}[${s}]${doc.slice(box + 3, to)}`;
			return { changes: { from, to, insert: line }, scrollIntoView: true };
		},
	],
];
const click = shapes[0][1];

/** Ticks the first empty box of the line that contains `match` */
function tick(e: Editor, match = "09:55", shape: Shape = click, state = "x", extra = {}) {
	const doc = e.text();
	const box = doc.lastIndexOf("[ ]", doc.indexOf(match));
	e.cm.dispatch({ ...shape(doc, box, state), ...extra });
}

/** Positive control: the same editor setup does fill in the time */
function control() {
	clock = new Date(2026, 11, 31, 11, 10);
	const e = editor(`${DRAFT}|`);
	tick(e);
	expect(e.text()).toBe(DONE);
}

describe("a direct tick of the running activity", () => {
	it.each(shapes)("fills the end time when %s is replaced, in one undo step", (_name, shape) => {
		const e = editor(`- 09:00 note\n${DRAFT}|\n- 09:58 later`);
		const before = e.text();
		const after = `- 09:00 note\n${DONE}\n- 09:58 later`;
		const dispatch = vi.spyOn(e.cm, "dispatch");
		tick(e, "09:55", shape);
		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(e.text()).toBe(after);
		expect(undoDepth(e.cm.state)).toBe(1);
		undo(e.cm);
		expect(e.text()).toBe(before);
		redo(e.cm);
		expect(e.text()).toBe(after);
	});

	it("accepts a capital X", () => {
		const e = editor(DRAFT);
		tick(e, "09:55", click, "X");
		expect(e.text()).toBe("- [X] 09:55–11:10 Draft");
	});

	it("does not merge with the typing just before it", () => {
		const e = editor("- [ ] 09:55|");
		// Right where the time goes, so history would otherwise join the two.
		e.cm.dispatch({ changes: { from: 11, insert: " Draft" }, userEvent: "input.type" });
		tick(e);
		undo(e.cm);
		expect(e.text()).toBe(DRAFT);
	});

	it.each([
		["a numbered list", "1. [ ] 09:55 Draft", "1. [x] 09:55–11:10 Draft"],
		["tabs", "-\t[ ]\t09:55 Draft\n\t- child", "-\t[x]\t09:55–11:10 Draft\n\t- child"],
		["a bare entry", "- [ ] 09:55", "- [x] 09:55–11:10"],
		["a block ID and children", "- [ ] 09:55 a ^id\n  - b ^c", "- [x] 09:55–11:10 a ^id\n  - b ^c"],
		["frontmatter", "---\na: 1\n---\n- [ ] 09:55 a", "---\na: 1\n---\n- [x] 09:55–11:10 a"],
		[
			"a later plan and an earlier open task",
			"- [ ] 08:00 old\n- [ ] 09:55 a\n- [ ] 15:00 plan",
			"- [ ] 08:00 old\n- [x] 09:55–11:10 a\n- [ ] 15:00 plan",
		],
	])("handles %s", (_name, before, after) => {
		const e = editor(before);
		tick(e);
		expect(e.text()).toBe(after);
	});

	it.each([
		["a child", "- [ ] Task\n    - [ ] 09:55 a", "- [ ] Task\n    - [x] 09:55–11:10 a"],
		[
			"a grandchild under a timed parent",
			"- [ ] 09:00 p\n\t- [ ] q\n\t\t- [ ] 09:55 a\n- 11:00 note",
			"- [ ] 09:00 p\n\t- [ ] q\n\t\t- [x] 09:55–11:10 a\n- 11:00 note",
		],
	])("fills a running session that is %s", (_name, before, after) => {
		const e = editor(before);
		tick(e);
		expect(e.text()).toBe(after);
		undo(e.cm);
		expect(e.text()).toBe(before);
	});

	it.each([
		["before the box", "|- [ ] 09:55 Draft", "|- [x] 09:55–11:10 Draft"],
		["right after the start time", "- [ ] 09:55| Draft", "- [x] 09:55|–11:10 Draft"],
		["at the start of the text", "- [ ] 09:55 |Draft", "- [x] 09:55–11:10 |Draft"],
		["inside the text", "- [ ] 09:55 Dr|aft", "- [x] 09:55–11:10 Dr|aft"],
		["on a later line", `${DRAFT}\nte|xt`, `${DONE}\nte|xt`],
		["over a selection", "- [ ] 09:55 |Draft|", "- [x] 09:55–11:10 |Draft|"],
	])("keeps a caret %s", (_name, before, after) => {
		const e = editor(before);
		tick(e);
		expect(e.marked()).toBe(after);
	});

	it("keeps the command's scrollIntoView and adds no userEvent", () => {
		const e = editor(DRAFT);
		const tr = e.cm.state.update({
			changes: { from: 3, to: 4, insert: "x" },
			scrollIntoView: true,
		});
		expect(tr.newDoc.toString()).toBe(DONE);
		expect(tr.scrollIntoView).toBe(true);
		expect(tr.annotation(Transaction.userEvent)).toBeUndefined();
		expect(tr.selection).toBeUndefined();
	});

	it("leaves the time when unticked, and does not add a second one when ticked again", () => {
		const e = editor(DRAFT);
		tick(e);
		e.cm.dispatch({ changes: { from: 3, to: 4, insert: " " } });
		expect(e.text()).toBe("- [ ] 09:55–11:10 Draft");
		clock = new Date(2026, 11, 31, 12, 0);
		tick(e);
		expect(e.text()).toBe(DONE);
	});

	it("acts when a two-line replacement changes only the running activity", () => {
		const e = editor(`${DRAFT}\ntext`);
		e.cm.dispatch({
			changes: { from: 0, to: e.text().length, insert: "- [x] 09:55 Draft\ntext" },
		});
		expect(e.text()).toBe(`${DONE}\ntext`);
	});
});

describe("passes through unchanged", () => {
	/** Ticks and expects nothing but the writer's own change */
	function expectBare(e: Editor, match = "09:55", extra = {}) {
		const before = e.text();
		const box = before.lastIndexOf("[ ]", before.indexOf(match));
		tick(e, match, click, "x", extra);
		expect(e.text()).toBe(`${before.slice(0, box)}[x]${before.slice(box + 3)}`);
		control();
	}

	it.each(["set", "undo", "redo", "input.paste", "input.drop", "move.drop", "input.journal"])(
		"a tick marked %s",
		(userEvent) => expectBare(editor(DRAFT), "09:55", { userEvent }),
	);

	it("a tick marked remote", () => {
		expectBare(editor(DRAFT), "09:55", { annotations: Transaction.remote.of(true) });
	});

	it("an IME composition", () => {
		expectBare(editor(DRAFT), "09:55", { userEvent: "input.type.compose" });
	});

	it.each<[string, (e: Editor) => void]>([
		["another note", (e) => (file(e).path = "Daily/2026-12-30.md")],
		["yesterday's note after midnight", () => (clock = new Date(2027, 0, 1, 11, 10))],
		["a disabled plugin", (e) => (e.settings.general.isPluginActivated = false)],
		["a disabled platform", (e) => (e.settings.general.enabledPlatforms = "mobile")],
		["an opted-out note", (e) => (e.frontmatter.unisastra = false)],
		["Hemingway", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true)],
		["an inactive pane", (e) => (e.flags.active = false)],
		[
			"another editor being the active one",
			(e) => {
				const context = (e.tm as { writingModeContext: { capture: () => object } })
					.writingModeContext;
				const other = { state: editor(DRAFT).cm.state };
				Object.assign(context, { captureActive: () => ({ ...context.capture(), cm: other }) });
			},
		],
		["Reading Mode", (e) => (e.flags.source = false)],
		["an unusable source", (e) => (e.settings.journaling.source = "core")],
		["a folder changed in settings", (e) => (e.settings.journaling.folder = "Journal")],
		[
			"a source conflict",
			(e) => {
				e.settings.journaling.source = "auto";
				const on = (id: "core" | "navigator") => ({
					id,
					unavailable: () => null,
					match: () => null,
					pathFor: () => `${id}/2026-12-31.md`,
				});
				Object.assign(e.tm as object, {
					dailySources: { core: on("core"), navigator: on("navigator") },
				});
			},
		],
		["a predicate that throws", (e) => Object.assign(e.tm as object, { dailySources: null })],
	])("with %s", (_name, change) => {
		const e = editor(DRAFT);
		change(e);
		expectBare(e);
	});

	it.each([
		["the same minute", "- [ ] 11:10 a", "11:10"],
		["a plan for later", "- [ ] 15:00 a", "15:00"],
		["an earlier open task", `- [ ] 08:00 old\n${DRAFT}`, "08:00"],
		["a range already present", "- [ ] 09:00–09:30 a", "09:00"],
		["a parent of the running sub-item", `${DRAFT}\n  - [ ] 10:00 sub`, "09:55"],
		["a timed thought below", `- [ ] 09:00 a\n  - 10:00 thought\n${DRAFT}`, "09:00"],
		["a code block", "```\n- [ ] 09:55 a\n```", "09:55"],
		["a note the reader rejects", "- [ ] 09:55 a\n- 09:00–09:00 b", "09:55"],
		["a checkbox without a time", `- [ ] todo\n${DRAFT}`, "todo"],
	])("with %s", (_name, text, match) => {
		expectBare(editor(text), match);
	});

	it.each<[string, TransactionSpec]>([
		["another state char", { changes: { from: 3, to: 4, insert: "-" } }],
		[
			"a tick with another edit on the line",
			{ changes: { from: 2, to: 17, insert: "[x] 09:55 Draf!" } },
		],
		[
			"a tick plus an edit elsewhere",
			{
				changes: [
					{ from: 3, to: 4, insert: "x" },
					{ from: 18, insert: "!" },
				],
			},
		],
		[
			"a tick plus a new line",
			{
				changes: [
					{ from: 3, to: 4, insert: "x" },
					{ from: 17, insert: "\n" },
				],
			},
		],
	])("%s", (_name, spec) => {
		const e = editor(`${DRAFT}\ntext`);
		const plain = e.cm.state.update({ ...spec, filter: false }).newDoc.toString();
		e.cm.dispatch(spec);
		expect(e.text()).toBe(plain);
		control();
	});

	it("when the command toggles two activities", () => {
		const e = editor("- [ ] 08:00 a\n- [ ] 09:55 b");
		e.cm.dispatch({
			changes: [
				{ from: 3, to: 4, insert: "x" },
				{ from: 17, to: 18, insert: "x" },
			],
		});
		expect(e.text()).toBe("- [x] 08:00 a\n- [x] 09:55 b");
		control();
	});

	it("when a multi-cursor toggle changes only the running activity, it is filled", () => {
		const e = editor(`${DRAFT}\ntext`);
		e.cm.dispatch({
			selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(20)]),
		});
		tick(e);
		expect(e.text()).toBe(`${DONE}\ntext`);
	});

	it("when finishActivity writes its own end time", () => {
		const e = editor(DRAFT);
		finishActivity(e.tm, e.view, () => clock);
		expect(e.text()).toBe(DONE);
	});
});

describe("two panes on one file", () => {
	/** Replays in `to` what `from` did, as Obsidian mirrors an edit */
	function mirror(from: Editor, to: Editor, spec: TransactionSpec, extra: TransactionSpec) {
		const tr = from.cm.state.update(spec);
		from.cm.dispatch(spec);
		to.cm.dispatch({ changes: tr.changes, ...extra });
	}

	it.each<[string, TransactionSpec]>([
		["without a userEvent", {}],
		["as set", { userEvent: "set" }],
	])("adds the time once when mirrored %s", (_name, extra) => {
		const [a, b] = [editor(DRAFT), editor(DRAFT)];
		b.flags.active = false;
		mirror(a, b, { changes: { from: 3, to: 4, insert: "x" } }, extra);
		expect(a.text()).toBe(DONE);
		expect(b.text()).toBe(DONE);
	});

	it("stays identical when the writing pane declines, as in Hemingway", () => {
		const [a, b] = [editor(DRAFT), editor(DRAFT)];
		a.settings.hemingwayMode.isHemingwayModeEnabled = true;
		b.flags.active = false;
		mirror(a, b, { changes: { from: 3, to: 4, insert: "x" } }, {});
		expect(b.text()).toBe(a.text());
		control();
	});
});

describe("cost", () => {
	const long = `${"- 09:00 line\n".repeat(5000)}${DRAFT}`;

	it("does not read the day for typing, even on the running line", () => {
		const e = editor(long);
		const end = e.text().length;
		e.cm.dispatch({ changes: { from: end, insert: "s" }, userEvent: "input.type" });
		e.cm.dispatch({ changes: { from: end - 1, to: end, insert: "T" }, userEvent: "input.type" });
		e.cm.dispatch({ changes: { from: end, insert: "\n" }, userEvent: "input.type" });
		expect(readJournalDay).not.toHaveBeenCalled();
		tick(e);
		expect(readJournalDay).toHaveBeenCalledTimes(1);
	});
});
