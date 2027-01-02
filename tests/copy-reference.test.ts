// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorState } from "@codemirror/state";
import type { Editor, MarkdownFileInfo } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CopyBlockEmbed } from "@/capabilities/commands/copy-block-embed";
import { CopyBlockLink } from "@/capabilities/commands/copy-block-link";
import { copyReference } from "@/capabilities/commands/copy-reference";
import type UnisastraCore from "@/lib";

const notices = vi.hoisted(() => [] as string[]);
vi.mock("obsidian", () => ({
	Notice: class {
		constructor(message: string) {
			notices.push(message);
		}
	},
}));

const FAILED = "Could not copy to the clipboard. Try again.";

function windowWith(writeText?: (text: string) => Promise<void>): Window {
	return { navigator: writeText ? { clipboard: { writeText } } : {} } as unknown as Window;
}

beforeEach(() => {
	notices.length = 0;
	vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("copyReference", () => {
	it("says nothing until the write settles, then reports one success", async () => {
		let settle = () => {};
		const write = new Promise<void>((resolve) => {
			settle = resolve;
		});
		const copied = copyReference(
			windowWith(() => write),
			"[[a#^b]]",
		);
		await Promise.resolve();
		expect(notices).toEqual([]);
		settle();
		expect(await copied).toBe(true);
		expect(notices).toEqual(["Copied: [[a#^b]]"]);
	});

	it.each([
		["rejected", windowWith(() => Promise.reject(new Error("denied")))],
		["unavailable", windowWith()],
	])("reports one failure when the clipboard is %s", async (_case, win) => {
		expect(await copyReference(win, "x")).toBe(false);
		expect(notices).toEqual([FAILED]);
	});
});

describe.each([
	["link", CopyBlockLink, "[["],
	["embed", CopyBlockEmbed, "![["],
])("copy block %s", (_name, Command, prefix) => {
	function setup(writeText: (text: string) => Promise<void>, file: { basename: string } | null) {
		let state = EditorState.create({ doc: "- item" });
		let changes = 0;
		const cm = {
			get state() {
				return state;
			},
			dispatch(spec: Parameters<EditorState["update"]>[0]) {
				state = state.update(spec).state;
				changes++;
			},
			// The editor sits in a popout: only its own window may be asked to copy.
			dom: { ownerDocument: { defaultView: windowWith(writeText) } },
		};
		let run: ((editor: Editor, view: MarkdownFileInfo) => unknown) | undefined;
		const tm = {
			plugin: {
				addCommand: (command: { editorCallback: typeof run }) => {
					run = command.editorCallback;
				},
			},
		} as unknown as UnisastraCore;
		new Command(tm).load();
		return {
			changes: () => changes,
			doc: () => state.doc.toString(),
			run: async () => {
				await run?.({ cm } as unknown as Editor, { file } as unknown as MarkdownFileInfo);
				await vi.waitFor(() => undefined);
			},
		};
	}

	it("leaves the note alone when there is no file", async () => {
		const write = vi.fn(() => Promise.resolve());
		const command = setup(write, null);
		await command.run();
		expect(command.doc()).toBe("- item");
		expect(write).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	it("keeps the same block ID when a failed copy is retried", async () => {
		const write = vi
			.fn<(text: string) => Promise<void>>()
			.mockRejectedValueOnce(new Error("denied"))
			.mockResolvedValue();
		const command = setup(write, { basename: "Note" });
		await command.run();
		expect(notices).toEqual([FAILED]);
		await command.run();
		const id = command.doc().split("^")[1];
		const reference = `${prefix}Note#^${id}]]`;
		expect(write.mock.calls).toEqual([[reference], [reference]]);
		expect(notices).toEqual([FAILED, `Copied: ${reference}`]);
		expect(command.changes()).toBe(1);
	});
});
