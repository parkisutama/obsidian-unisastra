// SPDX-License-Identifier: GPL-3.0-only AND MIT
// Derived from Typewriter Mode (https://github.com/davisriedel/obsidian-typewriter-mode)
// Copyright (c) 2023-2026 Davis Riedel
// Modifications Copyright (C) 2025-2026 Parkis Utama

import type { FeatureToggle } from "../base/feature-toggle";
import { ToggleCommand } from "../base/toggle-command";

export class ToggleTypewriterAndDimming extends ToggleCommand {
	protected override featureToggle = null;

	readonly commandKey = "typewriter-scrolling-and-paragraph-dimming";
	readonly commandTitle = "typewriter scrolling and paragraph dimming";

	private get parts() {
		return [
			this.tm.features.typewriter["typewriter.isTypewriterScrollEnabled"],
			this.tm.features.dimming["dimming.isDimUnfocusedEnabled"],
		] as FeatureToggle[];
	}

	private setAll(value: boolean): void {
		for (const feature of this.parts) {
			this.set(feature, value);
		}
	}

	protected override onCommand(): void {
		this.setAll(!this.parts.every((feature) => this.isOn(feature)));
	}

	protected override onEnable(): void {
		this.setAll(true);
	}

	protected override onDisable(): void {
		this.setAll(false);
	}
}
