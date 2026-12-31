// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { WritingModeTarget } from "@/capabilities/features/writing-modes/context";
import type { JournalingSettings, UnisastraSettings, WritingMode } from "@/capabilities/settings";
import type { LocalDate } from "./daily-path";
import { customSource, type DailySource, resolveDate, resolvePath, type SourceId } from "./resolve";

export interface ExternalDailySources {
	core: DailySource;
	navigator: DailySource;
}

export const SOURCE_NAMES: Record<SourceId, string> = {
	custom: "Custom",
	core: "Daily notes (core)",
	navigator: "Notebook Navigator",
	unimian: "Unimian",
};

/** Automatic leaves Custom out: its default folder would conflict with the other two. */
export function dailySources(
	{ source, folder, pattern }: JournalingSettings,
	{ core, navigator }: ExternalDailySources,
): DailySource[] {
	const external = [core, navigator];
	return source === "auto" ? external : [customSource(folder, pattern), ...external];
}

/** Judges a note by its path alone and never touches the vault. */
export function dailyNoteDetector(
	settings: () => UnisastraSettings,
	external: ExternalDailySources,
) {
	return async (target: WritingModeTarget): Promise<WritingMode | null> => {
		const { journaling } = settings();
		if (!journaling.autoDetect) return null;
		const sources = dailySources(journaling, external);
		const identity = resolvePath(journaling.source, sources, target.file.path);
		return identity.status === "match" ? "journaling" : null;
	};
}

export function localDateOf(date: Date): LocalDate {
	return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

export function previewDailyPath(
	journaling: JournalingSettings,
	date: LocalDate,
	external: ExternalDailySources,
): { ok: true; path: string } | { ok: false; reason: string } {
	const sources = dailySources(journaling, external);
	const destination = resolveDate(journaling.source, sources, date);
	if (destination.status === "match") return { ok: true, path: destination.path };
	if (destination.status === "ambiguous") {
		const names = destination.candidates.map(({ source }) => SOURCE_NAMES[source]).join(" and ");
		const paths = destination.candidates.map(({ path }) => path).join(" and ");
		return { ok: false, reason: `${names} disagree: ${paths}. Choose one source` };
	}
	return { ok: false, reason: destination.status === "none" ? "" : destination.reason };
}
