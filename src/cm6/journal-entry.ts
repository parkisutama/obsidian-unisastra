// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Text } from "@codemirror/state";

export interface JournalTime {
	hour: number;
	minute: number;
}

export interface JournalEntry {
	/** Start of the bullet's line */
	from: number;
	/** End of the whole subtree, without trailing newline or blank lines */
	to: number;
	indent: string;
	marker: { from: number; to: number };
	checkbox: { from: number; to: number; state: string } | null;
	time: { from: number; to: number; start: JournalTime; end: JournalTime | null };
	/** After the time token and its single space */
	contentFrom: number;
	/** End of the first line */
	lineTo: number;
}

export type JournalRejection =
	| "not-in-entry"
	| "code"
	| "frontmatter"
	| "spans-entries"
	| "ambiguous";

export type JournalEntryResult =
	| { ok: true; entry: JournalEntry }
	| { ok: false; reason: JournalRejection };

export type InsertionResult =
	| { ok: true; kind: "after"; pos: number }
	| { ok: true; kind: "blank-line"; from: number; to: number }
	| { ok: false; reason: "paragraph" | JournalRejection };

// ---- Line scanner ----
// HyperMD node names do not say which item owns a continuation line, so ownership is read from
// the text. Anything Markdown renderers could disagree on is flagged instead of guessed.

const BLANK_RE = /^[ \t]*$/;
const MARKER_RE = /^([-+*]|\d{1,9}[.)])(?=[ \t]|$)/;
const THEMATIC_RE = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const HEADING_RE = /^#{1,6}(?:[ \t]|$)/;
const FENCE_RE = /^(?:(`{3,})[^`]*|(~{3,}).*)$/;
const QUOTED_FENCE_RE = /^(?:>[ \t]*)+(?:`{3}|~{3})/;
const QUOTED_MARKER_RE = /^(?:>[ \t]*)+(?:[-+*]|\d{1,9}[.)])[ \t]/;
const FRONT_OPEN_RE = /^---[ \t]*$/;
const FRONT_CLOSE_RE = /^(?:---|\.\.\.)[ \t]*$/;
const OPAQUE_BLOCKS = [
	["<!--", "-->"],
	["%%", "%%"],
	["$$", "$$"],
] as const;
const CHECKBOX_RE = /^\[([^\]])\](?=[ \t])/u;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?:–([01]\d|2[0-3]):([0-5]\d))?(?= |$)/;

export interface Item {
	/** Line number of the bullet */
	first: number;
	/** Last non-blank line of the subtree */
	last: number;
	indent: string;
	column: number;
	contentColumn: number;
	parent: Item | null;
	root: Item;
	ambiguous: boolean;
}

export interface Line {
	item: Item | null;
	/** Identifies the code block holding the line, so selections can be compared */
	code: number | null;
	front: boolean;
	ambiguous: boolean;
}

/** A fence, comment or math block: its lines carry no list structure */
interface Block {
	code: boolean;
	close: (body: string, relativeColumn: number) => boolean;
	base: number;
	owner: Item | null;
	first: number;
	hidesBullet: boolean;
}

export function columnAfter(source: string, start: number, tabSize: number): number {
	let column = start;
	for (const char of source) {
		column += char === "\t" ? tabSize - (column % tabSize) : 1;
	}
	return column;
}

/** Mixed tabs and spaces only settle a parent when one indent is a prefix of the other */
function compatibleIndent(a: string, b: string): boolean {
	return a.startsWith(b) || b.startsWith(a);
}

function openBlock(body: string): Pick<Block, "code" | "close"> | null {
	const fence = FENCE_RE.exec(body);
	if (fence) {
		const marks = fence[1] ?? fence[2];
		const closing = new RegExp(`^${marks[0]}{${marks.length},}[ \\t]*$`);
		return { code: true, close: (text, column) => column <= 3 && closing.test(text) };
	}
	for (const [open, close] of OPAQUE_BLOCKS) {
		if (body.startsWith(open) && !body.includes(close, open.length)) {
			return { code: false, close: (text) => text.includes(close) };
		}
	}
	return null;
}

function frontmatterEnd(doc: Text): number {
	let number = 0;
	for (const source of doc.iterLines()) {
		number++;
		if (number === 1) {
			if (!FRONT_OPEN_RE.test(source)) {
				return 0;
			}
		} else if (FRONT_CLOSE_RE.test(source)) {
			return number;
		}
	}
	return 0;
}

class Scanner {
	/** 1-based, like Text line numbers */
	readonly lines: Line[] = [{ item: null, code: null, front: false, ambiguous: false }];
	unclosed: "code" | "opaque" | null = null;
	private readonly stack: Item[] = [];
	private blanks: number[] = [];
	private block: Block | null = null;
	private paragraph = false;
	private quote = false;

	constructor(private readonly tabSize: number) {}

	scan(doc: Text): Line[] {
		const front = frontmatterEnd(doc);
		let number = 0;
		for (const source of doc.iterLines()) {
			number++;
			this.lines.push({ item: null, code: null, front: number <= front, ambiguous: false });
			if (number > front) {
				this.read(number, source);
			}
		}
		if (this.block) {
			this.unclosed = this.block.code ? "code" : "opaque";
			this.abandonBlock(number);
		}
		this.popWhile(() => true);
		return this.lines;
	}

	private get top(): Item | null {
		return this.stack.at(-1) ?? null;
	}

	/** Ends and doubts travel to the parent only when an item closes, which keeps this linear */
	private popWhile(test: (item: Item) => boolean): Item | null {
		let popped: Item | null = null;
		for (let item = this.top; item && test(item); item = this.top) {
			this.stack.pop();
			if (item.parent) {
				item.parent.last = Math.max(item.parent.last, item.last);
				item.parent.ambiguous ||= item.ambiguous;
			}
			popped = item;
		}
		return popped;
	}

	private doubt(number: number, item: Item | null = this.top): void {
		this.lines[number].ambiguous = true;
		if (item) {
			item.ambiguous = true;
		}
	}

	private own(number: number, item: Item | null): void {
		for (const blank of this.blanks) {
			this.lines[blank].item = item;
		}
		this.blanks = [];
		this.lines[number].item = item;
		if (item) {
			item.last = number;
		}
	}

	/** An unclosed block is only harmless while it swallows nothing that looks like an entry */
	private abandonBlock(end: number, force = false): void {
		const block = this.block;
		this.block = null;
		if (!block) {
			return;
		}
		if (block.owner) {
			block.owner.ambiguous = true;
		}
		if (force || block.hidesBullet || !block.code) {
			for (let number = block.first; number <= end; number++) {
				this.lines[number].ambiguous = true;
			}
		}
	}

	private read(number: number, source: string): void {
		const indent = source.slice(0, source.length - source.trimStart().length);
		const body = source.slice(indent.length);
		const column = columnAfter(indent, 0, this.tabSize);
		const blank = BLANK_RE.test(source);
		let cut = false;

		if (this.block) {
			if (blank || column >= this.block.base) {
				this.readBlockLine(number, body, column, blank);
				return;
			}
			// The container ended before the closer. Editors may still show what follows as code.
			this.abandonBlock(number - 1);
			cut = true;
		}

		if (blank) {
			this.blanks.push(number);
			this.paragraph = false;
			this.quote = false;
			return;
		}

		// The width of a space followed by a tab differs between renderers.
		if (indent.includes(" \t")) {
			this.lines[number].ambiguous = true;
		}

		const thematic = THEMATIC_RE.test(body);
		const marker = thematic ? null : MARKER_RE.exec(body);
		if (marker && this.readItem(number, indent, body, column, marker[0])) {
			if (cut) {
				this.doubt(number);
			}
			return;
		}
		this.readText(number, indent, body, column, thematic);
	}

	private readBlockLine(number: number, body: string, column: number, blank: boolean): void {
		const block = this.block as Block;
		if (block.code) {
			this.lines[number].code = block.first;
		}
		if (blank) {
			// A blank line in a comment or math block is no place to insert an entry.
			this.lines[number].ambiguous = !block.code;
			this.blanks.push(number);
			return;
		}
		this.own(number, block.owner);
		if (block.close(body, column - block.base)) {
			this.block = null;
			if (!block.code && block.hidesBullet) {
				this.block = block;
				this.abandonBlock(number, true);
			}
		} else if (MARKER_RE.test(body)) {
			block.hidesBullet = true;
		}
	}

	private startBlock(number: number, body: string, base: number): boolean {
		const opened = openBlock(body);
		if (!opened) {
			return false;
		}
		this.block = { ...opened, base, owner: this.top, first: number, hidesBullet: false };
		if (opened.code) {
			this.lines[number].code = number;
		}
		return true;
	}

	/** Returns false when the marker is only text */
	private readItem(
		number: number,
		indent: string,
		body: string,
		column: number,
		marker: string,
	): boolean {
		const ordered = marker.length > 1 ? Number.parseInt(marker, 10) : null;
		if (!this.top && this.paragraph && ordered !== null && ordered !== 1) {
			return false;
		}

		const popped = this.popWhile(
			(item) => column < item.contentColumn && indent !== `${item.indent}\t`,
		);
		const parent = this.top;
		const oneTab = parent !== null && indent === `${parent.indent}\t`;
		if (!oneTab && column >= (parent?.contentColumn ?? 0) + 4) {
			if (!parent) {
				return false;
			}
			this.doubt(number);
		}

		const rest = body.slice(marker.length);
		const content = rest.trimStart();
		const markerEnd = column + marker.length;
		const gap = columnAfter(rest.slice(0, rest.length - content.length), markerEnd, this.tabSize);
		const item = {
			first: number,
			last: number,
			indent,
			column,
			contentColumn: content && gap - markerEnd <= 4 ? gap : markerEnd + 1,
			parent,
			ambiguous: !compatibleIndent(indent, (popped ?? parent)?.indent ?? indent),
		} as Item;
		item.root = parent?.root ?? item;

		// A marker short of the previous item's content but past its marker could be either level.
		if (popped && column > popped.column) {
			item.ambiguous = true;
			popped.ambiguous = true;
			if (popped.parent) {
				popped.parent.ambiguous = true;
			}
		}
		if (item.ambiguous && popped) {
			popped.root.ambiguous = true;
		}

		this.own(number, parent);
		this.stack.push(item);
		this.lines[number].item = item;
		if (item.ambiguous || this.lines[number].ambiguous) {
			this.doubt(number);
		}
		this.quote = false;
		this.paragraph = content !== "" && !HEADING_RE.test(content);
		if (MARKER_RE.test(content) || QUOTED_FENCE_RE.test(content)) {
			this.doubt(number);
		}
		if (this.startBlock(number, content, item.contentColumn)) {
			this.paragraph = false;
		}
		return true;
	}

	private readText(
		number: number,
		indent: string,
		body: string,
		column: number,
		thematic: boolean,
	): void {
		const base = this.top?.contentColumn ?? 0;
		const quoted = body.startsWith(">") && column < base + 4;
		const interrupts = quoted || thematic || HEADING_RE.test(body) || openBlock(body) !== null;

		if (this.paragraph && !interrupts) {
			// Lazy continuation: it stays with whatever paragraph is open.
			this.own(number, this.top);
			if (this.lines[number].ambiguous) {
				this.doubt(number);
			}
			if (this.quote) {
				if (!this.top) {
					this.doubt(number);
				}
			} else if (this.top && column < base && (body.startsWith("|") || body.startsWith("<"))) {
				this.doubt(number);
			}
			return;
		}

		const popped = this.popWhile((item) => column < item.contentColumn);
		this.own(number, this.top);
		if (this.lines[number].ambiguous) {
			this.doubt(number);
		}
		const container = this.top?.contentColumn ?? 0;
		if (popped && column > popped.column) {
			popped.ambiguous = true;
			popped.root.ambiguous = true;
			this.doubt(number);
		}
		if (this.top && !compatibleIndent(indent, this.top.indent)) {
			this.doubt(number);
		}

		this.quote = false;
		this.paragraph = false;
		if (column >= container + 4) {
			this.lines[number].code = -1;
		} else if (body.startsWith(">")) {
			this.quote = true;
			this.paragraph = true;
			if (QUOTED_FENCE_RE.test(body) || (!this.top && QUOTED_MARKER_RE.test(body))) {
				this.doubt(number);
			}
		} else if (!(this.startBlock(number, body, container) || thematic || HEADING_RE.test(body))) {
			this.paragraph = true;
		}
	}
}

// ---- Queries ----

function scan(doc: Text, tabSize: number): Line[] {
	return scanJournalLines(doc, tabSize).lines;
}

export interface JournalLineScan {
	lines: Line[];
	/** An unclosed fence or comment left open at the end of the document */
	unclosed: "code" | "opaque" | null;
}

export function scanJournalLines(doc: Text, tabSize: number): JournalLineScan {
	const scanner = new Scanner(tabSize);
	const lines = scanner.scan(doc);
	return { lines, unclosed: scanner.unclosed };
}

function clamp(doc: Text, pos: number): number {
	return Math.max(0, Math.min(pos, doc.length));
}

export interface Token {
	indent: string;
	marker: [number, number];
	checkbox: { from: number; state: string } | null;
	time: [number, number];
	start: JournalTime;
	end: JournalTime | null;
	contentFrom: number;
}

/** Offsets are relative to the line start */
export function readJournalLineToken(source: string): Token | null {
	const indent = source.slice(0, source.length - source.trimStart().length);
	const marker = MARKER_RE.exec(source.slice(indent.length));
	if (!marker) {
		return null;
	}
	const skipSpace = (from: number) => source.length - source.slice(from).trimStart().length;
	const markerEnd = indent.length + marker[0].length;
	let pos = skipSpace(markerEnd);
	const box = CHECKBOX_RE.exec(source.slice(pos));
	const checkbox = box ? { from: pos, state: box[1] } : null;
	if (box) {
		pos = skipSpace(pos + box[0].length);
	}
	const time = TIME_RE.exec(source.slice(pos));
	if (!time) {
		return null;
	}
	const timeEnd = pos + time[0].length;
	return {
		indent,
		marker: [indent.length, markerEnd],
		checkbox,
		time: [pos, timeEnd],
		start: { hour: Number(time[1]), minute: Number(time[2]) },
		end: time[3] ? { hour: Number(time[3]), minute: Number(time[4]) } : null,
		contentFrom: timeEnd + (source[timeEnd] === " " ? 1 : 0),
	};
}

/** The nearest timed item at or above `item` */
function timedAncestor(doc: Text, item: Item | null): { item: Item; token: Token } | null {
	for (let current = item; current; current = current.parent) {
		const token = readJournalLineToken(doc.line(current.first).text);
		if (token) {
			return { item: current, token };
		}
	}
	return null;
}

export function resolveJournalEntry(
	doc: Text,
	from: number,
	to: number,
	tabSize: number,
): JournalEntryResult {
	const start = clamp(doc, Math.min(from, to));
	const end = clamp(doc, Math.max(from, to));
	const lines = scan(doc, tabSize);
	const head = lines[doc.lineAt(start).number];
	const tail = lines[doc.lineAt(end).number];
	const reject = (reason: JournalRejection): JournalEntryResult => ({ ok: false, reason });

	if (head.front || tail.front) {
		return reject("frontmatter");
	}
	if (head.ambiguous || tail.ambiguous) {
		return reject("ambiguous");
	}
	// Only a selection inside one block is "in code": a whole entry may end on a closing fence.
	if (head.code !== null && head.code === tail.code) {
		return reject("code");
	}

	const found = timedAncestor(doc, head.item);
	const bounds = found && {
		from: doc.line(found.item.first).from,
		to: doc.line(found.item.last).to,
	};
	if (!(found && bounds) || start > bounds.to) {
		if (head.item?.ambiguous) {
			return reject("ambiguous");
		}
		return reject(timedAncestor(doc, tail.item) ? "spans-entries" : "not-in-entry");
	}

	const { item, token } = found;
	const sameTimes = token.end?.hour === token.start.hour && token.end.minute === token.start.minute;
	if (item.ambiguous || sameTimes) {
		return reject("ambiguous");
	}
	if (end > bounds.to) {
		return reject("spans-entries");
	}

	return {
		ok: true,
		entry: journalEntryFromItem(doc, item, token),
	};
}

export function journalEntryFromItem(doc: Text, item: Item, token: Token): JournalEntry {
	const lineFrom = doc.line(item.first).from;
	const range = ([a, b]: [number, number]) => ({ from: lineFrom + a, to: lineFrom + b });
	return {
		from: lineFrom,
		to: doc.line(item.last).to,
		indent: token.indent,
		marker: range(token.marker),
		checkbox: token.checkbox && {
			...range([token.checkbox.from, token.checkbox.from + token.checkbox.state.length + 2]),
			state: token.checkbox.state,
		},
		time: { ...range(token.time), start: token.start, end: token.end },
		contentFrom: lineFrom + token.contentFrom,
		lineTo: doc.line(item.first).to,
	};
}

export function resolveInsertion(doc: Text, pos: number, tabSize: number): InsertionResult {
	const target = doc.lineAt(clamp(doc, pos));
	const line = scan(doc, tabSize)[target.number];
	const reject = (reason: "paragraph" | JournalRejection): InsertionResult => ({
		ok: false,
		reason,
	});

	if (line.front) {
		return reject("frontmatter");
	}
	if (line.ambiguous) {
		return reject("ambiguous");
	}
	if (line.code !== null) {
		return reject("code");
	}
	const root = line.item?.root;
	if (root) {
		return root.ambiguous
			? reject("ambiguous")
			: { ok: true, kind: "after", pos: doc.line(root.last).to };
	}
	return BLANK_RE.test(target.text)
		? { ok: true, kind: "blank-line", from: target.from, to: target.to }
		: reject("paragraph");
}
