// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { expect, it, vi } from "vitest";

vi.mock("obsidian", () => {
	class Base {}
	return {
		AbstractInputSuggest: Base,
		Component: Base,
		editorInfoField: {},
		editorLivePreviewField: {},
		FuzzySuggestModal: Base,
		ItemView: Base,
		MarkdownView: Base,
		Modal: Base,
		Notice: Base,
		Platform: { isMobile: false },
		PluginSettingTab: Base,
		Setting: Base,
		SettingGroup: Base,
		SuggestModal: Base,
	};
});

import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import UnisastraCore from "@/lib";

it("ADR-010 projects both surfaces onto the legacy flags before anything is written", async () => {
	const settings = structuredClone(DEFAULT_SETTINGS);
	const written: unknown[] = [];
	const targets = vi.fn(() => []);
	const core = Object.assign(Object.create(UnisastraCore.prototype), {
		settings,
		calloutStyles: { update: () => false },
		features: { general: { "general.isSidebarEqualResizeEnabled": { refresh: vi.fn() } } },
		foldPersistence: { refresh: vi.fn() },
		plugin: { app: { workspace: { updateOptions: vi.fn() } } },
		settingsWriter: {
			save: ({ toolbar }: typeof settings) => {
				written.push([toolbar.enabled, toolbar.mode]);
				return Promise.resolve();
			},
		},
		toolbar: { refresh: vi.fn() },
		writingModeContext: { targets },
	}) as UnisastraCore;
	const { toolbar } = settings;
	for (const [dock, selection] of [
		[true, true],
		[false, true],
		[true, false],
		[false, false],
	]) {
		Object.assign(toolbar, { dockEnabled: dock, selectionEnabled: selection });
		await core.saveSettings();
	}
	expect(written).toEqual([
		[true, "dock"],
		[true, "floating"],
		[true, "dock"],
		[false, "dock"],
	]);
	// Every save re-evaluates the classes of editors with a local mode.
	expect(targets).toHaveBeenCalledTimes(4);
});
