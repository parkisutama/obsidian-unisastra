// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Platform } from "obsidian";
import type { WritingModeTarget } from "@/capabilities/features/writing-modes/context";
import { effectiveSettings, isOptedOut } from "@/capabilities/features/writing-modes/effects";
import type { AutoTimeAllowed } from "@/cm6/journal-auto-time";
import type { TickAllowed } from "@/cm6/journal-tick";
import type UnisastraCore from "@/lib";
import { localDateOf, previewDailyPath } from "./activation";

/** The active editor, when it is today's journal note and the plugin may write there */
function activeToday(tm: UnisastraCore, date: Date): WritingModeTarget | null {
	const target = tm.writingModeContext.captureActive();
	if (
		!target ||
		!tm.settings.general.isPluginActivated ||
		!tm.toolbar.platformAllowed() ||
		isOptedOut(tm, target.file) ||
		effectiveSettings(tm, target.cm).hemingwayMode.isHemingwayModeEnabled
	) {
		return null;
	}
	const today = previewDailyPath(tm.settings.journaling, localDateOf(date), tm.dailySources);
	return today.ok && today.path === target.file.path ? target : null;
}

/**
 * Only the active editor on today's journal note. An edit mirrored into another pane must not
 * be filled in there, or the panes would differ whenever the writing pane left the tick bare.
 */
export function journalTickAllowed(tm: UnisastraCore): TickAllowed {
	return (state, date) => activeToday(tm, date)?.cm.state === state;
}

/** As above, and only in Journaling mode on a platform the setting covers */
export function journalAutoTimeAllowed(tm: UnisastraCore): AutoTimeAllowed {
	return (state, date) => {
		const { autoTime } = tm.settings.journaling;
		if (autoTime === "off" || (autoTime === "desktop" && Platform.isMobile)) {
			return null;
		}
		const target = activeToday(tm, date);
		return target?.cm.state === state && tm.writingModes.current(target) === "journaling"
			? target.file.path
			: null;
	};
}
