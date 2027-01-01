// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Notice } from "obsidian";
import { Command } from "@/capabilities/base/command";
import type { WritingMode } from "@/capabilities/settings";
import type UnisastraCore from "@/lib";

export default class SetWritingModeCommand extends Command {
	private readonly _commandKey: string;
	private readonly _commandTitle: string;
	private readonly mode: WritingMode;

	constructor(tm: UnisastraCore, mode: WritingMode, label: string) {
		super(tm);
		this.mode = mode;
		this._commandKey = `set-writing-mode-${mode}`;
		this._commandTitle =
			mode === "none" ? "Use Manual Writing Mode" : `Activate Writing Mode: ${label}`;
	}

	get commandKey(): string {
		return this._commandKey;
	}

	get commandTitle(): string {
		return this._commandTitle;
	}

	protected override registerCommand(): void {
		this.tm.plugin.addCommand({
			id: this.commandKey,
			name: this.commandTitle,
			checkCallback: (checking) => {
				if (!this.tm.toolbar.platformAllowed()) {
					return false;
				}
				if (!checking) {
					this.onCommand();
				}
				return true;
			},
		});
	}

	protected onCommand(): void {
		const target = this.tm.writingModeContext.captureActive();
		if (!target || !this.tm.writingModeContext.validate(target, { requireActive: true })) return;
		this.tm.writingModes.select(target, this.mode);
		if (this.mode === "none") {
			new Notice("Manual writing mode: current feature states unchanged");
			return;
		}

		new Notice(`Activated ${this.mode} writing mode preset`);
	}
}
