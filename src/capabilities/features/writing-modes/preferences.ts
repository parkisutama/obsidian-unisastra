// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { WritingMode } from "@/capabilities/settings";
import type UnisastraCore from "@/lib";
import type { WritingModeTarget } from "./context";

function matchesPath(entryPath: string, path: string): boolean {
	return entryPath === path || entryPath.startsWith(`${path}/`);
}

export class NoteModePreferences {
	private tail = Promise.resolve();

	constructor(private readonly tm: UnisastraCore) {}

	async save(target: WritingModeTarget, mode: WritingMode | null): Promise<void> {
		this.requireActive(target);
		// Vault events can change the TFile path while this operation waits.
		const path = target.file.path;
		return this.enqueue(async () => {
			this.requireActive(target);
			const { noteModes } = this.tm.settings.writingMode;
			const previous = Object.hasOwn(noteModes, path) ? noteModes[path] : null;
			if (mode === previous) {
				return;
			}
			if (mode !== null) {
				await this.tm.saveNoteModes({ ...noteModes, [path]: mode });
				return;
			}
			const next = { ...noteModes };
			delete next[path];
			await this.tm.saveNoteModes(next);
		});
	}

	rename(oldPath: string, newPath: string): Promise<void> {
		return this.enqueue(async () => {
			if (oldPath === newPath) {
				return;
			}
			const { noteModes } = this.tm.settings.writingMode;
			const entries = Object.entries(noteModes);
			const moved = entries.filter(([path]) => matchesPath(path, oldPath));
			if (moved.length === 0) {
				return;
			}
			const next = Object.fromEntries([
				...entries.filter(([path]) => !matchesPath(path, oldPath)),
				...moved.map(([path, mode]): [string, WritingMode] => [
					newPath + path.slice(oldPath.length),
					mode,
				]),
			]);
			await this.tm.saveNoteModes(next);
		});
	}

	delete(path: string): Promise<void> {
		return this.enqueue(async () => {
			const entries = Object.entries(this.tm.settings.writingMode.noteModes);
			const retained = entries.filter(([entryPath]) => !matchesPath(entryPath, path));
			if (retained.length !== entries.length) {
				await this.tm.saveNoteModes(Object.fromEntries(retained));
			}
		});
	}

	private requireActive(target: WritingModeTarget): void {
		if (
			!this.tm.settings.writingMode.rememberNotes ||
			!this.tm.writingModeContext.validate(target, { requireActive: true })
		) {
			throw new Error("An active Markdown editor and note mode remembering are required.");
		}
	}

	private enqueue(operation: () => Promise<void>): Promise<void> {
		const result = this.tail.then(operation);
		this.tail = result.catch(() => {
			/* Keep handling vault events and explicit changes after a write fails. */
		});
		return result;
	}
}
