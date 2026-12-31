// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorView } from "@codemirror/view";
import type { Editor } from "obsidian";
import { AbstractCommand } from "@/capabilities/base/abstract-command";
import { setJournalDuration } from "@/capabilities/features/journaling/duration";
import {
	finishActivity,
	logFinished,
	startActivity,
} from "@/capabilities/features/journaling/flow";
import { newJournalEntry } from "@/capabilities/features/journaling/new-entry";
import { openTodayJournal } from "@/capabilities/features/journaling/open-today";
import { runOnToday } from "@/capabilities/features/journaling/route";
import type UnisastraCore from "@/lib";

type JournalRun = (tm: UnisastraCore, view: EditorView) => void;

export class JournalCommand extends AbstractCommand {
	constructor(
		tm: UnisastraCore,
		readonly commandKey: string,
		readonly commandTitle: string,
		private readonly run: JournalRun,
	) {
		super(tm);
	}

	protected override registerCommand(): void {
		this.tm.plugin.addCommand({
			id: this.commandKey,
			name: this.commandTitle,
			editorCheckCallback: (checking: boolean, editor: Editor): boolean => {
				const cm = (editor as unknown as { cm?: EditorView }).cm;
				if (!(cm && this.tm.toolbar.platformAllowed())) {
					return false;
				}
				if (!checking) {
					this.run(this.tm, cm);
				}
				return true;
			},
		});
	}
}

/** Finds its own note, so unlike the commands above it needs no editor */
class NavigatingCommand extends AbstractCommand {
	constructor(
		tm: UnisastraCore,
		readonly commandKey: string,
		readonly commandTitle: string,
		private readonly run: (tm: UnisastraCore) => Promise<unknown>,
	) {
		super(tm);
	}

	protected override registerCommand(): void {
		this.tm.plugin.addCommand({
			id: this.commandKey,
			name: this.commandTitle,
			checkCallback: (checking: boolean): boolean => {
				if (!this.tm.toolbar.platformAllowed()) {
					return false;
				}
				if (!checking) {
					// Never rejects: it reports its own failures.
					void this.run(this.tm);
				}
				return true;
			},
		});
	}
}

export function journalCommands(tm: UnisastraCore): AbstractCommand[] {
	const duration: JournalRun = (core, view) => {
		setJournalDuration(core, view).catch((error: unknown) => {
			console.error("Unisastra: journal duration failed.", error);
		});
	};
	return [
		new JournalCommand(tm, "new-journal-entry", "New journal entry", newJournalEntry),
		new JournalCommand(tm, "set-journal-duration", "Set entry duration", duration),
		new NavigatingCommand(tm, "open-journal-today", "Open today's journal", openTodayJournal),
		new NavigatingCommand(tm, "start-journal-activity", "Start journal activity", (core) =>
			runOnToday(core, startActivity),
		),
		new NavigatingCommand(tm, "finish-journal-activity", "Finish journal activity", (core) =>
			runOnToday(core, finishActivity),
		),
		new NavigatingCommand(tm, "log-finished-activity", "Log finished activity", (core) =>
			runOnToday(core, logFinished),
		),
	];
}
