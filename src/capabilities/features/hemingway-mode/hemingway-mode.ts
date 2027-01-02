// SPDX-License-Identifier: GPL-3.0-only AND MIT
// Derived from Typewriter Mode (https://github.com/davisriedel/obsidian-typewriter-mode)
// Copyright (c) 2023-2026 Davis Riedel
// Modifications Copyright (C) 2025-2026 Parkis Utama

// Forward-only writing concept inspired by jobedom's obsidian-hemingway-mode
// (https://github.com/jobedom/obsidian-hemingway-mode). No code ported;
// upstream uses a CodeMirror `StateField`/`ViewPlugin` to toggle a CSS
// class, while this blocks the relevant keydown events directly.

import { FeatureToggle } from "@/capabilities/base/feature-toggle";
import type { WritingModeTarget } from "../writing-modes/context";
import { effectiveSettings } from "../writing-modes/effects";

export default class HemingwayMode extends FeatureToggle {
	readonly settingKey = "hemingwayMode.isHemingwayModeEnabled" as const;
	protected override toggleClass = "unisastra-hemingway-mode-enabled";
	protected settingTitle = "Hemingway mode";
	protected settingDesc =
		"Prevents editing previously written text. Blocks navigation keys (arrows, Home, End, Page Up/Down), Delete key, and undo operations to enforce forward-only writing.";

	private statusBarItem: HTMLElement | null = null;
	private readonly handlers = new Map<WritingModeTarget, (event: KeyboardEvent) => void>();
	override load() {
		super.load();
		// Settings changed on disk load the feature again.
		this.statusBarItem ??= this.tm.plugin.addStatusBarItem();
		this.statusBarItem.addClass("unisastra-hemingway-mode-status");
		this.updateStatusBar();
	}

	override enable() {
		super.enable();

		this.updateStatusBar();
	}

	override disable() {
		super.disable();

		this.updateStatusBar();
	}

	private updateStatusBar() {
		if (!this.statusBarItem) {
			return;
		}

		const active = this.tm.writingModeContext.captureActive();
		const isEnabled =
			active && effectiveSettings(this.tm, active.cm).hemingwayMode.isHemingwayModeEnabled;
		const showStatusBar = this.tm.settings.hemingwayMode.isShowHemingwayModeStatusBarEnabled;
		const statusBarText = this.tm.settings.hemingwayMode.hemingwayModeStatusBarText;

		if (isEnabled && showStatusBar) {
			this.statusBarItem.setText(statusBarText);
			this.statusBarItem.show();
		} else {
			this.statusBarItem.hide();
		}
	}

	updateStatusBarText() {
		const targets = new Set(this.tm.writingModeContext.targets());
		for (const [target, handler] of this.handlers) {
			if (targets.has(target)) continue;
			target.cm.contentDOM.removeEventListener("keydown", handler, true);
			this.handlers.delete(target);
		}
		for (const target of targets) {
			if (this.handlers.has(target)) continue;
			const handler = (event: KeyboardEvent) => {
				if (this.tm.writingModeContext.validate(target)) {
					this.keyboardHandler(
						event,
						effectiveSettings(this.tm, target.cm).hemingwayMode.isHemingwayModeEnabled,
					);
				}
			};
			target.cm.contentDOM.addEventListener("keydown", handler, true);
			this.handlers.set(target, handler);
		}
		this.updateStatusBar();
	}

	private readonly keyboardHandler = (
		event: KeyboardEvent,
		enabled: boolean = Boolean(this.getSettingValue()),
	) => {
		if (!enabled) {
			return;
		}

		const settings = this.tm.settings.hemingwayMode;
		const isUndo = event.key === "z" && (event.ctrlKey || event.metaKey);

		const keyAllowSettings: Record<string, boolean> = {
			ArrowLeft: settings.isAllowArrowLeftInHemingwayModeEnabled,
			ArrowRight: settings.isAllowArrowRightInHemingwayModeEnabled,
			ArrowUp: settings.isAllowArrowUpInHemingwayModeEnabled,
			ArrowDown: settings.isAllowArrowDownInHemingwayModeEnabled,
			Home: settings.isAllowHomeInHemingwayModeEnabled,
			End: settings.isAllowEndInHemingwayModeEnabled,
			PageUp: settings.isAllowPageUpInHemingwayModeEnabled,
			PageDown: settings.isAllowPageDownInHemingwayModeEnabled,
			Delete: settings.isAllowDeleteInHemingwayModeEnabled,
			Backspace: settings.isAllowBackspaceInHemingwayModeEnabled,
		};

		const isForbiddenKey = event.key in keyAllowSettings && !keyAllowSettings[event.key];
		const isForbiddenUndo = isUndo && !settings.isAllowUndoInHemingwayModeEnabled;

		if (isForbiddenKey || isForbiddenUndo) {
			event.preventDefault();
			event.stopPropagation();
		}
	};

	dispose() {
		for (const [target, handler] of this.handlers)
			target.cm.contentDOM.removeEventListener("keydown", handler, true);
		this.handlers.clear();
	}
}
