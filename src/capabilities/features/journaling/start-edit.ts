// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { ChangeSet, type Text } from "@codemirror/state";
import {
	columnAfter,
	type Item,
	readJournalLineToken,
	scanJournalLines,
} from "@/cm6/journal-entry";
import { needsBreak } from "./new-entry";

/** A change that starts an activity, and where the result must show it running */
export interface StartStep {
	changes: ChangeSet;
	/** In the new document; null leaves the writer's caret on its text */
	caret: number | null;
	/** A position on the line that has to be running, in the new document */
	running: number;
	/** Likewise for its parent; null at the top level */
	parent: number | null;
}

type Range = { from: number; to: number };
type Edit = { from: number; to?: number; insert?: string };
type Lines = ReturnType<typeof scanJournalLines>["lines"];

export interface NoteShape {
	doc: Text;
	tabSize: number;
	indentUnit: string;
}

const BULLET_RE = /^([ \t]*(?:[-+*]|\d{1,9}[.)]))(?:([ \t]+)(?:\[([^\]])\](?:[ \t]+|$))?(.*))?$/u;
/** A time or checkbox the parser does not accept; writing around it would bury it */
const LOOSE_RE = /^[ \t]*(?:\d{1,2}:\d{2}|\[[^\]]\][ \t])/;
const BLOCK_ID_RE = /^(?:\^[\w-]+)?$/;

/** The parts of a list line that may be rewritten, or null when it has to be left alone */
function parseBullet(source: string) {
	const match = BULLET_RE.exec(source);
	if (!match) {
		return null;
	}
	const [, marker, space = " ", box = null, rest = ""] = match;
	const token = readJournalLineToken(source);
	const textFrom = token ? token.contentFrom : source.length - rest.length;
	if ((box !== null && !" xX".includes(box)) || LOOSE_RE.test(source.slice(textFrom))) {
		return null;
	}
	return { markerEnd: marker.length, space, box, token, textFrom };
}
type Bullet = NonNullable<ReturnType<typeof parseBullet>>;

/** The item whose bullet is on this line, when the scanner is sure about its whole tree */
function itemAt(lines: Lines, number: number): Item | null {
	const { item, code, front, ambiguous } = lines[number];
	const sure =
		item?.first === number &&
		!(item.ambiguous || item.root.ambiguous || ambiguous || front) &&
		code === null;
	return sure ? item : null;
}

function childrenOf(lines: Lines, parent: Item): Item[] {
	const children: Item[] = [];
	for (let number = parent.first + 1; number <= parent.last; number++) {
		const item = lines[number].item;
		if (item?.first === number && item.parent === parent) {
			children.push(item);
		}
	}
	return children;
}

const isSession = (doc: Text, item: Item) =>
	Boolean(readJournalLineToken(doc.line(item.first).text)?.checkbox);

/** The indent of `sibling`, the child the new one will sit next to */
function childIndent(note: NoteShape, item: Item, sibling: Item | undefined): string {
	if (sibling) {
		return sibling.indent;
	}
	const indent = item.indent + note.indentUnit;
	const mixed = indent.includes(" ") && indent.includes("\t");
	if (!mixed && columnAfter(indent, 0, note.tabSize) >= item.contentColumn) {
		return indent;
	}
	// Too shallow for a marker like `10. `, or a mix that renderers measure differently.
	return item.indent.includes("\t") ? `${item.indent}\t` : " ".repeat(item.contentColumn);
}

/** Makes the line an empty checkbox without a time */
function openLine(doc: Text, item: Item, { markerEnd, space, textFrom }: Bullet): Edit {
	const { from } = doc.line(item.first);
	return { from: from + markerEnd, to: from + textFrom, insert: `${space}[ ] ` };
}

/** The line's range as a first child, after any text that continues the line itself */
function rangeChild(note: NoteShape, lines: Lines, item: Item, [a, b]: [number, number]) {
	const { doc } = note;
	const children = childrenOf(lines, item);
	let number = children[0] ? children[0].first - 1 : item.last;
	while (number > item.first && doc.line(number).text.trim() === "") {
		number--;
	}
	const range = doc.line(item.first).text.slice(a, b);
	return {
		from: doc.line(number).to,
		// Level with the child that follows, or that one would move under the range.
		insert: `\n${childIndent(note, item, children[0])}- [x] ${range}`,
	};
}

/**
 * Starts the activity on line `number`, in place or as a new child of it or of its parent.
 * `unused` is an empty reflection to take along. Null when the line cannot be started.
 */
export function startOnLine(
	note: NoteShape,
	number: number,
	time: string,
	unused: Range | null,
): StartStep | null {
	const { doc, tabSize } = note;
	const { lines } = scanJournalLines(doc, tabSize);
	let item = itemAt(lines, number);
	let bullet = item && parseBullet(doc.line(number).text);
	// Sessions do not nest under a bare time: its parent is the task being resumed.
	while (
		item?.parent &&
		bullet?.box != null &&
		bullet.token?.end &&
		BLOCK_ID_RE.test(doc.line(item.first).text.slice(bullet.textFrom).trim())
	) {
		item = itemAt(lines, item.parent.first);
		bullet = item && parseBullet(doc.line(item.first).text);
	}
	if (!(item && bullet)) {
		return null;
	}

	const line = doc.line(item.first);
	const children = childrenOf(lines, item);
	const range = bullet.token?.end ? bullet.token.time : null;
	const resume = range !== null || children.some((child) => isSession(doc, child));
	if (!resume && bullet.box !== null && bullet.box !== " ") {
		return null;
	}

	const edits: Edit[] = [];
	const { parent } = item;
	const above = parent && itemAt(lines, parent.first) && parseBullet(doc.line(parent.first).text);
	if (parent && above) {
		if (above.token?.end) {
			edits.push(openLine(doc, parent, above), rangeChild(note, lines, parent, above.token.time));
		} else if (!above.token && above.box !== " ") {
			edits.push(openLine(doc, parent, above));
		}
	}

	/** The reflection is left when text below it would join what is above */
	const dropUnused = () => {
		if (unused && !needsBreak(doc, unused.to)) {
			edits.push(unused);
		}
	};

	if (!resume) {
		const { markerEnd, space, textFrom } = bullet;
		edits.push({
			from: line.from + markerEnd,
			to: line.from + textFrom,
			insert: `${space}[ ] ${time} `,
		});
		dropUnused();
		const changes = ChangeSet.of(edits, doc.length);
		return {
			changes,
			caret: null,
			running: changes.mapPos(line.from, -1),
			parent: parent && changes.mapPos(doc.line(parent.first).from, -1),
		};
	}

	let moved: Edit | null = null;
	if (range) {
		moved = rangeChild(note, lines, item, range);
		edits.push(openLine(doc, item, bullet), moved);
	} else if (!bullet.token && bullet.box !== " ") {
		edits.push(openLine(doc, item, bullet));
	}

	const end = doc.line(item.last).to;
	const child = `\n${childIndent(note, item, children.at(-1))}- [ ] ${time} `;
	const insert = `${child}${needsBreak(doc, end) ? "\n" : ""}`;
	// An unused reflection at the end of the subtree gives its line to the new child.
	const replaced = unused?.to === end ? unused : null;
	const from = replaced?.from ?? end;
	edits.push({ from, to: end, insert });
	if (!replaced) {
		dropUnused();
	}

	const changes = ChangeSet.of(edits, doc.length);
	const before = moved?.from === from ? (moved.insert?.length ?? 0) : 0;
	const caret = changes.mapPos(from, -1) + before + child.length;
	return { changes, caret, running: caret, parent: changes.mapPos(line.from, -1) };
}
