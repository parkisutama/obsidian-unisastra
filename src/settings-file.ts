// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2027 Parkis Utama

import { type DataAdapter, Notice } from "obsidian";
import type { UnisastraSettings } from "@/capabilities/settings";

export type StoredSettings = Partial<UnisastraSettings>;

type ReadResult =
	| { kind: "loaded"; data: StoredSettings }
	| { kind: "missing" }
	/** `safe` is true once the unreadable content also exists in the backup. */
	| { kind: "damaged"; safe: boolean };

/** Keep one exact copy. A different earlier backup is never replaced. */
async function backUp(adapter: DataAdapter, path: string, backup: string): Promise<boolean> {
	try {
		if (await adapter.exists(backup)) {
			return (await adapter.read(backup)) === (await adapter.read(path));
		}
		await adapter.copy(path, backup);
		return true;
	} catch (error) {
		console.error("Unisastra: backing up data.json failed.", error);
		return false;
	}
}

/** Read data.json without letting an unreadable file pass for a new installation. */
export async function readSettingsFile(
	loadData: () => Promise<unknown>,
	adapter: DataAdapter,
	manifestDir: string,
): Promise<ReadResult> {
	const data = await loadData().catch((error: unknown) => {
		console.error("Unisastra: reading data.json failed.", error);
	});
	if (typeof data === "object" && data !== null && !Array.isArray(data)) {
		return { kind: "loaded", data };
	}
	const path = `${manifestDir}/data.json`;
	if (!(await adapter.exists(path))) {
		return { kind: "missing" };
	}
	const safe = await backUp(adapter, path, `${path}.bak`);
	new Notice(
		safe
			? "Unisastra could not read its settings. The damaged file was kept as data.json.bak in the plugin folder."
			: "Unisastra could not read or back up its settings. Changes will not be saved in this session. Check data.json and data.json.bak in the plugin folder.",
		0,
	);
	return { kind: "damaged", safe };
}
