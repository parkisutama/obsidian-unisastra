// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { App } from "obsidian";
import { coreConfig, type DailyConfig, dailySource, isRecord } from "./core";
import type { DailySource } from "./resolve";

function profileFolder(
	settings: Record<string, unknown>,
): { ok: true; folder: string } | { ok: false; reason: string } {
	const profiles: unknown = settings.vaultProfiles;
	if (!Array.isArray(profiles) || profiles.length === 0) {
		return { ok: false, reason: "Notebook Navigator has no vault profiles" };
	}
	const activeId = settings.vaultProfile;
	const selected: unknown =
		profiles.find((profile) => isRecord(profile) && profile.id === activeId) ?? profiles[0];
	if (!isRecord(selected)) {
		return { ok: false, reason: "Notebook Navigator vault profile cannot be read" };
	}
	const folderValue = selected.periodicNotesFolder;
	if (folderValue === undefined) {
		return { ok: true, folder: "" };
	}
	if (typeof folderValue !== "string") {
		return { ok: false, reason: "Notebook Navigator periodic notes folder cannot be read" };
	}
	const trimmed = folderValue.trim();
	if (trimmed === "" || trimmed === "/") {
		return { ok: true, folder: "" };
	}
	return {
		ok: true,
		folder: trimmed.replace(/^\/+/, "").replace(/\/+$/, ""),
	};
}

function navigatorConfig(app: App): DailyConfig {
	const plugins = (app as unknown as { plugins?: unknown }).plugins;
	const registry = isRecord(plugins) ? plugins.plugins : undefined;
	const plugin = isRecord(registry) ? registry["notebook-navigator"] : undefined;
	if (!isRecord(plugin)) {
		return { ok: false, reason: "Notebook Navigator is not installed" };
	}
	const settings = plugin.settings;
	if (!isRecord(settings)) {
		return { ok: false, reason: "Notebook Navigator settings cannot be read" };
	}
	const mode = settings.calendarIntegrationMode;
	if (mode === "daily-notes") {
		return coreConfig(app);
	}
	if (mode !== "notebook-navigator") {
		return { ok: false, reason: "Notebook Navigator has an unknown calendar mode" };
	}
	const rawPattern = settings.calendarCustomFilePattern;
	if (typeof rawPattern !== "string") {
		return { ok: false, reason: "Notebook Navigator daily note pattern cannot be read" };
	}
	const pattern = rawPattern.trim().replace(/\.md$/i, "").replace(/^\/+/, "");
	if (pattern === "") {
		return { ok: false, reason: "Notebook Navigator daily note pattern is empty" };
	}
	const folder = profileFolder(settings);
	if (!folder.ok) {
		return folder;
	}
	return { ok: true, folder: folder.folder, pattern };
}

export function navigatorSource(app: App): DailySource {
	return dailySource("navigator", () => navigatorConfig(app));
}
