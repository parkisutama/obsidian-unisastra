// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Text } from "@codemirror/state";
import type { Item, JournalEntry, JournalRejection, JournalTime } from "./journal-entry";
import { journalEntryFromItem, readJournalLineToken, scanJournalLines } from "./journal-entry";

export interface JournalDay {
	/** Top-level timed entries in document order */
	entries: JournalEntry[];
	/** Last top-level entry that has an empty checkbox, a start, no end, and start <= now */
	running: JournalEntry | null;
	/** End of the last entry that is not a plan, or its start when it has no end */
	lastTime: JournalTime | null;
	/** Where the next entry goes */
	insertion: { kind: "after"; pos: number } | { kind: "blank-line"; from: number; to: number };
	/** An empty nested bullet that is the last line of the entry the next one follows */
	emptyReflection: { from: number; to: number } | null;
}

export type JournalDayResult =
	| { ok: true; day: JournalDay }
	| { ok: false; reason: JournalRejection };

const BLANK_RE = /^[ \t]*$/;
const EMPTY_BULLET_RE = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]*$/;
const FRONT_OPEN_RE = /^---[ \t]*$/;

function minutes(time: JournalTime): number {
	return time.hour * 60 + time.minute;
}

function sameTime(a: JournalTime, b: JournalTime): boolean {
	return a.hour === b.hour && a.minute === b.minute;
}

/** An empty checkbox with a start and no end: running, or planned when it starts later */
function isOpenTask(entry: JournalEntry): boolean {
	return entry.checkbox?.state === " " && entry.time.end === null;
}

/** Whether the line is a top-level list item the scanner is sure about */
export function isTopLevelItem(doc: Text, number: number, tabSize: number): boolean {
	const { lines } = scanJournalLines(doc, tabSize);
	const { item, code, front, ambiguous } = lines[number];
	// Unclosed frontmatter reads as ordinary lines.
	if (FRONT_OPEN_RE.test(doc.line(1).text) && !lines[1].front) {
		return false;
	}
	return (
		item?.first === number &&
		item.parent === null &&
		!item.ambiguous &&
		!ambiguous &&
		!front &&
		code === null
	);
}

export function readJournalDay(doc: Text, now: JournalTime, tabSize: number): JournalDayResult {
	const scan = scanJournalLines(doc, tabSize);
	const reject = (reason: JournalRejection): JournalDayResult => ({ ok: false, reason });

	if (FRONT_OPEN_RE.test(doc.line(1).text) && !scan.lines[1].front) {
		return reject("frontmatter");
	}

	const timed: { entry: JournalEntry; item: Item }[] = [];
	for (let number = 1; number <= doc.lines; number++) {
		const line = scan.lines[number];
		if (line.ambiguous && line.item === null && readJournalLineToken(doc.line(number).text)) {
			return reject("ambiguous");
		}
		const item = line.item;
		if (!item || item.first !== number || item.parent !== null) {
			continue;
		}
		const token = readJournalLineToken(doc.line(number).text);
		if (!token) {
			continue;
		}
		if (line.front) {
			return reject("frontmatter");
		}
		if (
			line.ambiguous ||
			item.ambiguous ||
			(token.end !== null && sameTime(token.start, token.end))
		) {
			return reject("ambiguous");
		}
		if (line.code !== null) {
			return reject("code");
		}
		timed.push({ entry: journalEntryFromItem(doc, item, token), item });
	}
	if (scan.unclosed === "code") {
		return reject("code");
	}
	if (scan.unclosed === "opaque") {
		return reject("ambiguous");
	}

	const entries = timed.map(({ entry }) => entry);
	const isPlan = (entry: JournalEntry) =>
		isOpenTask(entry) && minutes(entry.time.start) > minutes(now);
	const started = timed.filter(({ entry }) => !isPlan(entry));
	const running = started.filter(({ entry }) => isOpenTask(entry)).at(-1)?.entry ?? null;
	const last = started.at(-1);
	const lastTime = last ? (last.entry.time.end ?? last.entry.time.start) : null;

	let insertion: JournalDay["insertion"];
	if (last) {
		insertion = { kind: "after", pos: last.entry.to };
	} else {
		const lastLine = doc.line(doc.lines);
		const info = scan.lines[lastLine.number];
		const blank =
			info.item === null &&
			info.code === null &&
			!info.front &&
			!info.ambiguous &&
			BLANK_RE.test(lastLine.text);
		insertion = blank
			? { kind: "blank-line", from: lastLine.from, to: lastLine.to }
			: { kind: "after", pos: doc.length };
	}

	let emptyReflection: JournalDay["emptyReflection"] = null;
	if (last) {
		const line = doc.lineAt(last.entry.to);
		const item = scan.lines[line.number].item;
		if (
			item !== null &&
			item.first === line.number &&
			item.parent !== null &&
			item.root === last.item &&
			EMPTY_BULLET_RE.test(line.text)
		) {
			emptyReflection = { from: line.from - 1, to: line.to };
		}
	}

	return {
		ok: true,
		day: { entries, running, lastTime, insertion, emptyReflection },
	};
}
