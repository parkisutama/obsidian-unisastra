// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorState } from "@codemirror/state";
import { effectiveSettings, isOptedOut } from "@/capabilities/features/writing-modes/effects";
import type { TickAllowed } from "@/cm6/journal-tick";
import type UnisastraCore from "@/lib";
import { localDateOf, previewDailyPath } from "./activation";

/**
 * Only the active editor on today's journal note. An edit mirrored into another pane must not
 * be filled in there, or the panes would differ whenever the writing pane left the tick bare.
 */
export function journalTickAllowed(tm: UnisastraCore): TickAllowed {
	return (state: EditorState, date: Date) => {
		const target = tm.writingModeContext.captureActive();
		if (
			!target ||
			target.cm.state !== state ||
			!tm.settings.general.isPluginActivated ||
			!tm.toolbar.platformAllowed() ||
			isOptedOut(tm, target.file) ||
			effectiveSettings(tm, target.cm).hemingwayMode.isHemingwayModeEnabled
		) {
			return false;
		}
		const today = previewDailyPath(tm.settings.journaling, localDateOf(date), tm.dailySources);
		return today.ok && today.path === target.file.path;
	};
}
