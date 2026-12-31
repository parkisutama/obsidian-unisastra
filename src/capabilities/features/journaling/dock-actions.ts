// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { OptionalActions } from "@/capabilities/features/toolbar/controller";
import type { WritingModeTarget } from "@/capabilities/features/writing-modes/context";
import type UnisastraCore from "@/lib";
import { setJournalDuration } from "./duration";
import { newJournalEntry } from "./new-entry";
import { openTodayJournal } from "./open-today";

export function journalDockActions(tm: UnisastraCore): OptionalActions {
	return {
		"new-journal-entry": {
			icon: "plus",
			label: "New entry",
			run: (target: WritingModeTarget) => newJournalEntry(tm, target.cm),
		},
		"set-journal-duration": {
			icon: "clock",
			label: "Set duration",
			run: (target: WritingModeTarget) => {
				setJournalDuration(tm, target.cm).catch((error: unknown) => {
					console.error("Unisastra: journal duration failed.", error);
				});
			},
		},
		"open-journal-today": {
			icon: "calendar-days",
			label: "Open today",
			run: () => {
				void openTodayJournal(tm);
			},
		},
	};
}
