// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorView } from "@codemirror/view";
import type { Editor } from "obsidian";
import { AbstractCommand } from "@/capabilities/base/abstract-command";
import { setJournalDuration } from "@/capabilities/features/journaling/duration";
import { newJournalEntry } from "@/capabilities/features/journaling/new-entry";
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

export function journalCommands(tm: UnisastraCore): JournalCommand[] {
	const duration: JournalRun = (core, view) => {
		setJournalDuration(core, view).catch((error: unknown) => {
			console.error("Unisastra: journal duration failed.", error);
		});
	};
	return [
		new JournalCommand(tm, "new-journal-entry", "New journal entry", newJournalEntry),
		new JournalCommand(tm, "set-journal-duration", "Set entry duration", duration),
	];
}
