// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Notice, type Setting, type SettingGroup } from "obsidian";
import { Feature } from "@/capabilities/base/feature";
import type { WritingMode } from "@/capabilities/settings";

export default class WritingModeActive extends Feature {
	readonly settingKey = "writingMode.activeMode" as const;

	registerSetting(settingGroup: SettingGroup): void {
		const target = this.tm.writingModeContext.captureActive();
		const currentMode = target
			? this.tm.writingModes.current(target)
			: this.tm.settings.writingMode.activeMode;

		settingGroup.addSetting((setting) =>
			setting
				.setName("Active writing mode")
				.setDesc(
					"Choose a preset for this editor. Manual keeps its current effects. Use the writing focus command to change fullscreen.",
				)
				.setClass("unisastra-setting")
				.addDropdown((dropdown) => {
					dropdown
						.addOption("none", "Manual")
						.addOption("idea", "Idea")
						.addOption("writing", "Writing")
						.addOption("editing", "Editing")
						.addOption("normal", "Normal")
						.setValue(currentMode)
						.setDisabled(!target)
						.onChange((newValue) => {
							if (target && this.tm.writingModeContext.validate(target, { requireActive: true })) {
								this.tm.writingModes.select(target, newValue as WritingMode);
							} else {
								dropdown.setValue(currentMode);
							}
						});
				}),
		);
		let note: Setting | undefined;
		const options = this.tm.settings.writingMode;
		settingGroup.addSetting((setting) =>
			setting
				.setName("Remember modes for individual notes")
				.setDesc(
					"Only notes saved explicitly get a preference. Turning this off keeps saved preferences.",
				)
				.addToggle((toggle) =>
					toggle.setValue(options.rememberNotes).onChange(async (enabled) => {
						options.rememberNotes = enabled;
						note?.setDisabled(!enabled);
						try {
							await this.tm.saveSettings();
						} catch (error) {
							if (options.rememberNotes === enabled) {
								options.rememberNotes = !enabled;
								toggle.setValue(!enabled);
								note?.setDisabled(enabled);
							}
							console.error("Unable to save writing mode settings", error);
							new Notice("Could not save writing mode settings.");
						}
					}),
				),
		);
		if (!target) return;
		const describe = () =>
			note?.setDesc(`Saved mode: ${options.noteModes[target.file.path] ?? "No preference"}`);
		const save = async (remove: boolean) => {
			try {
				await this.tm.notePreferences.save(
					target,
					remove ? null : this.tm.writingModes.current(target),
				);
				describe();
			} catch (error) {
				console.error("Unable to save note preference", error);
				new Notice("Could not save this preference. Check the active note and try again.");
			}
		};
		settingGroup.addSetting((setting) => {
			note = setting
				.setName(`Mode for ${target.file.basename}`)
				.addButton((button) => button.setButtonText("Save current mode").onClick(() => save(false)))
				.addButton((button) => button.setButtonText("Forget").onClick(() => save(true)))
				.setDisabled(!options.rememberNotes);
			describe();
		});
	}
	override load() {}
}
