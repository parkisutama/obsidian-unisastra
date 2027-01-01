// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import type UnisastraCore from "@/lib";
import { localDateOf, previewDailyPath } from "./activation";
import { startActivity } from "./flow";
import { openTodayJournal } from "./open-today";

export type JournalAction = (tm: UnisastraCore, view: EditorView) => void | Promise<void>;

interface State {
	unload: AbortSignal;
	busy: boolean;
}

const states = new WeakMap<UnisastraCore, State>();

function stateOf(tm: UnisastraCore): State {
	let state = states.get(tm);
	if (!state) {
		const unload = new AbortController();
		tm.plugin.register(() => unload.abort());
		state = { unload: unload.signal, busy: false };
		states.set(tm, state);
	}
	return state;
}

function showsToday(tm: UnisastraCore, view: EditorView): boolean {
	const today = previewDailyPath(tm.settings.journaling, localDateOf(new Date()), tm.dailySources);
	return today.ok && tm.writingModeContext.capture(view)?.file.path === today.path;
}

async function openToday(tm: UnisastraCore, unload: AbortSignal): Promise<EditorView | null> {
	// A note that was not opened has already been explained.
	if (!(await openTodayJournal(tm)) || unload.aborted) {
		return null;
	}
	// Opening has loaded the pane, so an editor that is not there now is not coming.
	const view = tm.writingModeContext.captureActive()?.cm;
	if (view && showsToday(tm, view)) {
		return view;
	}
	new Notice("Open today's journal in editing view, then try again.");
	return null;
}

/**
 * Runs a journal action on today's note: in `editor` (the clicked or active one) when it
 * shows that note, otherwise after opening it. A call made while one is running is dropped.
 */
export async function runOnToday(
	tm: UnisastraCore,
	action: JournalAction,
	editor = tm.writingModeContext.captureActive()?.cm,
): Promise<void> {
	const state = stateOf(tm);
	if (state.busy || state.unload.aborted) {
		return;
	}
	state.busy = true;
	try {
		if (editor && showsToday(tm, editor)) {
			await action(tm, editor);
			return;
		}
		const view = await openToday(tm, state.unload);
		if (view) {
			// The caret of a note just opened is wherever it was left, not a choice of task.
			await (action === startActivity
				? startActivity(tm, view, undefined, false)
				: action(tm, view));
		}
	} catch (error) {
		console.error("Unisastra: journal action failed.", error);
	} finally {
		state.busy = false;
	}
}
