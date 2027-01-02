// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import RestoreCursorPosition from "@/capabilities/features/restore-cursor-position/restore-cursor-position";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import type UnisastraCore from "@/lib";
import { PluginSettingsWriter } from "@/settings-writer";

vi.mock("obsidian", () => ({}));

function setup(write: (position: unknown) => Promise<void>) {
	const settings = structuredClone(DEFAULT_SETTINGS);
	const writer = new PluginSettingsWriter((snapshot) =>
		write(snapshot.restoreCursorPosition.cursorPositions["note.md"]),
	);
	const cm = {} as EditorView;
	const leaf = { view: { editor: { cm }, file: { path: "note.md" } } };
	const feature = new RestoreCursorPosition({
		plugin: { app: { workspace: { getLeavesOfType: () => [leaf] } } },
		saveSettings: () => writer.save(settings),
		settings,
	} as unknown as UnisastraCore);
	return {
		feature,
		moveTo: (anchor: number, head = anchor) =>
			feature.setCursorState(EditorSelection.range(anchor, head), cm),
	};
}

const head = (position: unknown) => (position as { head?: number }).head;

it("writes positions in order, the latest last", async () => {
	const written: unknown[] = [];
	const release: (() => void)[] = [];
	const { feature, moveTo } = setup((position) => {
		written.push(position);
		return new Promise((resolve) => release.push(resolve));
	});
	moveTo(1);
	feature.persistState();
	moveTo(2);
	feature.persistState();
	await vi.waitFor(() => expect(written).toHaveLength(1));
	release[0]();
	await vi.waitFor(() => expect(written).toHaveLength(2));
	expect(written.map(head)).toEqual([1, 2]);
});

it("logs a failed write and still makes the next one", async () => {
	const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
	const write = vi
		.fn<(position: unknown) => Promise<void>>()
		.mockRejectedValueOnce(new Error("disk full"))
		.mockResolvedValue();
	const { feature, moveTo } = setup(write);
	feature.persistState();
	moveTo(7);
	feature.persistState();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(2));
	expect(head(write.mock.calls[1][0])).toBe(7);
	expect(consoleError).toHaveBeenCalledOnce();
});

it("restores a position that went through a save", async () => {
	let stored = "";
	const { feature, moveTo } = setup((position) => {
		stored = JSON.stringify(position);
		return Promise.resolve();
	});
	moveTo(5, 3);
	feature.persistState();
	await vi.waitFor(() => expect(stored).toBe('{"anchor":5,"head":3}'));
	const { main } = feature.createClampedSelection(JSON.parse(stored), 10);
	expect([main.anchor, main.head]).toEqual([5, 3]);
});

it("reads the positions stored by 0.0.1 to 0.0.3", () => {
	const { feature } = setup(() => Promise.resolve());
	const { main } = feature.createClampedSelection({ from: 3, to: 5 }, 10);
	expect([main.from, main.to]).toEqual([3, 5]);
});

it("keeps a saved position inside a note that became shorter", () => {
	const { feature } = setup(() => Promise.resolve());
	const { main } = feature.createClampedSelection(EditorSelection.range(500, 3), 10);
	expect([main.anchor, main.head]).toEqual([10, 3]);
});
