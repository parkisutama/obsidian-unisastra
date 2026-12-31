// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { indentUnit } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import { EMPTY_BULLET_RE, type JournalDay, readJournalDay } from "@/cm6/journal-day";
import {
	columnAfter,
	type Item,
	type JournalEntry,
	type JournalTime,
	scanJournalLines,
} from "@/cm6/journal-entry";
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

export function startActivity(
	tm: UnisastraCore,
	view: EditorView,
	now: () => Date = () => new Date(),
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
	const line = `- [ ] ${formatTime(clockTime(date))} `;
	report(view, addEntry(target, day, line, line.length));
}

/**
 * The empty nested bullet for a reflection, as text to add at the end of the entry.
 * An entry that already ends in one needs at most the space after its marker.
 */
function reflectionBullet(state: EditorState, entry: JournalEntry): string {
	const { doc, tabSize } = state;
	const { lines } = scanJournalLines(doc, tabSize);
	const first = doc.lineAt(entry.from).number;
	const last = doc.lineAt(entry.to);
	const root = lines[first].item as Item;
	const tail = lines[last.number].item;
	if (
		tail?.first === last.number &&
		tail.parent &&
		tail.root === root &&
		EMPTY_BULLET_RE.test(last.text)
	) {
		return /[ \t]$/.test(last.text) ? "" : " ";
	}
	for (let number = last.number; number > first; number--) {
		const item = lines[number].item;
		if (item?.first === number && item.parent === root) {
			return `\n${item.indent}- `;
		}
	}
	let indent = root.indent + state.facet(indentUnit);
	// Too shallow for a marker like `10. `, or a mix that renderers measure differently.
	if (indent.includes(" \t") || columnAfter(indent, 0, tabSize) < root.contentColumn) {
		indent = " ".repeat(root.contentColumn);
	}
	return `\n${indent}- `;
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
	const bullet = reflectionBullet(target.state, entry);
	const range = `–${formatTime(end)}`;
	const tail = needsBreak(target.state.doc, entry.to) ? "\n" : "";
	dispatchJournalEdit(target, {
		changes: [
			{ from: entry.checkbox.from + 1, to: entry.checkbox.from + 2, insert: "x" },
			{ from: entry.time.to, insert: range },
			{ from: entry.to, insert: `${bullet}${tail}` },
		],
		selection: { anchor: entry.to + range.length + bullet.length },
		scrollIntoView: true,
	});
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
