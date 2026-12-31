// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { type App, Notice } from "obsidian";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import { type JournalEntry, type JournalTime, resolveJournalEntry } from "@/cm6/journal-entry";
import type UnisastraCore from "@/lib";
import {
	dispatchJournalEdit,
	focusIssue,
	formatTime,
	journalIssue,
	journalTarget,
	REFUSALS,
} from "./action";
import { openDurationModal } from "./duration-modal";

export interface DurationRequest {
	start: JournalTime;
	initialEnd: JournalTime;
}

/** Resolves to the chosen end, or null when the writer cancels */
export type DurationPrompt = (app: App, request: DurationRequest) => Promise<JournalTime | null>;

export type DurationPlan = { ok: true; entry: JournalEntry } | { ok: false; message: string };

const HAS_RANGE = "This line already has a time range. Write it as 09:00–10:00, then try again.";

// A range the parser does not read as one (spaced, hyphenated, short hour) would get a second end.
const LOOSE_RANGE_RE =
	/^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[^\]]\][ \t]+)?\d{1,2}:\d{2}(?!–(?:[01]\d|2[0-3]):[0-5]\d(?: |$))[ \t]*[-–—][ \t]*\d{1,2}:\d{2}/u;

export function planDuration(doc: Text, from: number, to: number, tabSize: number): DurationPlan {
	const result = resolveJournalEntry(doc, from, to, tabSize);
	const lines = [doc.lineAt(Math.min(from, to)).text];
	if (result.ok) {
		lines.push(doc.lineAt(result.entry.from).text);
	} else if (result.reason === "code" || result.reason === "frontmatter") {
		return { ok: false, message: REFUSALS[result.reason] };
	}
	if (lines.some((line) => LOOSE_RANGE_RE.test(line))) {
		return { ok: false, message: HAS_RANGE };
	}
	return result.ok ? result : { ok: false, message: REFUSALS[result.reason] };
}

export type DurationOutcome =
	| { kind: "save"; end: JournalTime }
	| { kind: "error" | "confirm"; message: string }
	| { kind: "ignore" };

const INPUT_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

const minutes = ({ hour, minute }: JournalTime) => hour * 60 + minute;

/** The modal's state, kept apart from the DOM */
export function createDurationForm(start: JournalTime, initialEnd: JournalTime) {
	let value = formatTime(initialEnd);
	let confirming = false;
	let saved = false;
	return {
		get value() {
			return value;
		},
		setValue(next: string): void {
			value = next;
			confirming = false;
		},
		submit(): DurationOutcome {
			if (saved) {
				return { kind: "ignore" };
			}
			const match = INPUT_TIME_RE.exec(value);
			if (!match) {
				return { kind: "error", message: "Enter an end time." };
			}
			const end = { hour: Number(match[1]), minute: Number(match[2]) };
			if (minutes(end) === minutes(start)) {
				return { kind: "error", message: "The end time must differ from the start time." };
			}
			if (minutes(end) < minutes(start) && !confirming) {
				confirming = true;
				return { kind: "confirm", message: "Ends the next day. Save again to confirm." };
			}
			saved = true;
			return { kind: "save", end };
		},
	};
}

/** Only the time token changes; checkbox, content, children and block IDs stay as written */
function writeEnd(target: ToolbarTarget, { time }: JournalEntry, end: JournalTime): void {
	if (time.end && minutes(time.end) === minutes(end)) {
		return;
	}
	const { state } = target;
	// The parser only accepts HH:mm, so the start time is always five characters.
	const changes = state.changes({
		from: time.from + 5,
		to: time.to,
		insert: `–${formatTime(end)}`,
	});
	dispatchJournalEdit(target, {
		changes,
		// A replaced end has the same length, so offsets stay. A new one goes before the caret.
		selection: time.end ? state.selection : state.selection.map(changes, 1),
	});
}

function guard(target: ToolbarTarget, view: EditorView, entry: JournalEntry): string | null {
	return journalIssue(target, view) ?? focusIssue(target, entry.time.from, entry.time.to);
}

export async function setJournalDuration(
	tm: UnisastraCore,
	view: EditorView,
	prompt: DurationPrompt = openDurationModal,
	now: () => Date = () => new Date(),
): Promise<void> {
	// Pinned before the modal opens: whatever changes underneath it cancels the write.
	const target = journalTarget(tm, view);
	const blocked = journalIssue(target, view);
	if (blocked) {
		new Notice(blocked);
		return;
	}
	const { doc, selection, tabSize } = target.state;
	const plan = planDuration(doc, selection.main.from, selection.main.to, tabSize);
	if (!plan.ok) {
		new Notice(plan.message);
		return;
	}
	const hidden = focusIssue(target, plan.entry.time.from, plan.entry.time.to);
	if (hidden) {
		new Notice(hidden);
		return;
	}

	const { start, end: current } = plan.entry.time;
	const time = now();
	const end = await prompt(tm.plugin.app, {
		start,
		initialEnd: current ?? { hour: time.getHours(), minute: time.getMinutes() },
	});
	if (end) {
		const issue = guard(target, view, plan.entry);
		if (issue) {
			new Notice(issue);
		} else {
			writeEnd(target, plan.entry, end);
		}
	}
	view.focus();
}
