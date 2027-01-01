// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { isolateHistory } from "@codemirror/commands";
import { EditorState, type Extension, Transaction, type TransactionSpec } from "@codemirror/state";
import { readJournalDay } from "./journal-day";
import { readJournalLineToken } from "./journal-entry";

/** Whether this editor state is one whose ticks get an end time, on `date` */
export type TickAllowed = (state: EditorState, date: Date) => boolean;

/** Changes that are not the writer ticking a box here */
const SKIPPED = [
	"set",
	"undo",
	"redo",
	"input.paste",
	"input.drop",
	"move.drop",
	"input.type.compose",
	"input.journal",
];
/** A toggle rewrites a line or two, never a block */
const MAX_SPAN = 10;

/** The number of the only line whose text differs, or null */
function changedLine({ startState, changes, newDoc }: Transaction): number | null {
	const doc = startState.doc;
	if (newDoc.lines !== doc.lines) {
		return null;
	}
	let from = doc.length;
	let to = 0;
	changes.iterChangedRanges((fromA, toA) => {
		from = Math.min(from, fromA);
		to = Math.max(to, toA);
	});
	const first = doc.lineAt(from).number;
	const last = doc.lineAt(to).number;
	if (last - first >= MAX_SPAN) {
		return null;
	}
	let changed: number | null = null;
	for (let number = first; number <= last; number++) {
		if (doc.line(number).text !== newDoc.line(number).text) {
			if (changed !== null) {
				return null;
			}
			changed = number;
		}
	}
	return changed;
}

/** The end time to add when `tr` only ticks the running activity */
function endTime(tr: Transaction, allowed: TickAllowed, now: () => Date): TransactionSpec | null {
	if (
		!tr.docChanged ||
		tr.annotation(Transaction.remote) ||
		SKIPPED.some((event) => tr.isUserEvent(event))
	) {
		return null;
	}
	// Cheapest tests first: ordinary typing must not reach the document scan.
	const number = changedLine(tr);
	if (number === null) {
		return null;
	}
	const { doc, tabSize } = tr.startState;
	const before = doc.line(number);
	const after = tr.newDoc.line(number);
	if (before.length !== after.length) {
		return null;
	}
	const token = readJournalLineToken(before.text);
	if (token?.checkbox?.state !== " " || token.end) {
		return null;
	}
	const state = token.checkbox.from + 1;
	const ticked = (mark: string) =>
		after.text === before.text.slice(0, state) + mark + before.text.slice(state + 1);
	if (!(ticked("x") || ticked("X"))) {
		return null;
	}
	const date = now();
	const hour = date.getHours();
	const minute = date.getMinutes();
	// An equal start and end reads as ambiguous.
	if (
		(token.start.hour === hour && token.start.minute === minute) ||
		!allowed(tr.startState, date)
	) {
		return null;
	}
	const day = readJournalDay(doc, { hour, minute }, tabSize);
	if (!day.ok || day.day.running?.from !== before.from) {
		return null;
	}
	const time = [hour, minute].map((part) => String(part).padStart(2, "0")).join(":");
	return {
		changes: { from: after.from + token.time[1], insert: `–${time}` },
		// Its own undo step: the tick and the time, not the typing around them.
		annotations: isolateHistory.of("full"),
		sequential: true,
	};
}

/**
 * Ticking the running activity fills in its end time, in the same transaction.
 * Another pane gets the tick and the time together, so it never looks like a bare tick.
 */
export function createJournalTickExtension(
	allowed: TickAllowed,
	now: () => Date = () => new Date(),
): Extension {
	return EditorState.transactionFilter.of((tr) => {
		try {
			const spec = endTime(tr, allowed, now);
			return spec ? [tr, spec] : tr;
		} catch (error) {
			// A throwing filter would break typing.
			console.error("Unisastra: failed to fill in the end time.", error);
			return tr;
		}
	});
}
