// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { App } from "obsidian";
import { compileDailyPattern } from "./daily-path";
import type { DailySource, SourceId } from "./resolve";

export type DailyConfig =
	| { ok: true; folder: string; pattern: string }
	| { ok: false; reason: string };

const CORE_UNAVAILABLE = "Daily notes core plugin cannot be read";
const CORE_SETTINGS_UNAVAILABLE = "Daily notes core plugin settings cannot be read";
const CORE_FOLDER_UNAVAILABLE = "Daily notes folder cannot be read";

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function defaultFolder(app: App): { ok: true; folder: string } | { ok: false; reason: string } {
	try {
		const { path } = app.fileManager.getNewFileParent("");
		if (typeof path === "string") return { ok: true, folder: path };
	} catch {
		// Reported below, like a folder of the wrong shape.
	}
	return { ok: false, reason: CORE_FOLDER_UNAVAILABLE };
}

export function coreConfig(app: App): DailyConfig {
	const internal = (app as unknown as { internalPlugins?: unknown }).internalPlugins;
	if (!isRecord(internal) || typeof internal.getPluginById !== "function") {
		return { ok: false, reason: CORE_UNAVAILABLE };
	}
	let plugin: unknown;
	try {
		plugin = (internal.getPluginById as (id: string) => unknown)("daily-notes");
	} catch {
		return { ok: false, reason: CORE_UNAVAILABLE };
	}
	if (!isRecord(plugin)) {
		return { ok: false, reason: CORE_UNAVAILABLE };
	}
	if (plugin.enabled !== true) {
		return { ok: false, reason: "Daily notes core plugin is off" };
	}
	const instance = plugin.instance;
	const options = isRecord(instance) ? instance.options : undefined;
	if (!isRecord(options)) {
		return { ok: false, reason: CORE_SETTINGS_UNAVAILABLE };
	}
	if (options.format !== undefined && typeof options.format !== "string") {
		return { ok: false, reason: CORE_SETTINGS_UNAVAILABLE };
	}
	const format = typeof options.format === "string" ? options.format.trim() : "";
	if (options.folder !== undefined && typeof options.folder !== "string") {
		return { ok: false, reason: CORE_SETTINGS_UNAVAILABLE };
	}
	const configuredFolder = typeof options.folder === "string" ? options.folder.trim() : "";
	let folder: string;
	if (configuredFolder === "") {
		const fallback = defaultFolder(app);
		if (!fallback.ok) {
			return fallback;
		}
		folder = fallback.folder;
	} else {
		folder = configuredFolder.replace(/^\/+/, "").replace(/\/+$/, "");
	}
	return {
		ok: true,
		folder,
		pattern: format === "" ? "YYYY-MM-DD" : format,
	};
}

export function dailySource(id: SourceId, load: () => DailyConfig): DailySource {
	const resolveConfig = () => {
		const config = load();
		if (!config.ok) {
			return { ok: false as const, reason: config.reason };
		}
		const compiled = compileDailyPattern(config.folder, config.pattern);
		if (!compiled.ok) {
			return { ok: false as const, reason: compiled.reason };
		}
		return { ok: true as const, pattern: compiled.pattern };
	};
	return {
		id,
		unavailable: () => {
			const resolved = resolveConfig();
			return resolved.ok ? null : resolved.reason;
		},
		match: (path) => {
			const resolved = resolveConfig();
			return resolved.ok ? resolved.pattern.match(path) : null;
		},
		pathFor: (date) => {
			const resolved = resolveConfig();
			if (!resolved.ok) {
				throw new Error(resolved.reason);
			}
			return resolved.pattern.format(date);
		},
	};
}

export function coreSource(app: App): DailySource {
	return dailySource("core", () => coreConfig(app));
}
