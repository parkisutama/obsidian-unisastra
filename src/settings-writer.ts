// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { UnisastraSettings, WritingMode } from "@/capabilities/settings";

/** Serialize snapshots shared by fold persistence and ordinary settings saves. */
export class SettingsWriter<T> {
	private tail: Promise<void> = Promise.resolve();
	private generation = 0;

	protected readonly write: (snapshot: T) => Promise<void>;
	constructor(write: (snapshot: T) => Promise<void>) {
		this.write = write;
	}

	save(value: T, allowed: () => boolean = () => true): Promise<void> {
		const snapshot = structuredClone(value);
		return this.enqueueSave(async () => {
			if (allowed()) {
				await this.write(snapshot);
			}
		});
	}

	/** Saves requested before the replacement is complete hold outdated settings, so they are dropped. */
	replace(operation: () => Promise<void>): Promise<void> {
		this.generation++;
		return this.enqueue(async () => {
			await operation();
			this.generation++;
		});
	}

	protected enqueueSave(operation: () => Promise<void>) {
		const { generation } = this;
		return this.enqueue(async () => {
			if (generation === this.generation) {
				await operation();
			}
		});
	}

	private enqueue(operation: () => Promise<void>) {
		const job = this.tail.then(operation);
		this.tail = job.catch(() => {
			/* Return the rejection to the caller, keep the queue usable. */
		});
		return job;
	}
}

/** Only a successful preference write may publish a new map to later cursor/fold snapshots. */
export class PluginSettingsWriter extends SettingsWriter<UnisastraSettings> {
	override save(settings: UnisastraSettings, allowed: () => boolean = () => true) {
		const snapshot = structuredClone(settings);
		return this.enqueueSave(async () => {
			if (!allowed()) return;
			snapshot.writingMode.noteModes = { ...settings.writingMode.noteModes };
			await this.write(snapshot);
		});
	}
	saveNoteModes(settings: UnisastraSettings, next: Record<string, WritingMode>) {
		const snapshot = structuredClone(settings);
		snapshot.writingMode.noteModes = { ...next };
		return this.enqueueSave(async () => {
			await this.write(snapshot);
			settings.writingMode.noteModes = snapshot.writingMode.noteModes;
		});
	}
}
