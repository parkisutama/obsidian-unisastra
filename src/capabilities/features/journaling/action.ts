// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { isolateHistory } from "@codemirror/commands";
import { Transaction, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import type { JournalRejection, JournalTime } from "@/cm6/journal-entry";
import type UnisastraCore from "@/lib";

export const REFUSALS: Record<JournalRejection | "paragraph", string> = {
	paragraph: "Choose an empty line to add a journal entry.",
	code: "Journal actions are unavailable inside a code block.",
	frontmatter: "Journal actions are unavailable inside frontmatter.",
	ambiguous: "The list structure here is ambiguous. Fix its indentation first.",
	"not-in-entry": "Place the cursor in a timed journal entry.",
	"spans-entries": "Select text within one journal entry.",
};

/** Journal commands have no button, so they work with both toolbar surfaces off */
export function journalTarget(tm: UnisastraCore, view: EditorView): ToolbarTarget {
	return tm.toolbar.target(view, { requireSurface: false });
}

export function journalIssue(target: ToolbarTarget, view: EditorView): string | null {
	const policy = target.policy();
	if (!policy.enabled) {
		return "Journal actions are disabled in this editor.";
	}
	if (!policy.current) {
		return "The editor changed or cannot be edited. Try again.";
	}
	if (policy.hemingway) {
		return "Journal actions are unavailable while Hemingway mode is active.";
	}
	if (target.state.selection.ranges.length !== 1) {
		return "Multiple selections are not supported by journal actions.";
	}
	if (view.composing || view.compositionStarted) {
		return "Finish composing text first.";
	}
	return null;
}

export function focusIssue(target: ToolbarTarget, from: number, to: number): string | null {
	const visible = target.policy().visible;
	return visible && (from < visible.from || to > visible.to)
		? "The entry is outside the focused outline."
		: null;
}

export function formatTime({ hour, minute }: JournalTime): string {
	return [hour, minute].map((part) => String(part).padStart(2, "0")).join(":");
}

/** One transaction, one undo step, never merged with the typing around it */
export function dispatchJournalEdit(target: ToolbarTarget, spec: TransactionSpec): void {
	target.dispatch({
		...spec,
		annotations: [Transaction.userEvent.of("input.journal"), isolateHistory.of("full")],
	});
}
