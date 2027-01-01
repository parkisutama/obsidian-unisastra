// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCommands } from "@/capabilities/commands";
import { journalCommands } from "@/capabilities/commands/journal";
import { MOBILE_COMMAND_IDS } from "@/capabilities/commands/mobile-commands";
import {
	type CreatePrompt,
	openCreateModal,
	openTodayJournal,
} from "@/capabilities/features/journaling/open-today";
import type { DailySource } from "@/capabilities/features/journaling/resolve";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { FakeDocument, type FakeElement } from "./fixtures/toolbar-dom";

const notices = vi.hoisted(() => [] as string[]);
const modals = vi.hoisted(() => [] as unknown[]);
const host = vi.hoisted(() => ({ contentEl: null as unknown }));
vi.mock("obsidian", () => ({
	ItemView: class {},
	MarkdownView: class {},
	Modal: class {
		contentEl = host.contentEl;
		title = "";
		closed = 0;
		onClose = () => {};
		constructor() {
			modals.push(this);
		}
		setTitle(title: string) {
			this.title = title;
		}
		open() {}
		close() {
			this.closed++;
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
}));

const obsidian = await import("obsidian");
const FileClass = obsidian.TFile as unknown as new (path: string) => { path: string };
const FolderClass = obsidian.TFolder as unknown as new (path: string) => { path: string };

beforeEach(() => {
	notices.length = 0;
	modals.length = 0;
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const PATH = "Daily/2027-01-01.md";
const noon = () => new Date(2027, 0, 1, 12, 0);

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function source(id: "core" | "navigator", path: string | null): DailySource {
	return {
		id,
		unavailable: () => (path === null ? `${id} is off` : null),
		match: () => null,
		pathFor: () => path as string,
	};
}

interface Leaf {
	type: string;
	file: string;
	getViewState(): { type: string; state: { file: string } };
	openFile: ReturnType<typeof vi.fn>;
}

function setup({ files = [] as string[], folders = ["Daily"] } = {}) {
	const entries = new Map<string, { path: string }>();
	for (const path of folders) entries.set(path, new FolderClass(path));
	for (const path of files) entries.set(path, new FileClass(path));

	const leaves: Leaf[] = [];
	const leaf = (file = "", type = "markdown"): Leaf => {
		const made: Leaf = {
			type,
			file,
			getViewState: () => ({ type: made.type, state: { file: made.file } }),
			openFile: vi.fn(async (opened: { path: string }) => {
				made.file = opened.path;
			}),
		};
		leaves.push(made);
		return made;
	};
	const main = leaf("Other.md");

	const vault = {
		getAbstractFileByPath: (path: string) => entries.get(path) ?? null,
		getAllLoadedFiles: () => [...entries.values()],
		create: vi.fn(async (path: string, _data: string) => {
			if (entries.has(path)) throw new Error("File already exists.");
			const file = new FileClass(path);
			entries.set(path, file);
			return file;
		}),
		createFolder: vi.fn(),
		modify: vi.fn(),
		process: vi.fn(),
		append: vi.fn(),
		delete: vi.fn(),
		rename: vi.fn(),
	};
	const workspace = {
		current: main,
		getLeaf: vi.fn((_newLeaf: boolean) => workspace.current),
		getMostRecentLeaf: () => workspace.current,
		iterateAllLeaves: (each: (item: Leaf) => void) => {
			leaves.forEach(each);
		},
		revealLeaf: vi.fn(async (_leaf: Leaf) => {}),
		setActiveLeaf: vi.fn((next: Leaf, _params: unknown) => {
			workspace.current = next;
		}),
	};
	const settings = structuredClone(DEFAULT_SETTINGS);
	const unloads: (() => void)[] = [];
	const addCommand = vi.fn();
	const dailySources = {
		core: source("core", null),
		navigator: source("navigator", null),
	};
	let allowed = true;
	const tm = {
		settings,
		dailySources,
		toolbar: { platformAllowed: () => allowed },
		plugin: {
			addCommand,
			register: (cb: () => void) => unloads.push(cb),
			app: { vault, workspace },
		},
	} as never;

	return {
		tm,
		settings,
		dailySources,
		entries,
		vault,
		workspace,
		leaves,
		leaf,
		main,
		addCommand,
		disallow: () => {
			allowed = false;
		},
		unload: () => {
			for (const cb of unloads) cb();
		},
		writes: () =>
			[vault.create, vault.createFolder, vault.modify, vault.process, vault.append, vault.delete]
				.concat(vault.rename)
				.reduce((sum, spy) => sum + spy.mock.calls.length, 0),
		add: (path: string) => entries.set(path, new FileClass(path)),
	};
}

type Setup = ReturnType<typeof setup>;

const yes = () => vi.fn<CreatePrompt>(async () => true);
const no = () => vi.fn<CreatePrompt>(async () => false);
const run = (s: Setup, prompt: CreatePrompt = no(), now = noon) =>
	openTodayJournal(s.tm, prompt, now);

/** A prompt left open until the test answers it */
function pending() {
	const answer = deferred<boolean>();
	const asked = deferred<void>();
	const prompt = vi.fn<CreatePrompt>(() => {
		asked.resolve();
		return answer.promise;
	});
	return { prompt, asked: asked.promise, answer: answer.resolve };
}

function expectNothingOpened(s: Setup, reason: RegExp) {
	expect(notices).toEqual([expect.stringMatching(reason)]);
	expect(s.writes()).toBe(0);
	for (const item of s.leaves) expect(item.openFile).not.toHaveBeenCalled();
}

describe("JM-06 today's path", () => {
	it.each([
		["just after midnight", new Date(2027, 0, 1, 0, 0, 30), "Daily/2027-01-01.md"],
		["just before midnight", new Date(2027, 0, 1, 23, 59, 30), "Daily/2027-01-01.md"],
	])("uses the local calendar date %s", async (_name, date, path) => {
		const s = setup({ files: [path] });
		await run(s, no(), () => date);
		expect(s.main.file).toBe(path);
	});

	it("reads the local date fields, never the UTC ones", async () => {
		const s = setup({ files: [PATH] });
		const date = noon();
		vi.spyOn(date, "getUTCDate").mockReturnValue(31);
		vi.spyOn(date, "toISOString").mockReturnValue("2026-12-31T17:00:00.000Z");
		await run(s, no(), () => date);
		expect(s.main.file).toBe(PATH);
	});

	it("reads the clock on every call", async () => {
		const s = setup({ files: [PATH, "Daily/2027-01-02.md"] });
		await run(s);
		await run(s, no(), () => new Date(2027, 0, 2, 0, 1));
		expect(s.main.file).toBe("Daily/2027-01-02.md");
	});

	it("uses the system clock by default", async () => {
		vi.useFakeTimers({ now: noon() });
		try {
			const s = setup({ files: [PATH] });
			await openTodayJournal(s.tm);
			expect(s.main.file).toBe(PATH);
		} finally {
			vi.useRealTimers();
		}
	});

	it("works with auto-detect off", async () => {
		const s = setup({ files: [PATH] });
		s.settings.journaling.autoDetect = false;
		await run(s);
		expect(s.main.file).toBe(PATH);
	});

	it("explains conflicting sources like the settings preview and opens nothing", async () => {
		const s = setup({ files: [PATH] });
		s.settings.journaling.source = "auto";
		s.dailySources.core = source("core", PATH);
		s.dailySources.navigator = source("navigator", "Journal/2027-01-01.md");
		const prompt = yes();
		await run(s, prompt);
		expectNothingOpened(
			s,
			/Daily notes \(core\) and Notebook Navigator disagree: Daily\/2027-01-01\.md and Journal\/2027-01-01\.md\. Choose one source\./,
		);
		expect(prompt).not.toHaveBeenCalled();
	});

	it("explains an unavailable source and does not fall back", async () => {
		const s = setup({ files: [PATH] });
		s.settings.journaling.source = "core";
		const prompt = yes();
		await run(s, prompt);
		expectNothingOpened(s, /source "core" unavailable: core is off\./);
		expect(prompt).not.toHaveBeenCalled();
	});
});

describe("JM-06 existing note", () => {
	it("opens it in the most recent leaf without writing", async () => {
		const s = setup({ files: [PATH] });
		const prompt = yes();
		await run(s, prompt);
		expect(s.workspace.getLeaf).toHaveBeenCalledWith(false);
		expect(s.main.openFile).toHaveBeenCalledTimes(1);
		expect(s.workspace.setActiveLeaf).toHaveBeenCalledWith(s.main, { focus: true });
		expect(prompt).not.toHaveBeenCalled();
		expect(s.writes()).toBe(0);
		expect(notices).toEqual([]);
	});

	it("reveals a leaf that already shows it, in any window", async () => {
		const s = setup({ files: [PATH] });
		const popout = s.leaf(PATH);
		await run(s);
		expect(s.workspace.revealLeaf).toHaveBeenCalledWith(popout);
		expect(s.workspace.setActiveLeaf).toHaveBeenCalledWith(popout, { focus: true });
		expect(popout.openFile).not.toHaveBeenCalled();
		expect(s.main.openFile).not.toHaveBeenCalled();
	});

	it("stays on the current leaf when it is one of several showing the note", async () => {
		const s = setup({ files: [PATH] });
		s.leaf(PATH);
		s.workspace.current = s.leaf(PATH);
		const current = s.workspace.current;
		await run(s);
		expect(s.workspace.setActiveLeaf).toHaveBeenCalledWith(current, { focus: true });
	});

	it("does not mistake a side view of the note for the note", async () => {
		const s = setup({ files: [PATH] });
		s.leaf(PATH, "backlink");
		await run(s);
		expect(s.main.openFile).toHaveBeenCalledTimes(1);
	});

	it("refuses a folder at the path", async () => {
		const s = setup({ folders: ["Daily", PATH] });
		const prompt = yes();
		await run(s, prompt);
		expectNothingOpened(s, /is a folder/);
		expect(prompt).not.toHaveBeenCalled();
	});

	it.each(["daily/2027-01-01.md", "Daily/2027-01-01.MD"])(
		"refuses instead of duplicating %s",
		async (other) => {
			const s = setup({ files: [other] });
			const prompt = yes();
			await run(s, prompt);
			expectNothingOpened(s, /letter case/);
			expect(notices[0]).toContain(other);
			expect(prompt).not.toHaveBeenCalled();
		},
	);
});

describe("JM-06 missing note, custom source", () => {
	it("asks with the full path, then creates one empty note and opens it", async () => {
		const s = setup();
		const prompt = yes();
		await run(s, prompt);
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(prompt.mock.calls[0]?.[1]).toBe(PATH);
		expect(s.vault.create.mock.calls).toEqual([[PATH, ""]]);
		expect(s.writes()).toBe(1);
		expect(s.main.file).toBe(PATH);
		expect(notices).toEqual([]);
	});

	it("does nothing on cancel", async () => {
		const s = setup();
		const prompt = no();
		await run(s, prompt);
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(s.writes()).toBe(0);
		expect(s.main.openFile).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	it("creates in the vault root without needing a folder", async () => {
		const s = setup({ folders: [] });
		s.settings.journaling.folder = "";
		await run(s, yes());
		expect(s.vault.create.mock.calls).toEqual([["2027-01-01.md", ""]]);
	});

	it("never creates a missing folder and does not ask", async () => {
		const s = setup({ folders: [] });
		const prompt = yes();
		await run(s, prompt);
		expectNothingOpened(s, /Folder "Daily" does not exist/);
		expect(prompt).not.toHaveBeenCalled();
	});

	it.each<[string, (s: Setup) => void, RegExp]>([
		["the folder disappears", (s) => s.entries.delete("Daily"), /Folder "Daily" does not exist/],
		["a folder takes the path", (s) => s.entries.set(PATH, new FolderClass(PATH)), /is a folder/],
		["a differently cased note appears", (s) => s.add("daily/2027-01-01.md"), /letter case/],
		["the source changes", (s) => (s.settings.journaling.source = "auto"), /changed/],
		["the pattern changes", (s) => (s.settings.journaling.pattern = "D-M-YYYY"), /changed/],
		["the folder setting changes", (s) => (s.settings.journaling.folder = "Daily/"), /changed/],
	])("creates nothing when %s during the dialog", async (_name, change, reason) => {
		const s = setup();
		const { prompt, asked, answer } = pending();
		const running = run(s, prompt);
		await asked;
		change(s);
		answer(true);
		await running;
		expect(prompt).toHaveBeenCalledTimes(1);
		expectNothingOpened(s, reason);
	});

	it("creates nothing when midnight passes during the dialog", async () => {
		const s = setup();
		let date = new Date(2027, 0, 1, 23, 59);
		const { prompt, asked, answer } = pending();
		const running = run(s, prompt, () => date);
		await asked;
		date = new Date(2027, 0, 2, 0, 0);
		answer(true);
		await running;
		expectNothingOpened(s, /date or journal settings changed/);
	});

	it("opens a note that appeared during the dialog instead of creating", async () => {
		const s = setup();
		const { prompt, asked, answer } = pending();
		const running = run(s, prompt);
		await asked;
		s.add(PATH);
		answer(true);
		await running;
		expect(s.writes()).toBe(0);
		expect(s.main.file).toBe(PATH);
	});

	it("opens the note that won a create race, with one create call", async () => {
		const s = setup();
		s.vault.create.mockImplementationOnce(async (path) => {
			s.add(path);
			throw new Error("File already exists.");
		});
		await run(s, yes());
		expect(s.vault.create).toHaveBeenCalledTimes(1);
		expect(s.writes()).toBe(1);
		expect(s.main.file).toBe(PATH);
		expect(notices).toEqual([]);
	});

	it("reports a failed create without retrying", async () => {
		const s = setup();
		vi.spyOn(console, "error").mockImplementation(() => {});
		s.vault.create.mockRejectedValueOnce(new Error("disk full"));
		await run(s, yes());
		expect(s.vault.create).toHaveBeenCalledTimes(1);
		expectNotice(/Could not create Daily\/2027-01-01\.md/);
		expect(s.main.openFile).not.toHaveBeenCalled();
	});
});

function expectNotice(reason: RegExp) {
	expect(notices).toEqual([expect.stringMatching(reason)]);
}

describe("JM-06 missing note, other sources", () => {
	it.each<[string, "core" | "navigator" | "auto", RegExp]>([
		["Core", "core", /from Daily notes \(core\): Daily\/2027-01-01\.md/],
		["Navigator", "navigator", /from Notebook Navigator: Daily\/2027-01-01\.md/],
		["Auto", "auto", /from Daily notes \(core\) or Notebook Navigator: Daily\/2027-01-01\.md/],
	])("only explains where to create it with %s", async (_name, choice, reason) => {
		const s = setup();
		s.settings.journaling.source = choice;
		s.dailySources.core = source("core", PATH);
		s.dailySources.navigator = source("navigator", PATH);
		const prompt = yes();
		await run(s, prompt);
		expectNothingOpened(s, reason);
		expect(prompt).not.toHaveBeenCalled();
	});

	it("still opens an existing Core note", async () => {
		const s = setup({ files: [PATH] });
		s.settings.journaling.source = "core";
		s.dailySources.core = source("core", PATH);
		await run(s);
		expect(s.main.file).toBe(PATH);
		expect(s.writes()).toBe(0);
	});
});

describe("JM-A3 two actions at once", () => {
	it("shares one dialog and one create across two windows", async () => {
		const s = setup();
		const { prompt, answer } = pending();
		const first = run(s, prompt);
		const popout = s.leaf("Else.md");
		s.workspace.current = popout;
		const second = run(s, prompt);
		answer(true);
		await Promise.all([first, second]);
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(s.vault.create).toHaveBeenCalledTimes(1);
		expect(s.main.openFile.mock.calls.length + popout.openFile.mock.calls.length).toBe(1);
		expect(notices).toEqual([]);
	});

	it("opens an existing note in one leaf only", async () => {
		const s = setup({ files: [PATH] });
		await Promise.all([run(s), run(s)]);
		expect(s.main.openFile).toHaveBeenCalledTimes(1);
	});

	it.each<[string, (s: Setup) => CreatePrompt]>([
		["cancel", () => no()],
		[
			"a dialog error",
			() => async () => {
				throw new Error("boom");
			},
		],
		[
			"a create error",
			(s) => {
				s.vault.create.mockRejectedValueOnce(new Error("disk full"));
				return yes();
			},
		],
	])("releases the guard after %s", async (_name, arrange) => {
		const s = setup();
		vi.spyOn(console, "error").mockImplementation(() => {});
		await run(s, arrange(s));
		const prompt = yes();
		await run(s, prompt);
		expect(prompt).toHaveBeenCalledTimes(1);
		expect(s.main.file).toBe(PATH);
	});

	it("releases the guard after success and after an open error", async () => {
		const s = setup({ files: [PATH] });
		vi.spyOn(console, "error").mockImplementation(() => {});
		s.main.openFile.mockRejectedValueOnce(new Error("boom"));
		await run(s);
		expectNotice(/Could not open today's journal/);
		await run(s);
		s.main.file = "Other.md";
		await run(s);
		expect(s.main.openFile).toHaveBeenCalledTimes(3);
	});
});

describe("unload", () => {
	it("aborts an open dialog and creates nothing", async () => {
		const s = setup();
		const { prompt, asked, answer } = pending();
		const running = run(s, prompt);
		await asked;
		const signal = prompt.mock.calls[0]?.[2];
		expect(signal?.aborted).toBe(false);
		s.unload();
		expect(signal?.aborted).toBe(true);
		answer(true);
		await running;
		expect(s.writes()).toBe(0);
		expect(s.main.openFile).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});
});

describe("create dialog", () => {
	function dialog(signal = new AbortController().signal) {
		const doc = new FakeDocument();
		const contentEl = doc.createElement();
		host.contentEl = contentEl;
		const opener = { focus: vi.fn(), isConnected: true };
		vi.stubGlobal("activeDocument", { activeElement: opener });
		const focused: FakeElement[] = [];
		const create = doc.createElement.bind(doc);
		vi.spyOn(doc, "createElement").mockImplementation((...args) => {
			const el = create(...args);
			vi.spyOn(el, "focus").mockImplementation(() => {
				focused.push(el);
			});
			return el;
		});
		const result = openCreateModal({} as never, PATH, signal);
		const modal = modals[0] as { title: string; closed: number; close: () => void } | undefined;
		const button = (text: string) =>
			contentEl.all().find((el) => el.textContent === text) as FakeElement;
		return { contentEl, focused, modal, opener, result, button };
	}

	it("names the path, focuses Create and confirms on click", async () => {
		const d = dialog();
		expect(d.modal?.title).toBe("Create today's journal?");
		expect(d.contentEl.all().some((el) => el.textContent.includes(PATH))).toBe(true);
		expect(d.focused).toEqual([d.button("Create")]);
		d.button("Create").emit("click", {} as never);
		await expect(d.result).resolves.toBe(true);
		expect(d.modal?.closed).toBe(1);
		expect(d.opener.focus).toHaveBeenCalled();
	});

	it.each(["Cancel", "Escape"])("resolves false on %s and returns focus", async (how) => {
		const d = dialog();
		if (how === "Cancel") d.button("Cancel").emit("click", {} as never);
		else d.modal?.close(); // Obsidian closes a modal on Escape
		await expect(d.result).resolves.toBe(false);
		expect(d.opener.focus).toHaveBeenCalled();
	});

	it("ignores a held Enter key", () => {
		const d = dialog();
		const preventDefault = vi.fn();
		d.button("Create").parent?.emit("keydown", {
			key: "Enter",
			repeat: true,
			preventDefault,
		} as never);
		expect(preventDefault).toHaveBeenCalled();
	});

	it("closes on unload", async () => {
		const controller = new AbortController();
		const d = dialog(controller.signal);
		controller.abort();
		await expect(d.result).resolves.toBe(false);
		expect(d.modal?.closed).toBe(1);
	});
});

describe("open-journal-today command", () => {
	function command(s: Setup) {
		for (const item of journalCommands(s.tm)) item.load();
		return s.addCommand.mock.calls
			.map(([registered]) => registered)
			.find((registered) => registered.id === "open-journal-today");
	}

	it("is registered, needs no editor and joins the mobile toolbar for JM-T13", () => {
		const stub: unknown = new Proxy(() => undefined, { get: () => stub });
		expect(Object.keys(getCommands(stub as never))).toContain("open-journal-today");
		expect(MOBILE_COMMAND_IDS.has("open-journal-today")).toBe(true);
		const registered = command(setup());
		expect(registered.name).toBe("Open today's journal");
		expect(registered.checkCallback).toBeTypeOf("function");
		expect(registered.editorCheckCallback).toBeUndefined();
	});

	it("has no side effect while checking, then opens", async () => {
		vi.useFakeTimers({ now: noon() });
		try {
			const s = setup({ files: [PATH] });
			const registered = command(s);
			expect(registered.checkCallback(true)).toBe(true);
			expect(s.workspace.getLeaf).not.toHaveBeenCalled();
			expect(registered.checkCallback(false)).toBe(true);
			await vi.waitFor(() => expect(s.main.file).toBe(PATH));
		} finally {
			vi.useRealTimers();
		}
	});

	it("is refused on a disallowed platform, from the command and from the function", async () => {
		const s = setup({ files: [PATH] });
		const registered = command(s);
		s.disallow();
		expect(registered.checkCallback(false)).toBe(false);
		await run(s);
		expect(s.main.openFile).not.toHaveBeenCalled();
	});
});
