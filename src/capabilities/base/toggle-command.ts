// SPDX-License-Identifier: GPL-3.0-only AND MIT
// Derived from Typewriter Mode (https://github.com/davisriedel/obsidian-typewriter-mode)
// Copyright (c) 2023-2026 Davis Riedel
// Modifications Copyright (C) 2025-2026 Parkis Utama

import type { WritingModePreset } from "@/capabilities/settings";
import { Command } from "./command";
import type { FeatureToggle } from "./feature-toggle";

/** Settings that a writing mode's recipe replaces while it is applied to an editor. */
const RECIPE_KEYS: Record<string, keyof WritingModePreset> = {
	"dimming.isDimUnfocusedEnabled": "dimming",
	"hemingwayMode.isHemingwayModeEnabled": "hemingwayMode",
	"showWhitespace.isShowWhitespaceEnabled": "showWhitespace",
	"typewriter.isTypewriterScrollEnabled": "typewriter",
};

export abstract class ToggleCommand extends Command {
	protected abstract featureToggle: FeatureToggle | null;

	protected override registerCommand(): void {
		this.tm.plugin.addCommand({
			id: `${this.commandKey}-toggle`,
			name: `Toggle ${this.commandTitle}`,
			callback: this.onCommand.bind(this),
		});
		this.tm.plugin.addCommand({
			id: `${this.commandKey}-enable`,
			name: `Enable ${this.commandTitle}`,
			callback: this.onEnable.bind(this),
		});
		this.tm.plugin.addCommand({
			id: `${this.commandKey}-disable`,
			name: `Disable ${this.commandTitle}`,
			callback: this.onDisable.bind(this),
		});
	}

	/** What the active editor shows: its recipe when it has one, otherwise the setting. */
	protected isOn(feature: FeatureToggle): boolean {
		const key = RECIPE_KEYS[feature.getSettingKey()];
		const target = key && this.tm.writingModeContext.captureActive();
		const effects = target ? this.tm.writingModes.effects(target) : null;
		return Boolean(key && effects ? effects[key] : feature.getSettingValue());
	}

	/** Null flips. A recipe hides the setting, so change the recipe on the active editor instead. */
	protected set(feature: FeatureToggle | null, value: boolean | null): void {
		if (!feature) {
			return;
		}
		const key = RECIPE_KEYS[feature.getSettingKey()];
		const target = key && this.tm.writingModeContext.captureActive();
		if (!(key && target && this.tm.writingModes.setEffect(target, key, value))) {
			feature.toggle(value);
		}
	}

	protected override onCommand() {
		this.set(this.featureToggle, null);
	}

	protected onEnable() {
		this.set(this.featureToggle, true);
	}

	protected onDisable() {
		this.set(this.featureToggle, false);
	}
}
