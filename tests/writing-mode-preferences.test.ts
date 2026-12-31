// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { describe, expect, it, vi } from "vitest";
import type { WritingModeTarget } from "@/capabilities/features/writing-modes/context";
import { NoteModePreferences } from "@/capabilities/features/writing-modes/preferences";
import { DEFAULT_SETTINGS, type WritingMode } from "@/capabilities/settings";
import type UnisastraCore from "@/lib";

function editor(path = "Draft.md"): WritingModeTarget {
	return { file: { path } } as WritingModeTarget;
}

function fixture(noteModes: Record<string, WritingMode> = {}) {
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.writingMode.rememberNotes = true;
	settings.writingMode.noteModes = noteModes;
	const validate = vi.fn<(...args: unknown[]) => boolean>().mockReturnValue(true);
	const saveNoteModes = vi.fn(async (next: Record<string, WritingMode>) => {
		settings.writingMode.noteModes = structuredClone(next);
	});
	const preferences = new NoteModePreferences({
		settings,
		writingModeContext: { validate },
		saveNoteModes,
	} as unknown as UnisastraCore);
	return { preferences, saveNoteModes, settings, validate };
}

describe("note mode preferences", () => {
	it("remembers the last successful explicit choice across splits, including Manual", async () => {
		const { preferences, settings } = fixture({ "Other.md": "idea" });
		const first = preferences.save(editor(), "writing");
		const second = preferences.save(editor(), "none");

		await Promise.all([first, second]);
		expect(settings.writingMode.noteModes).toEqual({
			"Draft.md": "none",
			"Other.md": "idea",
		});

		const reopened = fixture(structuredClone(settings.writingMode.noteModes));
		await reopened.preferences.save(editor(), null);
		expect(reopened.settings.writingMode.noteModes).toEqual({ "Other.md": "idea" });
	});

	it("requires an active valid target and enabled remembering for explicit changes", async () => {
		const { preferences, saveNoteModes, settings, validate } = fixture({ "Draft.md": "idea" });
		const target = editor();
		validate.mockReturnValue(false);

		await expect(preferences.save(target, "writing")).rejects.toThrow();
		expect(validate).toHaveBeenCalledWith(target, { requireActive: true });

		validate.mockReturnValue(true);
		settings.writingMode.rememberNotes = false;
		await expect(preferences.save(target, null)).rejects.toThrow();
		expect(saveNoteModes).not.toHaveBeenCalled();
		expect(settings.writingMode.noteModes).toEqual({ "Draft.md": "idea" });
	});

	it("keeps the committed map when a write fails and applies subsequent changes", async () => {
		const { preferences, saveNoteModes, settings } = fixture({ "Draft.md": "idea" });
		saveNoteModes.mockRejectedValueOnce(new Error("Disk full"));

		await expect(preferences.save(editor(), "writing")).rejects.toThrow("Disk full");
		expect(settings.writingMode.noteModes).toEqual({ "Draft.md": "idea" });

		saveNoteModes.mockRejectedValueOnce(new Error("Disk full"));
		const failure = expect(preferences.save(editor(), "editing")).rejects.toThrow("Disk full");
		const success = preferences.save(editor(), "none");
		await Promise.all([failure, success]);
		expect(settings.writingMode.noteModes).toEqual({ "Draft.md": "none" });
	});

	it("checks the target again before a queued save", async () => {
		const { preferences, settings, validate } = fixture();
		const first = editor("First.md");
		const second = editor("Second.md");
		const persisted = preferences.save(first, "writing");
		const dropped = preferences.save(second, "editing");
		validate.mockImplementation((target) => target === first);

		await Promise.all([persisted, expect(dropped).rejects.toThrow()]);
		expect(settings.writingMode.noteModes).toEqual({ "First.md": "writing" });
	});

	it("moves an explicit preference when the same TFile is renamed during a save", async () => {
		const { preferences, settings } = fixture();
		const target = editor();
		const saved = preferences.save(target, "editing");
		target.file.path = "Book/Chapter.md";
		const renamed = preferences.rename("Draft.md", target.file.path);

		await Promise.all([saved, renamed]);
		expect(settings.writingMode.noteModes).toEqual({ "Book/Chapter.md": "editing" });
	});

	it.each([true, false])(
		"tracks file and folder paths with cursor restoration %s",
		async (cursorEnabled) => {
			const { preferences, saveNoteModes, settings } = fixture({
				"Drafts/Chapter.md": "idea",
				"Drafts/Sub/Scene.md": "none",
				"Drafts Archive/Chapter.md": "editing",
			});
			settings.writingMode.rememberNotes = false;
			settings.restoreCursorPosition.isRestoreCursorPositionEnabled = cursorEnabled;
			settings.restoreCursorPosition.cursorPositions = { "Drafts/Chapter.md": { ch: 4, line: 2 } };

			await preferences.rename("Drafts", "Book");
			await preferences.rename("Drafts/Chapter.md", "Book/Chapter.md");
			await preferences.rename("Book/Chapter.md", "Book/Introduction.md");
			expect(settings.writingMode.noteModes).toEqual({
				"Book/Introduction.md": "idea",
				"Book/Sub/Scene.md": "none",
				"Drafts Archive/Chapter.md": "editing",
			});

			await preferences.delete("Book");
			await preferences.delete("Book/Sub/Scene.md");
			expect(saveNoteModes).toHaveBeenCalledTimes(3);
			expect(settings.restoreCursorPosition.cursorPositions).toEqual({
				"Drafts/Chapter.md": { ch: 4, line: 2 },
			});

			const reopened = fixture(structuredClone(settings.writingMode.noteModes));
			expect(reopened.settings.writingMode.noteModes).toEqual({
				"Drafts Archive/Chapter.md": "editing",
			});
		},
	);
});
