// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { isolateHistory } from "@codemirror/commands";
import { EditorState, type Extension, findClusterBreak, Transaction } from "@codemirror/state";
import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { scanJournalLines } from "./journal-entry";

/** The note's path when the editor in this state may get an automatic time on `date` */
export type AutoTimeAllowed = (state: EditorState, date: Date) => string | null;

/** A top-level or nested marker, maybe with an empty checkbox, and nothing typed yet */
const EMPTY_RE = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[ \][ \t]+)?$/;
/** Letters, opening quotes and parentheses, and emoji. Digits and Markdown syntax never match. */
const TRIGGER_RE = /^[\p{L}\p{Pi}\p{Extended_Pictographic}\p{Regional_Indicator}"'(„‚]/u;
/** What auto pair brackets inserts for one keystroke, leaving the caret in between */
const PAIRS = new Set(["()", '""', "''", "“”", "‘’", "«»"]);
/** CodeMirror still reports changes as composed for 50 ms after a composition ends */
const SETTLE_MS = 60;

/**
 * Where `tr` types the first text of an empty bullet, or null. Only the line is read here, so
 * ordinary typing costs nothing; the list structure is checked later.
 */
function firstTyped(tr: Transaction): number | null {
	if (
		!(tr.docChanged && tr.isUserEvent("input.type")) ||
		tr.annotation(Transaction.remote) ||
		tr.startState.selection.ranges.length !== 1
	) {
		return null;
	}
	const composed = tr.isUserEvent("input.type.compose");
	// Later steps of a composition continue one that was judged at its start.
	if (composed && !tr.isUserEvent("input.type.compose.start")) {
		return null;
	}
	let count = 0;
	let at = 0;
	let end = 0;
	let text = "";
	tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
		count++;
		at = fromA;
		end = toA;
		text = inserted.toString();
	});
	if (count !== 1 || at !== end || !text) {
		return null;
	}
	const line = tr.startState.doc.lineAt(at);
	if (at !== line.to || !EMPTY_RE.test(line.text)) {
		return null;
	}
	if (composed) {
		return at;
	}
	const paired = PAIRS.has(text) && tr.newSelection.main.head === at + 1;
	const single = paired || findClusterBreak(text, 0) === text.length;
	return single && TRIGGER_RE.test(text) ? at : null;
}

/** Whether the line is a top-level list item the scanner is sure about */
function topLevel({ doc, tabSize }: EditorState, number: number): boolean {
	const { lines } = scanJournalLines(doc, tabSize);
	const { item, code, front, ambiguous } = lines[number];
	// Unclosed frontmatter reads as ordinary lines.
	if (/^---[ \t]*$/.test(doc.line(1).text) && !lines[1].front) {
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

/**
 * Puts the current time in front of the first text typed into an empty bullet. It is written
 * after the keystroke, as its own transaction, so that one undo removes only the time.
 */
export class JournalAutoTime {
	/** Where the typed text begins, waiting for its time */
	private pending: { at: number; path: string; composed: boolean } | null = null;
	/** Start of the line last given a time: undoing or deleting it there is the writer's choice */
	private stamped: number | null = null;
	private timer: number | null = null;
	private context: EventTarget | null = null;
	private destroyed = false;

	constructor(
		private readonly view: EditorView,
		private readonly allowed: AutoTimeAllowed,
		private readonly now: () => Date = () => new Date(),
	) {}

	update({ transactions }: Pick<ViewUpdate, "transactions">): void {
		try {
			for (const tr of transactions) {
				this.read(tr);
			}
			if (this.pending && !this.view.compositionStarted) {
				if (this.pending.composed) {
					this.settle();
				} else {
					queueMicrotask(() => this.flush());
				}
			}
		} catch (error) {
			this.fail(error);
		}
	}

	compositionEnded(): void {
		if (this.pending) {
			this.settle();
		}
	}

	destroy(): void {
		this.destroyed = true;
		this.pending = null;
		this.clearTimer();
		this.context?.removeEventListener("compositionend", this.onContextEnd);
	}

	private read(tr: Transaction): void {
		if (tr.docChanged) {
			// Anything but the writer's own typing means the note is no longer what was judged.
			const typing = tr.isUserEvent("input.type") && !tr.annotation(Transaction.remote);
			if (this.pending) {
				this.pending = typing
					? { ...this.pending, at: tr.changes.mapPos(this.pending.at, -1) }
					: null;
			}
			if (this.stamped !== null) {
				this.stamped = tr.isUserEvent("set") ? null : tr.changes.mapPos(this.stamped, -1);
			}
		}
		const { doc, selection } = tr.state;
		if (this.stamped !== null && doc.lineAt(selection.main.head).from !== this.stamped) {
			this.stamped = null;
		}
		if (tr.isUserEvent("input.type.compose")) {
			this.listenToEditContext();
		}
		const at = firstTyped(tr);
		if (at === null || tr.startState.doc.lineAt(at).from === this.stamped) {
			return;
		}
		// The view already holds the new state here.
		const path = this.allowed(this.view.state, this.now());
		if (path !== null) {
			this.pending = { at, path, composed: tr.isUserEvent("input.type.compose") };
		}
	}

	// Android edits through an EditContext, which fires composition events on itself only.
	private listenToEditContext(): void {
		const { editContext } = this.view.contentDOM as { editContext?: EventTarget | null };
		if (editContext && editContext !== this.context) {
			this.context?.removeEventListener("compositionend", this.onContextEnd);
			editContext.addEventListener("compositionend", this.onContextEnd);
			this.context = editContext;
		}
	}

	private readonly onContextEnd = () => this.compositionEnded();

	private settle(): void {
		this.clearTimer();
		const owner = this.view.dom.ownerDocument.defaultView;
		this.timer = owner?.setTimeout(() => this.flush(), SETTLE_MS) ?? null;
	}

	private clearTimer(): void {
		if (this.timer !== null) {
			this.view.dom.ownerDocument.defaultView?.clearTimeout(this.timer);
			this.timer = null;
		}
	}

	private flush(): void {
		const pending = this.pending;
		// A composition still open keeps the time waiting for its end.
		if (!pending || this.destroyed || this.view.composing || this.view.compositionStarted) {
			return;
		}
		this.pending = null;
		try {
			const { state } = this.view;
			const date = this.now();
			if (!this.view.dom.isConnected || state.selection.ranges.length !== 1) {
				return;
			}
			const line = state.doc.lineAt(pending.at);
			const column = pending.at - line.from;
			if (
				!(EMPTY_RE.test(line.text.slice(0, column)) && TRIGGER_RE.test(line.text.slice(column))) ||
				this.allowed(state, date) !== pending.path ||
				!topLevel(state, line.number)
			) {
				return;
			}
			const time = [date.getHours(), date.getMinutes()]
				.map((part) => String(part).padStart(2, "0"))
				.join(":");
			this.stamped = line.from;
			this.view.dispatch({
				changes: { from: pending.at, insert: `${time} ` },
				annotations: [Transaction.userEvent.of("input.journal"), isolateHistory.of("full")],
			});
		} catch (error) {
			this.fail(error);
		}
	}

	private fail(error: unknown): void {
		this.pending = null;
		console.error("Unisastra: failed to add the time.", error);
	}
}

export function createJournalAutoTimeExtension(
	allowed: AutoTimeAllowed,
	now: () => Date = () => new Date(),
): Extension {
	return [
		// History would join the first letter to the space before it, and the second undo would
		// then take the bullet too.
		EditorState.transactionExtender.of((tr) => {
			try {
				return firstTyped(tr) !== null && allowed(tr.startState, now()) !== null
					? { annotations: isolateHistory.of("before") }
					: null;
			} catch (error) {
				console.error("Unisastra: failed to add the time.", error);
				return null;
			}
		}),
		ViewPlugin.define((view) => new JournalAutoTime(view, allowed, now), {
			eventObservers: {
				compositionend() {
					this.compositionEnded();
				},
			},
		}),
	];
}
