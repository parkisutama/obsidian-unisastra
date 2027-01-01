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
	/** Read when the writer chooses Now */
	now: () => JournalTime;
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

export type DurationField = "end" | "duration";

type DurationError = { kind: "error"; field: DurationField; message: string };

export type DurationOutcome =
	| { kind: "save"; end: JournalTime }
	| { kind: "confirm"; message: string }
	| { kind: "ignore" }
	| DurationError;

const TIME_RE = /^(\d{1,2})[:.]?(\d{2})$/;
const MINUTES_RE = /^\d{1,4}$/;
const DAY = 24 * 60;

const minutes = ({ hour, minute }: JournalTime) => hour * 60 + minute;

export function parseTime(text: string): JournalTime | null {
	const match = TIME_RE.exec(text.trim());
	const hour = Number(match?.[1]);
	const minute = Number(match?.[2]);
	return match && hour < 24 && minute < 60 ? { hour, minute } : null;
}

function parseMinutes(text: string): number | null {
	const value = MINUTES_RE.test(text.trim()) ? Number(text) : 0;
	return value >= 1 && value < DAY ? value : null;
}

/** The modal's state, kept apart from the DOM. `value` is the end field as typed. */
export function createDurationForm(
	start: JournalTime,
	initialEnd: JournalTime,
	now: () => JournalTime,
) {
	const lengthTo = (end: JournalTime) => (minutes(end) - minutes(start) + DAY) % DAY;
	let value = formatTime(initialEnd);
	let duration = String(lengthTo(initialEnd) || "");
	let confirming = false;
	let saved = false;

	const endError = (): DurationError | null => {
		const end = parseTime(value);
		let message = "";
		if (!end) {
			message = "Enter a 24-hour time, like 09:35.";
		} else if (lengthTo(end) === 0) {
			message = "The end time must differ from the start time.";
		}
		return message ? { kind: "error", field: "end", message } : null;
	};
	const durationError = (): DurationError | null =>
		parseMinutes(duration) === null
			? { kind: "error", field: "duration", message: `Enter 1 to ${DAY - 1} whole minutes.` }
			: null;

	// An invalid or zero-length end leaves the duration as it was.
	const setValue = (next: string): void => {
		value = next;
		confirming = false;
		const end = parseTime(next);
		if (end && lengthTo(end)) {
			duration = String(lengthTo(end));
		}
	};
	const setDuration = (next: string): void => {
		duration = next;
		confirming = false;
		const length = parseMinutes(next);
		if (length !== null) {
			const end = (minutes(start) + length) % DAY;
			value = formatTime({ hour: Math.floor(end / 60), minute: end % 60 });
		}
	};
	const normalize = (): void => {
		const end = parseTime(value);
		if (end) {
			value = formatTime(end);
		}
	};

	return {
		get value() {
			return value;
		},
		get duration() {
			return duration;
		},
		get nextDay() {
			const end = parseTime(value);
			return end !== null && minutes(end) < minutes(start);
		},
		setValue,
		setDuration,
		/** A quick choice */
		choose(length: number): DurationError | null {
			setDuration(String(length));
			return null;
		},
		chooseNow(): DurationError | null {
			setValue(formatTime(now()));
			return endError();
		},
		/** Leaving a field tidies it; it never drops a pending confirmation */
		blur(field: DurationField): DurationError | null {
			if (field === "duration") {
				return durationError();
			}
			normalize();
			return endError();
		},
		submit(): DurationOutcome {
			if (saved) {
				return { kind: "ignore" };
			}
			normalize();
			const error = endError() ?? durationError();
			const end = parseTime(value);
			if (error || !end) {
				return error ?? { kind: "ignore" };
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
	const clockTime = (): JournalTime => {
		const time = now();
		return { hour: time.getHours(), minute: time.getMinutes() };
	};
	const end = await prompt(tm.plugin.app, {
		start,
		initialEnd: current ?? clockTime(),
		now: clockTime,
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
