// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { redo, undo } from "@codemirror/commands";
import { EditorSelection, Transaction, type TransactionSpec } from "@codemirror/state";
import { Platform } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startActivity } from "@/capabilities/features/journaling/flow";
import { journalAutoTimeAllowed } from "@/capabilities/features/journaling/tick";
import { createJournalAutoTimeExtension, JournalAutoTime } from "@/cm6/journal-auto-time";
import { scanJournalLines } from "@/cm6/journal-entry";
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
vi.mock("@/cm6/journal-entry", async (original) => {
	const actual = await original<typeof import("@/cm6/journal-entry")>();
	return { ...actual, scanJournalLines: vi.fn(actual.scanJournalLines) };
});

const unused = (id: "core" | "navigator") => ({
	id,
	unavailable: () => "off",
	match: () => null,
	pathFor: () => "",
});

let clock = new Date(2026, 11, 31, 8, 15);
beforeEach(() => {
	vi.useFakeTimers();
	clock = new Date(2026, 11, 31, 8, 15);
	Object.assign(Platform, { isMobile: false, isDesktop: true });
	vi.mocked(scanJournalLines).mockClear();
});
afterEach(() => vi.useRealTimers());

/** `|` marks the caret; the fixture's note is today's for the default clock */
function editor(marked: string) {
	let e!: ReturnType<typeof journalEditor>;
	const allowed = (state: Parameters<ReturnType<typeof journalAutoTimeAllowed>>[0], date: Date) =>
		journalAutoTimeAllowed(e.tm)(state, date);
	e = journalEditor(
		marked,
		createJournalAutoTimeExtension(allowed, () => clock),
	);
	const tm = e.tm as {
		writingModeContext: { capture: () => { file: { path: string } } };
	};
	const context = tm.writingModeContext;
	const mode = { current: "journaling" };
	Object.assign(context, { captureActive: () => (e.flags.active ? context.capture() : null) });
	Object.assign(e.tm as object, {
		dailySources: { core: unused("core"), navigator: unused("navigator") },
		writingModes: { current: () => mode.current },
	});
	const events = new EventTarget();
	Object.assign(e.cm, {
		dom: { isConnected: true, ownerDocument: { defaultView: globalThis } },
		contentDOM: { editContext: events },
	});
	const plugin = new JournalAutoTime(e.view, allowed, () => clock);
	const log: Transaction[] = [];
	e.cm.dispatch = (spec: TransactionSpec) => {
		const tr = spec instanceof Transaction ? spec : e.cm.state.update(spec);
		e.cm.state = tr.state;
		log.push(tr);
		plugin.update({ transactions: [tr] });
	};
	const settle = () => vi.advanceTimersByTimeAsync(200);
	/** Replaces the selection as one keystroke, without letting the time be added yet */
	const press = (text: string, userEvent = "input.type", caret = text.length) => {
		const { from, to } = e.cm.state.selection.main;
		e.cm.dispatch({
			changes: { from, to, insert: text },
			selection: { anchor: from + caret },
			userEvent,
		});
	};
	const type = async (text: string) => {
		for (const char of text) {
			press(char);
			await settle();
		}
	};
	/** An IME session: each step is the whole composed text so far */
	const compose = async (...steps: string[]) => {
		e.cm.composing = true;
		e.cm.compositionStarted = true;
		const start = e.cm.state.selection.main.head;
		let length = 0;
		for (const [index, text] of steps.entries()) {
			e.cm.dispatch({
				changes: { from: start, to: start + length, insert: text },
				selection: { anchor: start + text.length },
				userEvent: index ? "input.type.compose" : "input.type.compose.start",
			});
			length = text.length;
			await settle();
		}
	};
	const end = async () => {
		e.cm.composing = false;
		e.cm.compositionStarted = false;
		plugin.compositionEnded();
		await settle();
	};
	return { ...e, plugin, mode, events, log, settle, press, type, compose, end };
}
type Editor = ReturnType<typeof editor>;
const autoTime = (e: Editor) => e.settings.journaling as unknown as { autoTime: string };
const file = (e: Editor) =>
	(
		e.tm as { writingModeContext: { capture: () => { file: { path: string } } } }
	).writingModeContext.capture().file;
const undoIt = async (e: Editor) => {
	undo(e.cm);
	await e.settle();
};
const redoIt = async (e: Editor) => {
	redo(e.cm);
	await e.settle();
};

/** Positive control: the same setup does add the time */
async function control() {
	clock = new Date(2026, 11, 31, 8, 15);
	Object.assign(Platform, { isMobile: false, isDesktop: true });
	const e = editor("- |");
	await e.type("R");
	expect(e.text()).toBe("- 08:15 R");
}

describe("the first character of an empty bullet", () => {
	it.each([
		["- |", "- 08:15 R|"],
		["* |", "* 08:15 R|"],
		["+ |", "+ 08:15 R|"],
		["1. |", "1. 08:15 R|"],
		["1) |", "1) 08:15 R|"],
		["-\t|", "-\t08:15 R|"],
		["  - |", "  - 08:15 R|"],
		["text\n\n- |\n- next", "text\n\n- 08:15 R|\n- next"],
		["---\na: 1\n---\n- |", "---\na: 1\n---\n- 08:15 R|"],
	])("in %j gives %j", async (before, after) => {
		const e = editor(before);
		await e.type("R");
		expect(e.marked()).toBe(after);
	});

	it("dispatches the time as its own input.journal step, never inside the keystroke", async () => {
		const e = editor("- |");
		e.press("R");
		expect(e.text()).toBe("- R");
		await e.settle();
		expect(e.log).toHaveLength(2);
		expect(e.log[1].isUserEvent("input.journal")).toBe(true);
	});

	it.each(["é", "語", "(", '"', "'", "“", "‘", "«", "🎉", "👨‍👩‍👧", "🇮🇩", "é"])(
		"triggers on %j",
		async (char) => {
			const e = editor("- |");
			e.press(char);
			await e.settle();
			expect(e.text()).toBe(`- 08:15 ${char}`);
		},
	);

	it.each([..." \t0987[/#>`$|<!%^-+*=).,"])("does not trigger on %j", async (char) => {
		const e = editor("- |");
		e.press(char);
		await e.settle();
		expect(e.text()).toBe(`- ${char}`);
		await control();
	});

	it.each(["()", '""', "“”"])("treats the auto-paired %j as its opener", async (pair) => {
		const e = editor("- |");
		e.press(pair, "input.type", 1);
		await e.settle();
		expect(e.marked()).toBe(`- 08:15 ${pair[0]}|${pair[1]}`);
	});

	it.each([
		["a sub-bullet", "- a\n  - |"],
		["an ambiguous indent", "- a\n - |"],
		["a code block", "```\n- |\n```"],
		["an unclosed code block", "```\n- |"],
		["frontmatter", "---\n- |\n---"],
		["unclosed frontmatter", "---\n- |"],
		["a comment", "%%\n- |\n%%"],
		["a quote", "> - |"],
		["a paragraph", "word |"],
		["a ticked box", "- [x] |"],
		["another box state", "- [-] |"],
		["an empty checkbox", "- [ ] |"],
		["a bullet with text", "- a |"],
		["a bullet that already has a time", "- [ ] 09:55 |"],
		["text after the caret", "- |a"],
		["no space after the marker", "-|"],
	])("leaves %s alone", async (_name, text) => {
		const e = editor(text);
		await e.type("R");
		expect(e.text()).toBe(text.replace("|", "R"));
		await control();
	});

	it("leaves an empty checkbox untimed, while a plain bullet gets one", async () => {
		const checkbox = editor("- [ ] |");
		await checkbox.type("R");
		expect(checkbox.text()).toBe("- [ ] R");

		const bullet = editor("- |");
		await bullet.type("R");
		expect(bullet.text()).toBe("- 08:15 R");
	});

	it("does nothing after startActivity wrote its own time", async () => {
		const e = editor("|");
		startActivity(e.tm, e.view, () => clock);
		await e.type("Draft");
		expect(e.text()).toBe("- [ ] 08:15 Draft");
		await control();
	});
});

describe("only real typing", () => {
	it.each([
		"input.paste",
		"input.drop",
		"move.drop",
		"input.complete",
		"input.journal",
		"input",
		"set",
		"undo",
		"redo",
	])("ignores %s", async (userEvent) => {
		const e = editor("- |");
		e.press("R", userEvent);
		await e.settle();
		expect(e.text()).toBe("- R");
		await control();
	});

	it.each<[string, TransactionSpec]>([
		["no user event", {}],
		["a remote edit", { userEvent: "input.type", annotations: Transaction.remote.of(true) }],
	])("ignores %s", async (_name, extra) => {
		const e = editor("- |");
		e.cm.dispatch({ changes: { from: 2, insert: "R" }, selection: { anchor: 3 }, ...extra });
		await e.settle();
		expect(e.text()).toBe("- R");
		await control();
	});

	it("ignores more than one character, and typing over selected spaces", async () => {
		const e = editor("- |");
		e.press("Re");
		await e.settle();
		expect(e.text()).toBe("- Re");
		const over = editor("- | |");
		await over.type("R");
		expect(over.text()).toBe("- R");
		await control();
	});

	it("ignores several cursors", async () => {
		const e = editor("- |\n- ");
		e.cm.dispatch({
			selection: EditorSelection.create([EditorSelection.cursor(2), EditorSelection.cursor(5)]),
		});
		e.cm.dispatch({ changes: { from: 2, insert: "R" }, userEvent: "input.type" });
		await e.settle();
		expect(e.text()).toBe("- R\n- ");
		await control();
	});
});

describe("guards", () => {
	it.each<[string, (e: Editor) => void]>([
		["another mode", (e) => (e.mode.current = "writing")],
		["yesterday's note", (e) => (file(e).path = "Daily/2026-12-30.md")],
		["the plugin disabled", (e) => (e.settings.general.isPluginActivated = false)],
		["a disabled platform", (e) => (e.settings.general.enabledPlatforms = "mobile")],
		["an opted-out note", (e) => (e.frontmatter.unisastra = false)],
		["Hemingway", (e) => (e.settings.hemingwayMode.isHemingwayModeEnabled = true)],
		["an inactive pane", (e) => (e.flags.active = false)],
		["Reading Mode", (e) => (e.flags.source = false)],
		["the setting off", (e) => (autoTime(e).autoTime = "off")],
		["desktop only, on mobile", () => Object.assign(Platform, { isMobile: true })],
		["a predicate that throws", (e) => Object.assign(e.tm as object, { dailySources: null })],
	])("with %s", async (_name, change) => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const e = editor("- |");
		change(e);
		await e.type("R");
		expect(e.text()).toBe("- R");
		await control();
	});

	it("adds the time on mobile when set to all, and applies a change at once", async () => {
		Object.assign(Platform, { isMobile: true, isDesktop: false });
		const e = editor("- |");
		autoTime(e).autoTime = "all";
		await e.type("R");
		expect(e.text()).toBe("- 08:15 R");
	});

	it.each<[string, (e: Editor) => void]>([
		["midnight passes", () => (clock = new Date(2027, 0, 1, 0, 0))],
		["the note changes", (e) => (file(e).path = "Daily/2026-12-30.md")],
		["the pane loses focus", (e) => (e.flags.active = false)],
		["the editor closes", (e) => e.plugin.destroy()],
		[
			"an outside edit arrives",
			(e) => e.cm.dispatch({ changes: { from: 0, insert: "x\n" }, userEvent: "set" }),
		],
		[
			"the letter is deleted",
			(e) => e.cm.dispatch({ changes: { from: 2, to: 3 }, userEvent: "delete.backward" }),
		],
	])("skips when %s between the letter and the time", async (_name, change) => {
		const e = editor("- |");
		e.press("R");
		change(e);
		await e.settle();
		expect(e.text()).not.toContain(":");
		await control();
	});

	it("adds the time once, in the writing pane only", async () => {
		const [a, b] = [editor("- |"), editor("- |")];
		b.flags.active = false;
		const mirror = () => {
			for (const tr of a.log.splice(0)) b.cm.dispatch({ changes: tr.changes });
		};
		a.press("R");
		mirror();
		await a.settle();
		mirror();
		await b.settle();
		expect([a.text(), b.text()]).toEqual(["- 08:15 R", "- 08:15 R"]);
		// Mirrored as typing into an inactive pane, it still must not be stamped there.
		const c = editor("- |");
		c.flags.active = false;
		await c.type("R");
		expect(c.text()).toBe("- R");
	});
});

describe("fast typing", () => {
	it("keeps every character typed before the time is added", async () => {
		const e = editor("- |");
		e.press("R");
		e.press("a");
		e.press(" ");
		e.press("b");
		await e.settle();
		expect(e.marked()).toBe("- 08:15 Ra b|");
		await undoIt(e);
		expect(e.text()).toBe("- Ra b");
	});

	it("survives a selection move in between", async () => {
		const e = editor("- |\n");
		e.press("R");
		e.cm.dispatch({ selection: { anchor: 4 }, userEvent: "select.pointer" });
		await e.settle();
		expect(e.marked()).toBe("- 08:15 R\n|");
	});
});

describe("undo", () => {
	it("removes the time first, then the letter, then redoes both without a second time", async () => {
		const e = editor("|");
		// Space and letter arrive quickly enough for history to group them by default.
		await e.type("- R");
		expect(e.text()).toBe("- 08:15 R");
		await undoIt(e);
		expect(e.text()).toBe("- R");
		await undoIt(e);
		expect(e.text()).toBe("- ");
		await redoIt(e);
		expect(e.text()).toBe("- R");
		await redoIt(e);
		expect(e.text()).toBe("- 08:15 R");
	});

	it("does not merge later typing into the time", async () => {
		const e = editor("- |");
		await e.type("Ra");
		await undoIt(e);
		expect(e.text()).toBe("- 08:15 R");
		await undoIt(e);
		expect(e.text()).toBe("- R");
		await undoIt(e);
		expect(e.text()).toBe("- ");
	});

	it("keeps the time away while typing continues on that line", async () => {
		const e = editor("- |");
		await e.type("R");
		await undoIt(e);
		await e.type("a");
		expect(e.text()).toBe("- Ra");
		e.cm.dispatch({ changes: { from: 2, to: 4 }, userEvent: "delete.backward" });
		await e.type("S");
		expect(e.text()).toBe("- S");
	});

	it("adds it again on the next bullet, and on that line after leaving it", async () => {
		const e = editor("- |");
		await e.type("R");
		await undoIt(e);
		e.cm.dispatch({ changes: { from: 3, insert: "\n- " }, selection: { anchor: 6 } });
		await e.type("S");
		expect(e.text()).toBe("- R\n- 08:15 S");
		e.cm.dispatch({ changes: { from: 2, to: 3 }, selection: { anchor: 2 } });
		await e.type("T");
		expect(e.text()).toBe("- 08:15 T\n- 08:15 S");
	});
});

describe("composition", () => {
	it("adds the time once, after it ends", async () => {
		const e = editor("- |");
		await e.compose("T", "Te", "Teh");
		expect(e.text()).toBe("- Teh");
		await e.end();
		expect(e.marked()).toBe("- 08:15 Teh|");
		await e.end();
		expect(e.text()).toBe("- 08:15 Teh");
		await undoIt(e);
		expect(e.text()).toBe("- Teh");
		await undoIt(e);
		expect(e.text()).toBe("- ");
	});

	it("does not add a second time when autocorrect replaces the word", async () => {
		const e = editor("- |");
		await e.compose("T", "Teh");
		await e.end();
		e.cm.dispatch({
			changes: { from: 8, to: 11, insert: "The " },
			selection: { anchor: 12 },
			userEvent: "input.type",
		});
		await e.settle();
		await e.compose("c", "cat");
		await e.end();
		expect(e.marked()).toBe("- 08:15 The cat|");
	});

	it("uses the text autocorrect leaves when it replaces the word as composition ends", async () => {
		const e = editor("- |");
		await e.compose("T", "Teh", "The");
		e.cm.composing = false;
		e.cm.compositionStarted = false;
		e.plugin.compositionEnded();
		e.press(" ");
		await e.settle();
		expect(e.marked()).toBe("- 08:15 The |");
	});

	it("waits out CodeMirror's late composition changes", async () => {
		const e = editor("- |");
		await e.compose("T");
		e.cm.composing = false;
		e.cm.compositionStarted = false;
		e.plugin.compositionEnded();
		await vi.advanceTimersByTimeAsync(49);
		e.cm.dispatch({
			changes: { from: 3, insert: "o" },
			selection: { anchor: 4 },
			userEvent: "input.type.compose",
		});
		await e.settle();
		expect(e.text()).toBe("- 08:15 To");
		await undoIt(e);
		expect(e.text()).toBe("- To");
	});

	it("hears the end from an EditContext, as on Android", async () => {
		const e = editor("- |");
		await e.compose("Hi");
		e.cm.composing = false;
		e.cm.compositionStarted = false;
		e.events.dispatchEvent(new Event("compositionend"));
		await e.settle();
		expect(e.text()).toBe("- 08:15 Hi");
	});

	it("catches up on the next keystroke if no end event arrives", async () => {
		const e = editor("- |");
		await e.compose("Hi");
		e.cm.composing = false;
		e.cm.compositionStarted = false;
		await e.type(" ");
		expect(e.text()).toBe("- 08:15 Hi ");
	});

	it.each([
		["began in a bullet with text", "- a|", ["b"], "- ab"],
		["starts with a digit", "- |", ["1", "12"], "- 12"],
		["was emptied again", "- |", ["a", ""], "- "],
	])("does nothing when the composition %s", async (_name, text, steps, after) => {
		const e = editor(text);
		await e.compose(...steps);
		await e.end();
		expect(e.text()).toBe(after);
		await control();
	});
});

describe("cost", () => {
	const long = `${"- 09:00 line\n".repeat(5000)}- `;

	it("reads the document only for the first character of an empty bullet", async () => {
		const e = editor(`${long}|`);
		await e.type("R");
		expect(scanJournalLines).toHaveBeenCalledTimes(1);
		await e.type("est of the line");
		expect(scanJournalLines).toHaveBeenCalledTimes(1);
		expect(e.text().endsWith("- 08:15 Rest of the line")).toBe(true);
	});
});
