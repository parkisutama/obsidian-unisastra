// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Setting, type TextComponent } from "obsidian";
import {
	localDateOf,
	previewDailyPath,
	SOURCE_NAMES,
} from "@/capabilities/features/journaling/activation";
import type { JournalingSettings } from "@/capabilities/settings";
import type UnisastraCore from "@/lib";

const SOURCES: Record<JournalingSettings["source"], string> = {
	custom: "Custom folder and pattern",
	core: SOURCE_NAMES.core,
	navigator: SOURCE_NAMES.navigator,
	auto: "Automatic (core and Navigator)",
};

const AUTO_TIME: Record<JournalingSettings["autoTime"], string> = {
	off: "Off",
	desktop: "On desktop",
	all: "On all devices",
};

export function renderJournalingSettings(container: HTMLElement, tm: UnisastraCore): void {
	const journaling = tm.settings.journaling;
	const fields: TextComponent[] = [];
	let preview: Setting;
	const refresh = () => {
		const result = previewDailyPath(journaling, localDateOf(new Date()), tm.dailySources);
		preview.setDesc(result.ok ? `Today's daily note: ${result.path}` : `Error: ${result.reason}.`);
		const custom = journaling.source === "custom";
		for (const field of fields) field.setDisabled(!custom);
	};
	const change = <K extends keyof JournalingSettings>(key: K, value: JournalingSettings[K]) => {
		journaling[key] = value;
		tm.redetectDailyNotes();
		refresh();
		tm.saveSettings().catch((error) => {
			console.error("Failed to save settings:", error);
		});
	};
	const field = (name: string, description: string, key: "folder" | "pattern") =>
		new Setting(container)
			.setName(name)
			.setDesc(description)
			.addText((text) => {
				fields.push(text);
				text.inputEl.setAttribute("aria-label", name);
				text.setValue(journaling[key]).onChange((value) => change(key, value));
			});

	new Setting(container).setName("Daily notes").setHeading();
	new Setting(container)
		.setName("Auto-detect daily notes")
		.setDesc("Switches only the editor showing a daily note. Your own mode choice wins.")
		.addToggle((toggle) => {
			toggle.toggleEl.setAttribute("aria-label", "Auto-detect daily notes");
			toggle.setValue(journaling.autoDetect).onChange((value) => change("autoDetect", value));
		});
	new Setting(container)
		.setName("Automatic time")
		.setDesc("Adds the time when you start typing in an empty bullet of today's journal.")
		.addDropdown((dropdown) => {
			for (const [value, label] of Object.entries(AUTO_TIME)) dropdown.addOption(value, label);
			dropdown.selectEl.setAttribute("aria-label", "Automatic time");
			dropdown
				.setValue(journaling.autoTime)
				.onChange((value) => change("autoTime", value as JournalingSettings["autoTime"]));
		});
	new Setting(container)
		.setName("Daily note source")
		.setDesc("Where the daily note path comes from.")
		.addDropdown((dropdown) => {
			for (const [value, label] of Object.entries(SOURCES)) dropdown.addOption(value, label);
			dropdown.selectEl.setAttribute("aria-label", "Daily note source");
			dropdown
				.setValue(journaling.source)
				.onChange((value) => change("source", value as JournalingSettings["source"]));
		});
	field("Daily note folder", "Folder in the vault for the custom source.", "folder");
	field("Daily note pattern", "Use YYYY, MM or M, and DD or D, for example YYYY-MM-DD.", "pattern");
	preview = new Setting(container).setName("Daily note preview");
	preview.descEl.setAttribute("role", "status");
	refresh();
}
