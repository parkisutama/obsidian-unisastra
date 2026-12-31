// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorState } from "@codemirror/state";
import { Platform } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getCommands } from "@/capabilities/commands";
import { MOBILE_COMMAND_IDS } from "@/capabilities/commands/mobile-commands";
import SetWritingModeCommand from "@/capabilities/commands/set-writing-mode";
import { toolbarActionCommands } from "@/capabilities/commands/toolbar-actions";
import type UnisastraCore from "@/lib";

vi.mock("obsidian", () => ({
	ItemView: class {},
	Notice: class {},
	MarkdownView: class {},
	Platform: { isMobile: false },
}));

afterEach(() => {
	Platform.isMobile = false;
});

// Commands only read feature handles from the core while being built; any property answers.
function stubCore(registered: string[] = []): UnisastraCore {
	const addCommand = (command: { id: string }) => {
		registered.push(command.id);
	};
	const stub: unknown = new Proxy(() => undefined, {
		get: (_target, prop) => (prop === "plugin" ? { addCommand } : stub),
	});
	return stub as UnisastraCore;
}

describe("getCommands", () => {
	const keys = Object.keys(getCommands(stubCore()));

	it("no longer offers editor list commands that Obsidian Smart lists replace", () => {
		for (const id of ["indent-list-item", "outdent-list-item", "move-list-up", "move-list-down"]) {
			expect(keys).not.toContain(id);
		}
	});

	it("keeps the focus and outline commands", () => {
		expect(keys).toEqual(expect.arrayContaining(["zoom-in", "reveal-active-outline-node"]));
	});

	it("registers every command with Obsidian when loaded", () => {
		const registered: string[] = [];
		for (const command of Object.values(getCommands(stubCore(registered)))) {
			command.load();
		}
		expect(new Set(registered).size).toBe(registered.length);
		expect(registered).toEqual(
			expect.arrayContaining([
				"outline-filter-all",
				"outline-filter-branch",
				"outline-filter-tasks",
				"outline-filter-cycle",
				"reveal-active-outline-node",
				"move-typewriter-up",
				"move-typewriter-down",
			]),
		);
	});
});

describe("TB-03 mobile commands", () => {
	const ids = Object.values(getCommands(stubCore())).map((command) => command.commandKey);

	it("allowlist mobile tepat 28 ID, all registered under their existing names", () => {
		expect([...MOBILE_COMMAND_IDS].sort()).toEqual(
			[
				...["idea", "writing", "editing", "normal", "none"].map((m) => `set-writing-mode-${m}`),
				...["bold", "italic", "strikethrough", "inline-code", "highlight", "insert-link"].map(
					(name) => `floaty-${name}`,
				),
				...["1", "2", "3", "4", "plain"].map((level) => `floaty-heading-${level}`),
				...["note", "tip", "warning", "important", "caution"].map((id) => `floaty-callout-${id}`),
				"set-writing-mode-journaling",
				"new-journal-entry",
				"set-journal-duration",
				"open-journal-today",
				"start-journal-activity",
				"finish-journal-activity",
				"log-finished-activity",
			].sort(),
		);
		expect(MOBILE_COMMAND_IDS.size).toBe(28);
		expect(ids).toEqual(expect.arrayContaining([...MOBILE_COMMAND_IDS, "manage-callouts"]));
	});

	function command(id: string, current = true) {
		let state = EditorState.create({ doc: "hello", selection: { anchor: 0, head: 5 } });
		const dispatch = vi.fn((spec: Parameters<EditorState["update"]>[0]) => {
			state = state.update(spec).state;
		});
		const target = vi.fn(() => ({
			get state() {
				return state;
			},
			dispatch,
			policy: () => ({ enabled: true, current, hemingway: false, smartUrl: false, visible: null }),
		}));
		let allowed = true;
		let run!: (checking: boolean, editor: unknown) => boolean;
		const tm = {
			plugin: {
				addCommand: (c: { editorCheckCallback: typeof run; id: string }) => {
					if (c.id === id) run = c.editorCheckCallback;
				},
			},
			toolbar: { target, platformAllowed: () => allowed },
		};
		for (const item of toolbarActionCommands(tm as never)) item.load();
		return {
			dispatch,
			run,
			target,
			text: () => state.doc.toString(),
			disallow: () => {
				allowed = false;
			},
		};
	}

	it.each([false, true])("checking tanpa edit, then one edit (mobile: %s)", (mobile) => {
		Platform.isMobile = mobile;
		const bold = command("floaty-bold");
		expect(bold.run(true, { cm: {} })).toBe(true);
		expect(bold.target).not.toHaveBeenCalled();
		expect(bold.run(false, { cm: {} })).toBe(true);
		expect(bold.text()).toBe("**hello**");
	});

	it("eksekusi hanya pada target aktif yang memenuhi guard", () => {
		Platform.isMobile = true;
		const stale = command("floaty-bold", false);
		stale.run(false, { cm: {} });
		expect(stale.dispatch).not.toHaveBeenCalled();
		const off = command("floaty-bold");
		off.disallow();
		expect(off.run(true, { cm: {} })).toBe(false);
		expect(off.run(false, { cm: {} })).toBe(false);
		expect(off.dispatch).not.toHaveBeenCalled();
	});
});

it("TB-03 offers mode commands only on an enabled platform", () => {
	const addCommand = vi.fn(),
		select = vi.fn(),
		target = {};
	let allowed = false;
	const tm = {
		plugin: { addCommand },
		toolbar: { platformAllowed: () => allowed },
		writingModeContext: { captureActive: () => target, validate: () => true },
		writingModes: { select },
	};
	new SetWritingModeCommand(tm as never, "idea", "Idea").load();
	const { checkCallback } = addCommand.mock.calls[0][0];
	expect(checkCallback(true)).toBe(false);
	expect(checkCallback(false)).toBe(false);
	expect(select).not.toHaveBeenCalled();
	allowed = true;
	expect(checkCallback(true)).toBe(true);
	expect(select).not.toHaveBeenCalled();
	checkCallback(false);
	expect(select).toHaveBeenCalledWith(target, "idea");
});
