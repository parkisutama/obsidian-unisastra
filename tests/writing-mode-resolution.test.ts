// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { expect, it, vi } from "vitest";
import type { WritingModeTarget } from "@/capabilities/features/writing-modes/context";
import { WritingModeSessions } from "@/capabilities/features/writing-modes/sessions";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";

function fixture() {
	const settings = structuredClone(DEFAULT_SETTINGS);
	let generation = 0;
	const active = new Map<object, WritingModeTarget>();
	const apply = vi.fn();
	const sessions = new WritingModeSessions(
		() => settings,
		(t) => active.get(t.leaf) === t,
		apply,
	);
	function open(path: string, leaf: object = {}) {
		const t = { leaf, file: { path }, generation: ++generation } as WritingModeTarget;
		active.set(leaf, t);
		sessions.reconcile([...active.values()]);
		return t;
	}
	return { sessions, settings, open, apply };
}

it("keeps recipes local and snapshots both effects and manual state", () => {
	const { open, settings, sessions, apply } = fixture();
	const a = open("A.md"),
		b = open("A.md");
	sessions.select(a, "writing");
	const recipe = structuredClone(settings.writingMode.presets.writing);
	settings.writingMode.presets.writing.dimming = !recipe.dimming;
	expect(apply).toHaveBeenLastCalledWith(a, recipe);
	expect(sessions.current(b)).toBe("none");
	sessions.select(a, "none");
	expect(apply).toHaveBeenLastCalledWith(a, recipe);
	expect(sessions.current(a)).toBe("none");
	expect(settings.writingMode.activeMode).toBe("none");
});
it("ignores late detections after manual override and after A B A", async () => {
	const { open, sessions } = fixture();
	let resolve!: (v: "idea") => void;
	sessions.setDetector(
		() =>
			new Promise((r) => {
				resolve = r;
			}),
	);
	const a = open("A.md");
	const stale = resolve;
	open("B.md", a.leaf);
	const again = open("A.md", a.leaf);
	stale("idea");
	await Promise.resolve();
	expect(sessions.current(again)).toBe("none");
	sessions.select(again, "editing");
	resolve("idea");
	await Promise.resolve();
	expect(sessions.current(again)).toBe("editing");
});
it("restores the original baseline after consecutive daily notes and honors saved choices", async () => {
	const { open, sessions, settings } = fixture();
	settings.writingMode.rememberNotes = true;
	settings.writingMode.noteModes = { "daily3.md": "editing" };
	sessions.setDetector(async (t) => (t.file.path.startsWith("daily") ? "idea" : null));
	const a = open("draft.md");
	sessions.select(a, "writing");
	const b = open("daily1.md", a.leaf);
	await Promise.resolve();
	expect(sessions.current(b)).toBe("idea");
	const c = open("daily2.md", a.leaf);
	await Promise.resolve();
	expect(sessions.current(c)).toBe("idea");
	const d = open("other.md", a.leaf);
	await Promise.resolve();
	expect(sessions.current(d)).toBe("writing");
	const e = open("daily3.md", a.leaf);
	await Promise.resolve();
	expect(sessions.current(e)).toBe("editing");
});

it("ignores a saved mode this version does not know", () => {
	const { open, sessions, settings, apply } = fixture();
	settings.writingMode.rememberNotes = true;
	settings.writingMode.noteModes = { "a.md": "future-mode", "b.md": "toString" } as never;
	for (const path of ["a.md", "b.md"]) expect(sessions.current(open(path))).toBe("none");
	expect(apply).not.toHaveBeenCalled();
});
it("ends a manual override with the daily or saved note it was made on", async () => {
	const { open, sessions, settings } = fixture();
	settings.writingMode.rememberNotes = true;
	settings.writingMode.noteModes = { "saved.md": "idea" };
	sessions.setDetector(async (t) => (t.file.path.startsWith("daily") ? "idea" : null));
	const draft = open("draft.md");
	sessions.select(draft, "writing");
	for (const path of ["daily.md", "saved.md"]) {
		const note = open(path, draft.leaf);
		await Promise.resolve();
		expect(sessions.current(note)).toBe("idea");
		sessions.select(note, "editing");
		sessions.select(note, "normal");
		expect(sessions.current(note)).toBe("normal");
		const next = open("other.md", draft.leaf);
		await Promise.resolve();
		expect(sessions.current(next)).toBe("writing");
	}
});
it("changes one effect of an applied recipe without touching the recipe or another editor", () => {
	const { open, sessions, settings, apply } = fixture();
	const a = open("a.md"),
		b = open("a.md");
	expect(sessions.setEffect(a, "hemingwayMode", null)).toBe(false);
	sessions.select(a, "idea");
	sessions.select(b, "idea");
	const recipe = structuredClone(settings.writingMode.presets.idea);
	expect(sessions.setEffect(a, "hemingwayMode", null)).toBe(true);
	expect(apply).toHaveBeenLastCalledWith(a, { ...recipe, hemingwayMode: false });
	expect(sessions.effects(b)).toEqual(recipe);
	expect(settings.writingMode.presets.idea).toEqual(recipe);
	const next = open("b.md", a.leaf);
	expect(sessions.effects(next)?.hemingwayMode).toBe(false);
});
