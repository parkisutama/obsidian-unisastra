// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Notice } from "obsidian";

/** Copies with the clipboard of the focused window; a popout's clipboard differs from the main one. */
export async function copyReference(win: Window, text: string): Promise<boolean> {
	try {
		await win.navigator.clipboard.writeText(text);
	} catch (error) {
		console.error("Unisastra: copying a reference failed.", error);
		new Notice("Could not copy to the clipboard. Try again.");
		return false;
	}
	new Notice(`Copied: ${text}`);
	return true;
}
