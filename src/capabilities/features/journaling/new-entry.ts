// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import { resolveInsertion } from "@/cm6/journal-entry";
import type UnisastraCore from "@/lib";
import {
	dispatchJournalEdit,
	focusIssue,
	formatTime,
	journalIssue,
	journalTarget,
	REFUSALS,
} from "./action";

const LIST_ITEM_RE = /^[ \t]*(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/;

/** Text right below the new bullet would be read as its continuation */
export function needsBreak(doc: Text, pos: number): boolean {
	const line = doc.lineAt(pos);
	if (line.number === doc.lines) {
		return false;
	}
	const next = doc.line(line.number + 1).text;
	return next.trim() !== "" && !LIST_ITEM_RE.test(next);
}

function insertEntry(target: ToolbarTarget, now: Date): string | null {
	const { doc, selection, tabSize } = target.state;
	const at = resolveInsertion(doc, selection.main.head, tabSize);
	if (!at.ok) {
		return REFUSALS[at.reason];
	}

	const bullet = `- ${formatTime({ hour: now.getHours(), minute: now.getMinutes() })} `;
	const after = at.kind === "after";
	const from = after ? at.pos : at.from;
	const to = after ? at.pos : at.to;
	const lead = after ? "\n" : "";
	const tail = !after && needsBreak(doc, to) ? "\n" : "";

	const issue = focusIssue(target, from, to);
	if (issue) {
		return issue;
	}
	dispatchJournalEdit(target, {
		changes: { from, to, insert: `${lead}${bullet}${tail}` },
		selection: { anchor: from + lead.length + bullet.length },
		scrollIntoView: true,
	});
	return null;
}

export function newJournalEntry(
	tm: UnisastraCore,
	view: EditorView,
	now: () => Date = () => new Date(),
): void {
	const target = journalTarget(tm, view);
	const issue = journalIssue(target, view) ?? insertEntry(target, now());
	if (issue) {
		new Notice(issue);
	} else {
		view.focus();
	}
}
