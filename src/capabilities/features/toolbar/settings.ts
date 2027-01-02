// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

export const TOOLBAR_ITEMS = [
	"bold",
	"italic",
	"strikethrough",
	"code",
	"highlight",
	"link",
	"heading",
	"callout",
] as const;
export type ToolbarItemId = (typeof TOOLBAR_ITEMS)[number];
export const TOOLBAR_ACTION_IDS = [
	...TOOLBAR_ITEMS,
	"new-journal-entry",
	"set-journal-duration",
	"open-journal-today",
	"extract-journal-entry",
] as const;
export type ToolbarActionId = (typeof TOOLBAR_ACTION_IDS)[number];
const DEFAULT_JOURNALING_ACTIONS: readonly ToolbarActionId[] = [
	"new-journal-entry",
	"set-journal-duration",
	"open-journal-today",
];
export const TOOLBAR_MODE_IDS = [
	"none",
	"normal",
	"idea",
	"writing",
	"editing",
	"journaling",
] as const;
export type ToolbarModeId = (typeof TOOLBAR_MODE_IDS)[number];
export const TOOLBAR_ITEM_LABELS: Readonly<Record<ToolbarItemId, string>> = {
	bold: "Bold",
	italic: "Italic",
	strikethrough: "Strikethrough",
	code: "Inline code",
	highlight: "Highlight",
	link: "Link",
	heading: "Heading",
	callout: "Callout",
};
export const TOOLBAR_ACTION_LABELS: Readonly<Record<ToolbarActionId, string>> = {
	...TOOLBAR_ITEM_LABELS,
	"new-journal-entry": "New journal entry",
	"set-journal-duration": "Set entry duration",
	"open-journal-today": "Open today's journal",
	"extract-journal-entry": "Extract journal entry",
};
export interface ToolbarSettings {
	actionsByMode: Record<ToolbarModeId, ToolbarActionId[]>;
	buttonOrder: ToolbarItemId[];
	dockAlwaysVisible: boolean;
	dockDimWhileTyping: boolean;
	dockEnabled: boolean;
	dockStyle: "panel" | "unibody";
	enabled: boolean;
	mode: "floating" | "dock";
	selectionEnabled: boolean;
	smartUrl: boolean;
	timers: {
		sessionVisible: boolean;
		fileVisible: boolean;
		sessionPrefix: string;
		filePrefix: string;
		updateIntervalSeconds: number;
	};
}
export const MIN_TIMER_UPDATE_INTERVAL_SECONDS = 1;
export const MAX_TIMER_UPDATE_INTERVAL_SECONDS = 300;
export const DEFAULT_TIMER_UPDATE_INTERVAL_SECONDS = 1;
export const DEFAULT_TOOLBAR_SETTINGS: ToolbarSettings = {
	enabled: false,
	mode: "floating",
	dockAlwaysVisible: false,
	dockDimWhileTyping: true,
	dockEnabled: false,
	dockStyle: "panel",
	selectionEnabled: false,
	smartUrl: false,
	buttonOrder: [...TOOLBAR_ITEMS],
	actionsByMode: normalizeActionsByMode(undefined, TOOLBAR_ITEMS),
	timers: {
		sessionVisible: true,
		fileVisible: true,
		sessionPrefix: "Sesi:",
		filePrefix: "File:",
		updateIntervalSeconds: DEFAULT_TIMER_UPDATE_INTERVAL_SECONDS,
	},
};
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}]/u;

function record(value: unknown): Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}
export function prefix(value: unknown, fallback: string): string {
	if (typeof value !== "string" || CONTROL_CHARACTERS.test(value)) {
		return fallback;
	}
	return value.trim().slice(0, 40) || fallback;
}
export function timerUpdateIntervalSeconds(value: unknown): number {
	const parsed = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(parsed)) {
		return DEFAULT_TIMER_UPDATE_INTERVAL_SECONDS;
	}
	return Math.min(
		MAX_TIMER_UPDATE_INTERVAL_SECONDS,
		Math.max(MIN_TIMER_UPDATE_INTERVAL_SECONDS, Math.round(parsed)),
	);
}
/** Either surface is on. `enabled` and `mode` are projections kept for older versions only. */
export function toolbarActive(toolbar: ToolbarSettings): boolean {
	return toolbar.dockEnabled || toolbar.selectionEnabled;
}

/** Write the flags an older version reads (ADR-010). With both surfaces off, `mode` is kept. */
export function syncToolbarCompatibility(toolbar: ToolbarSettings): void {
	toolbar.enabled = toolbarActive(toolbar);
	if (toolbar.dockEnabled) {
		toolbar.mode = "dock";
	} else if (toolbar.selectionEnabled) {
		toolbar.mode = "floating";
	}
}

function normalizeActionsByMode(
	value: unknown,
	fallback: readonly ToolbarItemId[],
): ToolbarSettings["actionsByMode"] {
	const raw = record(value);
	function actions(mode: ToolbarModeId): ToolbarActionId[] {
		const list = raw[mode];
		if (!Array.isArray(list)) {
			return mode === "journaling" ? [...DEFAULT_JOURNALING_ACTIONS, ...fallback] : [...fallback];
		}
		return [
			...new Set(
				list.filter((id: unknown): id is ToolbarActionId =>
					(TOOLBAR_ACTION_IDS as readonly unknown[]).includes(id),
				),
			),
		];
	}
	return {
		none: actions("none"),
		normal: actions("normal"),
		idea: actions("idea"),
		writing: actions("writing"),
		editing: actions("editing"),
		journaling: actions("journaling"),
	};
}

export function normalizeToolbarSettings(value: unknown): ToolbarSettings {
	const raw = record(value);
	const timers = record(raw.timers);
	const order = Array.isArray(raw.buttonOrder)
		? raw.buttonOrder.filter((id): id is ToolbarItemId =>
				TOOLBAR_ITEMS.includes(id as ToolbarItemId),
			)
		: [];
	const dockAlwaysVisible = raw.dockAlwaysVisible === true;
	const legacyDock = dockAlwaysVisible || raw.mode === "dock";
	const legacyEnabled = raw.enabled === true;
	const buttonOrder = [...new Set([...order, ...TOOLBAR_ITEMS])];
	const hasIndependentFlags =
		typeof raw.dockEnabled === "boolean" || typeof raw.selectionEnabled === "boolean";
	const normalized: ToolbarSettings = {
		enabled: legacyEnabled,
		mode: raw.mode === "dock" || (!hasIndependentFlags && legacyDock) ? "dock" : "floating",
		dockAlwaysVisible,
		dockDimWhileTyping: raw.dockDimWhileTyping !== false,
		dockEnabled:
			typeof raw.dockEnabled === "boolean" ? raw.dockEnabled : legacyEnabled && legacyDock,
		dockStyle: raw.dockStyle === "unibody" ? "unibody" : "panel",
		selectionEnabled:
			typeof raw.selectionEnabled === "boolean"
				? raw.selectionEnabled
				: legacyEnabled && !legacyDock,
		smartUrl: raw.smartUrl === true,
		buttonOrder,
		actionsByMode: normalizeActionsByMode(raw.actionsByMode, buttonOrder),
		timers: {
			sessionVisible: timers.sessionVisible !== false,
			fileVisible: timers.fileVisible !== false,
			sessionPrefix: prefix(timers.sessionPrefix, "Sesi:"),
			filePrefix: prefix(timers.filePrefix, "File:"),
			updateIntervalSeconds: timerUpdateIntervalSeconds(timers.updateIntervalSeconds),
		},
	};
	syncToolbarCompatibility(normalized);
	return normalized;
}
