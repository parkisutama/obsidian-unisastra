// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { SettingGroup } from "obsidian";
import { Feature } from "@/capabilities/base/feature";

export default class SelectDockStyle extends Feature {
	readonly settingKey = "toolbar.dockStyle" as const;

	registerSetting(settingGroup: SettingGroup): void {
		const { toolbar } = this.tm.settings;
		settingGroup.addSetting((setting) =>
			setting
				.setName("Dock style")
				.setDesc("A floating panel over the page, or a bar that is part of the editor.")
				.setClass("unisastra-setting")
				.addDropdown((dropdown) =>
					dropdown
						.addOption("panel", "Floating panel")
						.addOption("unibody", "Unibody")
						.setValue(toolbar.dockStyle)
						.onChange((value) => {
							toolbar.dockStyle = value === "unibody" ? "unibody" : "panel";
							this.tm.saveSettings().catch((error) => {
								console.error("Failed to save settings:", error);
							});
						}),
				),
		);
	}
}
