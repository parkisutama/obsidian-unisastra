// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorState, Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { GuidedControl, GuidedView } from "@/capabilities/features/toolbar/surface";
import { readJournalDay } from "@/cm6/journal-day";
import type UnisastraCore from "@/lib";
import { localDateOf, previewDailyPath } from "./activation";
import { finishActivity, logFinished, startActivity } from "./flow";
import { runOnToday } from "./route";

const ACTIONS = { start: startActivity, finish: finishActivity, log: logFinished };

const IDLE: GuidedView = {
	primary: { id: "start", icon: "play", label: "Start" },
	secondary: { id: "log", icon: "history", label: "Just finished" },
	ticking: false,
};

interface Running {
	/** Minutes after midnight */
	start: number;
	/** Minutes in all sessions of the task; null when this is the only one */
	total: number | null;
}

// Renders follow every cursor move; the whole note is only reread when the answer can differ.
const days = new WeakMap<Text, { minute: number; running: Running | null; tabSize: number }>();

function runningIn({ doc, tabSize }: EditorState, minute: number): Running | null {
	const cached = days.get(doc);
	if (cached?.minute === minute && cached.tabSize === tabSize) {
		return cached.running;
	}
	const now = { hour: Math.floor(minute / 60), minute: minute % 60 };
	const result = readJournalDay(doc, now, tabSize);
	const time = result.ok ? result.day.running?.time.start : undefined;
	const running =
		result.ok && time
			? { start: time.hour * 60 + time.minute, total: result.day.runningTotal }
			: null;
	days.set(doc, { minute, running, tabSize });
	return running;
}

function formatElapsed(minutes: number): string {
	const hours = Math.floor(minutes / 60);
	return hours ? `${hours} h ${String(minutes % 60).padStart(2, "0")} min` : `${minutes} min`;
}

/** An editor showing today's note, preferring the dock's own */
function todayState(tm: UnisastraCore, editor: EditorView, date: Date): EditorState | null {
	const today = previewDailyPath(tm.settings.journaling, localDateOf(date), tm.dailySources);
	if (!today.ok) {
		return null;
	}
	const context = tm.writingModeContext;
	if (context.capture(editor)?.file.path === today.path) {
		return editor.state;
	}
	return context.targets().find(({ file }) => file.path === today.path)?.cm.state ?? null;
}

export function journalGuidedControl(tm: UnisastraCore): GuidedControl {
	return {
		view: (mode, editor) => {
			if (mode !== "journaling") {
				return null;
			}
			const date = new Date();
			const minute = date.getHours() * 60 + date.getMinutes();
			const state = todayState(tm, editor, date);
			const running = state ? runningIn(state, minute) : null;
			if (!running) {
				return IDLE;
			}
			const { start, total } = running;
			const all = total === null ? "" : ` (${formatElapsed(total)} total)`;
			const label = `Finish · ${formatElapsed(minute - start)}${all}`;
			return {
				primary: { id: "finish", icon: "square", label },
				secondary: null,
				ticking: true,
			};
		},
		run: (id, editor) => {
			void runOnToday(tm, ACTIONS[id as keyof typeof ACTIONS], editor);
		},
	};
}
