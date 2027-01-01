// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { indentUnit } from "@codemirror/language";
import { ChangeSet, type EditorState, type Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import { type JournalDay, readJournalDay } from "@/cm6/journal-day";
import { type JournalEntry, type JournalTime, scanJournalLines } from "@/cm6/journal-entry";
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
import { type StartStep, startOnLine } from "./start-edit";
import { openStartTimeModal, type StartPrompt } from "./start-time-modal";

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

/** Refuses changes the focused outline hides */
function hiddenIssue(target: ToolbarTarget, changes: ChangeSet): string | null {
	let issue: string | null = null;
	changes.iterChangedRanges((from, to) => {
		issue ??= focusIssue(target, from, to);
	});
	return issue;
}

/** The empty reflection to take along, unless the writer is on it */
function unusedReflection(
	doc: Text,
	{ emptyReflection }: JournalDay,
	caretLine: number | null,
): JournalDay["emptyReflection"] {
	return emptyReflection && doc.lineAt(emptyReflection.to).number !== caretLine
		? emptyReflection
		: null;
}

/** Adds `line` where the next entry goes; `start` is where it begins in the new document */
function addLine(
	doc: Text,
	{ insertion }: JournalDay,
	unused: JournalDay["emptyReflection"],
	line: string,
): { changes: ChangeSet; start: number } {
	const after = insertion.kind === "after";
	const to = after ? insertion.pos : insertion.to;
	// The reflection ends where the insertion starts, so one replacement covers both.
	const from = after ? (unused?.from ?? to) : insertion.from;
	const lead = after ? "\n" : "";
	const tail = needsBreak(doc, to) ? "\n" : "";
	return {
		changes: ChangeSet.of({ from, to, insert: `${lead}${line}${tail}` }, doc.length),
		start: from + lead.length,
	};
}

function finishChanges(state: EditorState, entry: JournalEntry, end: JournalTime): ChangeSet {
	const box = entry.checkbox?.from ?? entry.from;
	return state.changes([
		{ from: box + 1, to: box + 2, insert: "x" },
		{ from: entry.time.to, insert: `–${formatTime(end)}` },
	]);
}

/** Whether the result reads back with exactly the intended activity running */
function startsAsPlanned(doc: Text, step: StartStep, now: JournalTime, tabSize: number): boolean {
	const result = readJournalDay(doc, now, tabSize);
	const running = result.ok ? result.day.running : null;
	const line = doc.lineAt(step.running);
	if (running?.from !== line.from || minutes(running.time.start) !== minutes(now)) {
		return false;
	}
	const parent = scanJournalLines(doc, tabSize).lines[line.number].item?.parent;
	return step.parent === null ? !parent : parent?.first === doc.lineAt(step.parent).number;
}

/**
 * Finishes the running activity, if any, then starts one on the text that leaves. Both are
 * one change. A string says why nothing may be written.
 */
function planStart(
	target: ToolbarTarget,
	day: JournalDay,
	now: JournalTime,
	inPlace: boolean,
): { changes: ChangeSet; caret: number | null } | string {
	const { doc, selection, tabSize } = target.state;
	// A note opened by this action has its caret wherever it was left.
	const caretLine = inPlace ? doc.lineAt(selection.main.head).number : null;
	const { running } = day;
	let finished = ChangeSet.empty(doc.length);
	let next = { doc, day };
	if (running) {
		if (doc.lineAt(running.from).number === caretLine) {
			return `This activity is already running since ${formatTime(running.time.start)}.`;
		}
		// The parser reads an equal range as ambiguous.
		if (minutes(running.time.start) === minutes(now)) {
			return "The running activity started less than a minute ago. Switch later.";
		}
		finished = finishChanges(target.state, running, now);
		const text = finished.apply(doc);
		const result = readJournalDay(text, now, tabSize);
		if (!result.ok) {
			return REFUSALS[result.reason];
		}
		next = { doc: text, day: result.day };
	}

	// Finishing adds no lines, so the caret's line number still holds.
	const unused = unusedReflection(next.doc, next.day, caretLine);
	const time = formatTime(now);
	let step =
		caretLine === null
			? null
			: startOnLine(
					{ doc: next.doc, tabSize, indentUnit: target.state.facet(indentUnit) },
					caretLine,
					time,
					unused,
				);
	if (!step) {
		const line = `- [ ] ${time} `;
		const { changes, start } = addLine(next.doc, next.day, unused, line);
		const caret = start + line.length;
		step = { changes, caret, running: caret, parent: null };
	}
	return startsAsPlanned(step.changes.apply(next.doc), step, now, tabSize)
		? { changes: finished.compose(step.changes), caret: step.caret }
		: REFUSALS.ambiguous;
}

/**
 * Starts the activity on the caret's line, resumes its task, or adds a new line, finishing
 * whatever was running.
 */
export function startActivity(
	tm: UnisastraCore,
	view: EditorView,
	now: () => Date = () => new Date(),
	inPlace = true,
): void {
	const date = now();
	const target = journalTarget(tm, view);
	const day = readToday(tm, view, target, date);
	const plan = typeof day === "string" ? day : planStart(target, day, clockTime(date), inPlace);
	if (typeof plan === "string") {
		report(view, plan);
		return;
	}
	const { changes, caret } = plan;
	const issue = hiddenIssue(target, changes);
	if (!issue) {
		dispatchJournalEdit(target, {
			changes,
			selection: caret === null ? target.state.selection.map(changes, 1) : { anchor: caret },
			scrollIntoView: true,
		});
	}
	report(view, issue);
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
	const changes = finishChanges(target.state, entry, end);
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
	const { doc, selection } = target.state;
	const unused = unusedReflection(doc, current, doc.lineAt(selection.main.head).number);
	const box = "- [x] ";
	const line = `${box}${formatTime(start)}–${formatTime(end)} `;
	const added = addLine(doc, current, unused, line);
	const issue = hiddenIssue(target, added.changes);
	if (!issue) {
		// The start time is selected, so a wrong guess is fixed by typing over it.
		const anchor = added.start + box.length;
		dispatchJournalEdit(target, {
			changes: added.changes,
			selection: { anchor, head: anchor + formatTime(start).length },
			scrollIntoView: true,
		});
	}
	report(view, issue);
}
