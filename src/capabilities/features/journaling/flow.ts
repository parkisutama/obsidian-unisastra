// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorState, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import { isTopLevelItem, type JournalDay, readJournalDay } from "@/cm6/journal-day";
import type { JournalEntry, JournalTime } from "@/cm6/journal-entry";
import type UnisastraCore from "@/lib";
import {
	dispatchJournalEdit,
	focusIssue,
	formatTime,
	journalIssue,
	journalTarget,
	REFUSALS,
} from "./action";
import { localDateOf, previewDailyPath } from "./activation";
import { needsBreak } from "./new-entry";
import { openStartTimeModal, type StartPrompt } from "./start-time-modal";

const SNIPPET_LENGTH = 30;
/** A bullet or open task that may have a single time; the rest must not be a time the parser rejects */
const STARTABLE_RE =
	/^([ \t]*(?:[-+*]|\d{1,9}[.)]))(?:([ \t]+)(?:\[ \](?:[ \t]+|$))?(?:(?:[01]\d|2[0-3]):[0-5]\d(?: |$))?(?![ \t]*(?:\d{1,2}:\d{2}|\[[^\]]\][ \t]))|$)/u;

const clockTime = (date: Date): JournalTime => ({
	hour: date.getHours(),
	minute: date.getMinutes(),
});
const minutes = ({ hour, minute }: JournalTime) => hour * 60 + minute;

/** Runs the guards, then reads the day. A string says why nothing may be written. */
function readToday(
	tm: UnisastraCore,
	view: EditorView,
	target: ToolbarTarget,
	date: Date,
): JournalDay | string {
	const issue = journalIssue(target, view);
	if (issue) {
		return issue;
	}
	const today = previewDailyPath(tm.settings.journaling, localDateOf(date), tm.dailySources);
	if (!today.ok) {
		return `Cannot find today's journal note. ${today.reason}.`;
	}
	if (tm.writingModeContext.capture(view)?.file.path !== today.path) {
		return `This action works only in today's journal note: ${today.path}.`;
	}
	const { doc, tabSize } = target.state;
	const result = readJournalDay(doc, clockTime(date), tabSize);
	return result.ok ? result.day : REFUSALS[result.reason];
}

function report(view: EditorView, issue: string | null): void {
	if (issue) {
		new Notice(issue);
	} else {
		view.focus();
	}
}

/** Adds `line` where the next entry goes, taking an unused reflection bullet with it */
function addEntry(
	target: ToolbarTarget,
	{ insertion, emptyReflection }: JournalDay,
	line: string,
	anchor: number,
	head = anchor,
): string | null {
	const after = insertion.kind === "after";
	const to = after ? insertion.pos : insertion.to;
	// The reflection ends where the insertion starts, so one replacement covers both.
	const from = after ? (emptyReflection?.from ?? to) : insertion.from;
	const lead = after ? "\n" : "";
	const tail = needsBreak(target.state.doc, to) ? "\n" : "";

	const issue = focusIssue(target, from, to);
	if (issue) {
		return issue;
	}
	const start = from + lead.length;
	dispatchJournalEdit(target, {
		changes: { from, to, insert: `${lead}${line}${tail}` },
		selection: { anchor: start + anchor, head: start + head },
		scrollIntoView: true,
	});
	return null;
}

function runningMessage(state: EditorState, { time, contentFrom, lineTo }: JournalEntry): string {
	const text = Array.from(state.sliceDoc(contentFrom, lineTo).trim());
	const snippet =
		text.length > SNIPPET_LENGTH
			? `${text.slice(0, SNIPPET_LENGTH).join("").trimEnd()}…`
			: text.join("");
	const since = `An activity is already running since ${formatTime(time.start)}`;
	return `${since}${snippet ? `: ${snippet}` : ""}. Finish it first.`;
}

/** Turns the task on the caret's line into the running one. Null when that line is not one. */
function startLine(target: ToolbarTarget, day: JournalDay, time: string): TransactionSpec | null {
	const { doc, selection, tabSize } = target.state;
	const line = doc.lineAt(selection.main.head);
	const match = STARTABLE_RE.exec(line.text);
	if (!(match && isTopLevelItem(doc, line.number, tabSize))) {
		return null;
	}
	const [prefix, marker, space = " "] = match;
	const unused = day.emptyReflection;
	const changes = target.state.changes([
		{
			from: line.from + marker.length,
			to: line.from + prefix.length,
			insert: `${space}[ ] ${time} `,
		},
		...(unused && !focusIssue(target, unused.from, unused.to) ? [unused] : []),
	]);
	return { changes, selection: selection.map(changes, 1), scrollIntoView: true };
}

/** Starts the task on the caret's line, or a new one below the last entry */
export function startActivity(
	tm: UnisastraCore,
	view: EditorView,
	now: () => Date = () => new Date(),
	inPlace = true,
): void {
	const date = now();
	const target = journalTarget(tm, view);
	const day = readToday(tm, view, target, date);
	if (typeof day === "string") {
		report(view, day);
		return;
	}
	if (day.running) {
		report(view, runningMessage(target.state, day.running));
		return;
	}
	const time = formatTime(clockTime(date));
	const spec = inPlace ? startLine(target, day, time) : null;
	if (spec) {
		dispatchJournalEdit(target, spec);
		report(view, null);
		return;
	}
	const line = `- [ ] ${time} `;
	report(view, addEntry(target, day, line, line.length));
}

function finishEntry(target: ToolbarTarget, day: JournalDay, end: JournalTime): string | null {
	const entry = day.running;
	if (!entry?.checkbox) {
		return "No activity is running.";
	}
	// The parser reads an equal range as ambiguous.
	if (minutes(entry.time.start) === minutes(end)) {
		return "The activity started less than a minute ago. Finish it later.";
	}
	const issue = focusIssue(target, entry.checkbox.from, entry.to);
	if (issue) {
		return issue;
	}
	const changes = target.state.changes([
		{ from: entry.checkbox.from + 1, to: entry.checkbox.from + 2, insert: "x" },
		{ from: entry.time.to, insert: `–${formatTime(end)}` },
	]);
	dispatchJournalEdit(target, { changes, selection: target.state.selection.map(changes, 1) });
	return null;
}

export function finishActivity(
	tm: UnisastraCore,
	view: EditorView,
	now: () => Date = () => new Date(),
): void {
	const date = now();
	const target = journalTarget(tm, view);
	const day = readToday(tm, view, target, date);
	report(view, typeof day === "string" ? day : finishEntry(target, day, clockTime(date)));
}

export async function logFinished(
	tm: UnisastraCore,
	view: EditorView,
	prompt: StartPrompt = openStartTimeModal,
	now: () => Date = () => new Date(),
): Promise<void> {
	const date = now();
	const end = clockTime(date);
	// Pinned before the modal opens: whatever changes underneath it cancels the write.
	const target = journalTarget(tm, view);
	const day = readToday(tm, view, target, date);
	if (typeof day === "string") {
		report(view, day);
		return;
	}
	if (day.running) {
		report(view, "Finish the running activity first.");
		return;
	}
	let start = day.lastTime;
	if (start && minutes(start) === minutes(end)) {
		report(view, `No time has passed since ${formatTime(end)}, so there is nothing to log.`);
		return;
	}
	let current = day;
	if (!start || minutes(start) > minutes(end)) {
		start = await prompt(tm.plugin.app, { now: end });
		if (!start) {
			view.focus();
			return;
		}
		const again = readToday(tm, view, target, date);
		if (typeof again === "string") {
			new Notice(again);
			view.focus();
			return;
		}
		current = again;
	}
	const line = `- ${formatTime(start)}–${formatTime(end)} `;
	// The start time is selected, so a wrong guess is fixed by typing over it.
	const issue = addEntry(target, current, line, 2, 7);
	report(view, issue);
}
