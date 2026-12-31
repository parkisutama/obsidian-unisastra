// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { PluginSettingsWriter } from "@/settings-writer";

it.each([true, false])(
	"cursor and fold writes see only committed note modes (success=%s)",
	async (success) => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		const write = vi.fn().mockResolvedValue(undefined);
		if (!success) write.mockRejectedValueOnce(new Error("disk"));
		const writer = new PluginSettingsWriter(write);
		const save = writer.saveNoteModes(settings, { "a.md": "idea" });
		const regular = writer.save(settings);
		expect(settings.writingMode.noteModes).toEqual({});
		if (success) await save;
		else await expect(save).rejects.toThrow("disk");
		await regular;
		const expected = success ? { "a.md": "idea" } : {};
		expect(settings.writingMode.noteModes).toEqual(expected);
		expect(write.mock.calls[1][0].writingMode.noteModes).toEqual(expected);
	},
);
