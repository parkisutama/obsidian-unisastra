// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { compileDailyPattern, isValidDate, type LocalDate } from "./daily-path";

export type SourceId = "custom" | "core" | "navigator" | "unimian";
export type SourceChoice = "custom" | "core" | "navigator" | "auto";
/** One provider reports the daily path of a date, or why it cannot. */
export interface DailySource {
	readonly id: SourceId;
	/** null when the source is usable, otherwise a short reason */
	unavailable(): string | null;
	match(path: string): LocalDate | null;
	pathFor(date: LocalDate): string;
}
export type Identity =
	| { status: "match"; date: LocalDate; path: string; sources: SourceId[] }
	| { status: "none" }
	| { status: "ambiguous"; reason: string; candidates: { source: SourceId; path: string }[] }
	| { status: "unavailable"; reason: string };
export type Destination = Identity; // same shape; "none" is never returned by resolveDate

type Sources = readonly DailySource[];
type Attempt<T> = { ok: true; value: T } | { ok: false; reason: string };
type Entry<T> = { source: DailySource; value: T };

const fail = (reason: string): Identity => ({ status: "unavailable", reason });
const reject = (reason: string): never => {
	throw new Error(reason);
};
const joined = (reasons: readonly string[]) => reasons.join("; ") || "no daily note sources";
const key = (date: LocalDate): string => `${date.year}-${date.month}-${date.day}`;

function attempt<T>(run: () => T): Attempt<T> {
	try {
		return { ok: true, value: run() };
	} catch (error) {
		const message = error instanceof Error && error.message !== "" ? error.message : String(error);
		return { ok: false, reason: message };
	}
}

function evaluate<T>(sources: Sources, read: (source: DailySource) => T) {
	const entries: Entry<T>[] = [];
	const reasons: string[] = [];
	for (const source of sources) {
		const blocked = attempt(() => source.unavailable());
		const reason = blocked.ok ? blocked.value : blocked.reason;
		if (reason !== null) reasons.push(`${source.id}: ${reason}`);
		else {
			const result = attempt(() => read(source));
			if (result.ok) entries.push({ source, value: result.value });
			else reasons.push(`${source.id}: ${result.reason}`);
		}
	}
	return { entries, reasons };
}

function explicit(choice: Exclude<SourceChoice, "auto">, sources: Sources) {
	const source = sources.find((item) => item.id === choice);
	if (source === undefined) return { ok: false as const, reason: `source "${choice}" is missing` };
	const checked = attempt(() => source.unavailable());
	if (!checked.ok) return { ok: false as const, reason: `"${choice}" failed: ${checked.reason}` };
	if (checked.value === null) return { ok: true as const, source };
	return { ok: false as const, reason: `source "${choice}" unavailable: ${checked.value}` };
}

export function customSource(folder: string, pattern: string): DailySource {
	const compiled = compileDailyPattern(folder, pattern);
	return {
		id: "custom",
		unavailable: () => (compiled.ok ? null : compiled.reason),
		match: (path) => (compiled.ok ? compiled.pattern.match(path) : null),
		pathFor: (date) => (compiled.ok ? compiled.pattern.format(date) : reject(compiled.reason)),
	};
}

export function resolvePath(choice: SourceChoice, sources: Sources, path: string): Identity {
	if (choice !== "auto") {
		const selected = explicit(choice, sources);
		if (!selected.ok) return fail(selected.reason);
		const matched = attempt(() => selected.source.match(path));
		if (!matched.ok) return fail(`source "${choice}" failed: ${matched.reason}`);
		if (matched.value === null) return { status: "none" };
		return { status: "match", date: matched.value, path, sources: [choice] };
	}
	const { entries, reasons } = evaluate(sources, (source) => source.match(path));
	if (entries.length === 0) return fail(joined(reasons));
	const matched = entries.flatMap((entry) =>
		entry.value === null ? [] : [{ source: entry.source, date: entry.value }],
	);
	if (matched.length === 0) return { status: "none" };
	const date = matched[0].date;
	if (!matched.every((item) => key(item.date) === key(date))) {
		const candidates = matched.map((item) => ({ source: item.source.id, path }));
		return { status: "ambiguous", reason: `sources disagree on the date of "${path}"`, candidates };
	}
	const candidates: { source: SourceId; path: string }[] = [];
	for (const entry of entries) {
		const result = matched.some((item) => item.source === entry.source)
			? { ok: true as const, value: path }
			: attempt(() => entry.source.pathFor(date));
		if (result.ok) candidates.push({ source: entry.source.id, path: result.value });
		else reasons.push(`${entry.source.id}: ${result.reason}`);
	}
	const differs = candidates.some((candidate) => candidate.path !== path);
	if (differs) return { status: "ambiguous", reason: "sources disagree on path", candidates };
	return { status: "match", date, path, sources: candidates.map((candidate) => candidate.source) };
}

export function resolveDate(choice: SourceChoice, sources: Sources, date: LocalDate): Destination {
	if (!isValidDate(date)) return fail("invalid calendar date");
	if (choice !== "auto") {
		const selected = explicit(choice, sources);
		if (!selected.ok) return fail(selected.reason);
		const result = attempt(() => selected.source.pathFor(date));
		if (!result.ok) return fail(`source "${choice}" failed: ${result.reason}`);
		return { status: "match", date, path: result.value, sources: [choice] };
	}
	const { entries, reasons } = evaluate(sources, (source) => source.pathFor(date));
	if (entries.length === 0) return fail(joined(reasons));
	const path = entries[0].value;
	if (entries.every((entry) => entry.value === path)) {
		return { status: "match", date, path, sources: entries.map((entry) => entry.source.id) };
	}
	const candidates = entries.map((entry) => ({ source: entry.source.id, path: entry.value }));
	return { status: "ambiguous", reason: "sources disagree on the destination path", candidates };
}
