// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Text } from "@codemirror/state";
import type { Item, JournalEntry, JournalRejection, JournalTime, Token } from "./journal-entry";
import { journalEntryFromItem, readJournalLineToken, scanJournalLines } from "./journal-entry";

/**
 * A session is a list item at any depth with a checkbox and a time. Top-level timed items
 * without a checkbox are entries too; nested ones are only thoughts. A plan is an open
 * session that starts later than now.
 */
export interface JournalDay {
	/** Top-level timed entries in document order */
	entries: JournalEntry[];
	/** The open session that started last; the lower one on a tie. A forgotten one never hides it */
	running: JournalEntry | null;
	/** Minutes of the running session and its ended siblings; null without such siblings */
	runningTotal: number | null;
	/**
	 * Latest end, or start without one, that is not after now. When every time is after now,
	 * the last in document order. Plans do not count.
	 */
	lastTime: JournalTime | null;
	/** Where the next entry goes: after the top-level item with the last entry or session */
	insertion: { kind: "after"; pos: number } | { kind: "blank-line"; from: number; to: number };
	/** An empty nested bullet that is the last line of the item the next entry follows */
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
function isOpenTask({ checkbox, end }: Token): boolean {
	return checkbox?.state === " " && end === null;
}

/** Entry objects are built only where one is returned: a long note has many sessions */
interface Timed {
	item: Item;
	token: Token;
}

/** A range may cross midnight */
function duration(start: JournalTime, end: JournalTime): number {
	return (minutes(end) - minutes(start) + 24 * 60) % (24 * 60);
}

function runningTotal(timed: Timed[], running: Timed, now: JournalTime): number | null {
	const { parent } = running.item;
	if (!parent) {
		return null;
	}
	let total: number | null = null;
	for (const { item, token } of timed) {
		if (item.parent === parent && token.end) {
			total ??= duration(running.token.start, now);
			total += duration(token.start, token.end);
		}
	}
	return total;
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

	const timed: Timed[] = [];
	for (let number = 1; number <= doc.lines; number++) {
		const line = scan.lines[number];
		if (line.ambiguous && line.item === null && readJournalLineToken(doc.line(number).text)) {
			return reject("ambiguous");
		}
		const item = line.item;
		if (!item || item.first !== number) {
			continue;
		}
		const token = readJournalLineToken(doc.line(number).text);
		if (!token || (item.parent !== null && !token.checkbox)) {
			continue;
		}
		if (line.front) {
			return reject("frontmatter");
		}
		if (
			line.ambiguous ||
			item.ambiguous ||
			// Doubt anywhere in the tree leaves a session's parent and siblings uncertain.
			item.root.ambiguous ||
			(token.end !== null && sameTime(token.start, token.end))
		) {
			return reject("ambiguous");
		}
		if (line.code !== null) {
			return reject("code");
		}
		timed.push({ item, token });
	}
	if (scan.unclosed === "code") {
		return reject("code");
	}
	if (scan.unclosed === "opaque") {
		return reject("ambiguous");
	}

	const entryOf = ({ item, token }: Timed) => journalEntryFromItem(doc, item, token);
	const entries = timed.filter(({ item }) => item.parent === null).map(entryOf);
	const isPlan = ({ token }: Timed) => isOpenTask(token) && minutes(token.start) > minutes(now);
	const started = timed.filter((found) => !isPlan(found));
	let running: Timed | null = null;
	for (const found of started) {
		const since = running ? minutes(running.token.start) : 0;
		if (isOpenTask(found.token) && minutes(found.token.start) >= since) {
			running = found;
		}
	}

	const times = started.map(({ token }) => token.end ?? token.start);
	let lastTime: JournalTime | null = null;
	for (const time of times) {
		if (minutes(time) <= minutes(now) && (!lastTime || minutes(time) > minutes(lastTime))) {
			lastTime = time;
		}
	}
	lastTime ??= times.at(-1) ?? null;

	// The whole top-level item, so nothing is ever put between a task and its sessions.
	const last = started.at(-1)?.item.root;

	let insertion: JournalDay["insertion"];
	if (last) {
		insertion = { kind: "after", pos: doc.line(last.last).to };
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
		const line = doc.line(last.last);
		const item = scan.lines[line.number].item;
		if (
			item !== null &&
			item.first === line.number &&
			item.parent !== null &&
			item.root === last &&
			EMPTY_BULLET_RE.test(line.text)
		) {
			emptyReflection = { from: line.from - 1, to: line.to };
		}
	}

	return {
		ok: true,
		day: {
			entries,
			running: running && entryOf(running),
			runningTotal: running && runningTotal(timed, running, now),
			lastTime,
			insertion,
			emptyReflection,
		},
	};
}
