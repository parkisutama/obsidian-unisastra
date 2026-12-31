// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { undoDepth } from "@codemirror/commands";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { journalCommands } from "@/capabilities/commands/journal";
import {
	finishActivity,
	logFinished,
	startActivity,
} from "@/capabilities/features/journaling/flow";
import { openTodayJournal } from "@/capabilities/features/journaling/open-today";
import { runOnToday } from "@/capabilities/features/journaling/route";
import { journalWorkspace } from "./fixtures/journal-workspace";
import { FakeDocument } from "./fixtures/toolbar-dom";

const notices = vi.hoisted(() => [] as string[]);
const modals = vi.hoisted(() => [] as { close: () => void }[]);
const host = vi.hoisted(() => ({ contentEl: null as unknown }));
vi.mock("obsidian", () => ({
	editorInfoField: {},
	ItemView: class {},
	MarkdownView: class {},
	Modal: class {
		contentEl = host.contentEl;
		onClose = () => {};
		constructor() {
			modals.push(this);
		}
		setTitle() {}
		open() {}
		close() {
			this.onClose();
		}
	},
	Notice: class {
		constructor(text: string) {
			notices.push(text);
		}
	},
	Platform: { isMobile: false, isDesktop: true },
	TFile: class {
		constructor(readonly path: string) {}
	},
	TFolder: class {
		constructor(readonly path: string) {}
	},
	setIcon: () => {},
}));

const PATH = "Daily/2027-01-01.md";

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date(2027, 0, 1, 8, 15));
	const doc = new FakeDocument();
	host.contentEl = doc.createElement();
	vi.stubGlobal("activeDocument", doc);
});
afterEach(() => {
	notices.length = 0;
	modals.length = 0;
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

function setup({ today = "" as string | null } = {}) {
	const w = journalWorkspace();
	w.note("Other.md", "other");
	if (today !== null) w.note(PATH, today);
	return w;
}
type Setup = ReturnType<typeof setup>;

interface Registered {
	id: string;
	name: string;
	checkCallback?: (checking: boolean) => boolean;
	editorCheckCallback?: unknown;
}

function commands(w: Setup) {
	for (const command of journalCommands(w.tm)) command.load();
	return new Map(
		(w.core.plugin.addCommand.mock.calls as unknown as [Registered][]).map(([command]) => [
			command.id,
			command,
		]),
	);
}
const press = (w: Setup, id: string) => commands(w).get(id)?.checkCallback?.(false);

/** openFile held open until the test releases it */
function slowOpen(pane: ReturnType<Setup["open"]>) {
	const original = pane.leaf.openFile.getMockImplementation() as (file: {
		path: string;
	}) => Promise<void>;
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	pane.leaf.openFile.mockImplementation(async (file) => {
		await gate;
		await original(file);
	});
	return release;
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("JF-01 commands", () => {
	it.each([
		["start-journal-activity", "Start journal activity"],
		["finish-journal-activity", "Finish journal activity"],
		["log-finished-activity", "Log finished activity"],
	])("registers %s without requiring an editor", (id, name) => {
		const w = setup();
		const command = commands(w).get(id);
		expect(command?.name).toBe(name);
		expect(command?.editorCheckCallback).toBeUndefined();
		// No pane at all.
		expect(command?.checkCallback?.(true)).toBe(true);
		w.settings.general.enabledPlatforms = "mobile";
		expect(command?.checkCallback?.(true)).toBe(false);
		expect(command?.checkCallback?.(false)).toBe(false);
	});

	it("checking does nothing", () => {
		const w = setup();
		const pane = w.open("Other.md");
		commands(w).get("start-journal-activity")?.checkCallback?.(true);
		expect(pane.leaf.openFile).not.toHaveBeenCalled();
		expect(pane.text()).toBe("other");
	});

	it("starts, finishes and logs from the hotkeys", async () => {
		const w = setup();
		const pane = w.open(PATH);
		press(w, "start-journal-activity");
		await settle();
		expect(pane.text()).toBe("- [ ] 08:15 ");
		vi.setSystemTime(new Date(2027, 0, 1, 8, 45));
		press(w, "finish-journal-activity");
		await settle();
		expect(pane.text()).toBe("- [x] 08:15–08:45 \n  - ");
		vi.setSystemTime(new Date(2027, 0, 1, 9, 0));
		press(w, "log-finished-activity");
		await settle();
		expect(pane.text()).toBe("- [x] 08:15–08:45 \n- 08:45–09:00 ");
		expect(notices).toEqual([]);
	});
});

describe("JF-08 the right note", () => {
	it("runs on today's active editor without opening anything", async () => {
		const w = setup();
		const pane = w.open(PATH);
		await runOnToday(w.tm, startActivity);
		expect(pane.text()).toBe("- [ ] 08:15 ");
		expect(pane.leaf.openFile).not.toHaveBeenCalled();
		expect(w.workspace.setActiveLeaf).not.toHaveBeenCalled();
		expect(pane.cm.focus).toHaveBeenCalled();
		expect(undoDepth(pane.cm.state)).toBe(1);
	});

	it("opens today's note from another note, then writes there", async () => {
		const w = setup({ today: "- 07:00 Coffee" });
		const pane = w.open("Other.md");
		await runOnToday(w.tm, startActivity);
		expect(pane.file).toBe(PATH);
		expect(pane.text()).toBe("- 07:00 Coffee\n- [ ] 08:15 ");
		expect(notices).toEqual([]);
	});

	it("uses the pane that already shows today's note and leaves the other alone", async () => {
		const w = setup();
		const other = w.open("Other.md");
		const today = w.open(PATH);
		await runOnToday(w.tm, startActivity);
		expect(today.text()).toBe("- [ ] 08:15 ");
		expect(other.text()).toBe("other");
		expect(other.cm.dispatch).not.toHaveBeenCalled();
		expect(w.activePane()).toBe(today);
		expect(today.cm.focus).toHaveBeenCalled();
	});

	it("runs on a clicked editor that shows today's note", async () => {
		const w = setup();
		const first = w.open(PATH);
		const clicked = w.open(PATH);
		clicked.activate();
		await runOnToday(w.tm, startActivity, clicked.view);
		expect(clicked.text()).toBe("- [ ] 08:15 ");
		expect(first.cm.dispatch).not.toHaveBeenCalled();
	});

	it("loads a deferred pane through opening", async () => {
		const w = setup();
		w.open("Other.md");
		const today = w.open(PATH, { deferred: true });
		await runOnToday(w.tm, startActivity);
		expect(today.text()).toBe("- [ ] 08:15 ");
		expect(notices).toEqual([]);
	});

	it("creates the missing note after confirmation and writes into it", async () => {
		const w = setup({ today: null });
		const pane = w.open("Other.md");
		const running = runOnToday(w.tm, startActivity);
		await settle();
		const buttons = (host.contentEl as ReturnType<FakeDocument["createElement"]>).all();
		buttons.find((el) => el.textContent === "Create")?.click();
		await running;
		expect(pane.text()).toBe("- [ ] 08:15 ");
		expect(notices).toEqual([]);
	});

	it("writes nothing and says nothing more when creation is cancelled", async () => {
		const w = setup({ today: null });
		const pane = w.open("Other.md");
		const running = runOnToday(w.tm, startActivity);
		await settle();
		expect(modals).toHaveLength(1);
		modals[0]?.close();
		await running;
		expect(w.vault.create).not.toHaveBeenCalled();
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	it.each<[string, (w: Setup) => void, RegExp]>([
		[
			"the note is missing for another source",
			(w) => {
				w.settings.journaling.source = "core";
				w.core.dailySources.core = {
					id: "core",
					unavailable: () => null,
					match: () => null,
					pathFor: () => "Daily/missing.md",
				};
			},
			/does not exist yet/,
		],
		[
			"sources disagree",
			(w) => {
				w.settings.journaling.source = "auto";
				for (const [id, path] of [
					["core", "A.md"],
					["navigator", "B.md"],
				] as const) {
					w.core.dailySources[id] = {
						id,
						unavailable: () => null,
						match: () => null,
						pathFor: () => path,
					};
				}
			},
			/disagree/,
		],
		[
			"the folder is missing",
			(w) => {
				w.settings.journaling.folder = "Nowhere";
			},
			/Folder "Nowhere" does not exist/,
		],
		[
			"the path differs in letter case",
			(w) => {
				w.entries.delete(PATH);
				w.note(PATH.toLowerCase());
			},
			/letter case/,
		],
	])("writes nothing, with one notice, when %s", async (_name, arrange, reason) => {
		const w = setup();
		const pane = w.open("Other.md");
		arrange(w);
		await runOnToday(w.tm, startActivity);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([expect.stringMatching(reason)]);
	});

	it("says nothing more when opening fails", async () => {
		const w = setup();
		const pane = w.open("Other.md");
		vi.spyOn(console, "error").mockImplementation(() => {});
		pane.leaf.openFile.mockRejectedValueOnce(new Error("boom"));
		await runOnToday(w.tm, startActivity);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([expect.stringMatching(/Could not open/)]);
	});

	it("refuses reading view with one notice", async () => {
		const w = setup();
		const pane = w.open(PATH, { preview: true });
		await runOnToday(w.tm, startActivity);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([expect.stringMatching(/editing view/)]);
	});

	it("refuses at once when opening yields no editor", async () => {
		const w = setup();
		const pane = w.open("Other.md");
		pane.leaf.openFile.mockImplementation(async (file) => {
			pane.file = file.path;
			pane.ready = false;
		});
		w.workspace.revealLeaf.mockImplementation(async () => {});
		await runOnToday(w.tm, startActivity);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([expect.stringMatching(/editing view/)]);
	});

	it("keeps the refusal of the action itself", async () => {
		const w = setup({ today: "- [ ] 08:00 Reading" });
		w.open("Other.md");
		await runOnToday(w.tm, startActivity);
		expect(notices).toEqual([expect.stringMatching(/already running since 08:00/)]);
	});

	it("keeps the Hemingway refusal", async () => {
		const w = setup();
		const pane = w.open(PATH);
		w.settings.hemingwayMode.isHemingwayModeEnabled = true;
		await runOnToday(w.tm, finishActivity);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([expect.stringMatching(/Hemingway/)]);
	});
});

describe("routing once", () => {
	it("runs a repeated hotkey once while the note is opening", async () => {
		const w = setup();
		const pane = w.open("Other.md");
		const release = slowOpen(pane);
		press(w, "start-journal-activity");
		press(w, "start-journal-activity");
		press(w, "log-finished-activity");
		await settle();
		release();
		await settle();
		expect(pane.leaf.openFile).toHaveBeenCalledTimes(1);
		expect(pane.text()).toBe("- [ ] 08:15 ");
		expect(notices).toEqual([]);
	});

	it("asks for a start time once while the prompt is open", async () => {
		const w = setup();
		w.open(PATH);
		const first = runOnToday(w.tm, logFinished);
		await runOnToday(w.tm, logFinished);
		expect(modals).toHaveLength(1);
		modals[0]?.close();
		await first;
		await runOnToday(w.tm, startActivity);
		expect(notices).toEqual([]);
	});

	it("is free again after a failure", async () => {
		const w = setup();
		const pane = w.open(PATH);
		vi.spyOn(console, "error").mockImplementation(() => {});
		await runOnToday(w.tm, async () => {
			throw new Error("boom");
		});
		await runOnToday(w.tm, startActivity);
		expect(pane.text()).toBe("- [ ] 08:15 ");
	});

	it("writes nothing when the plugin unloads while the note is opening", async () => {
		const w = setup();
		const pane = w.open("Other.md");
		const release = slowOpen(pane);
		const running = runOnToday(w.tm, startActivity);
		await settle();
		w.unload();
		release();
		await running;
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	it("does nothing after unload", async () => {
		const w = setup();
		const pane = w.open(PATH);
		await runOnToday(w.tm, startActivity);
		expect(pane.text()).toBe("- [ ] 08:15 ");
		w.unload();
		pane.cm.dispatch.mockClear();
		await runOnToday(w.tm, finishActivity);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});
});

describe("openTodayJournal result", () => {
	it("tells whether the note was opened", async () => {
		const w = setup();
		w.open("Other.md");
		await expect(openTodayJournal(w.tm)).resolves.toBe(true);
		w.settings.journaling.folder = "Nowhere";
		await expect(openTodayJournal(w.tm)).resolves.toBe(false);
	});
});
