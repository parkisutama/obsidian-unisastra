// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { history, undo, undoDepth } from "@codemirror/commands";
import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { MarkdownView, Platform, type TFile } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notices = vi.hoisted(() => [] as string[]);
const modals = vi.hoisted(() => [] as unknown[]);
const host = vi.hoisted(() => ({ contentEl: null as unknown }));
vi.mock("obsidian", () => ({
	editorInfoField: {},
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
	setIcon: (el: { setAttribute: (key: string, value: string) => void }, icon: string) =>
		el.setAttribute("data-icon", icon),
}));

const obsidian = await import("obsidian");
const FileClass = obsidian.TFile as unknown as new (path: string) => { path: string };
const FolderClass = obsidian.TFolder as unknown as new (path: string) => { path: string };

import { journalCommands } from "@/capabilities/commands/journal";
import { MOBILE_COMMAND_IDS } from "@/capabilities/commands/mobile-commands";
import { journalDockActions } from "@/capabilities/features/journaling/dock-actions";
import type { DailySource } from "@/capabilities/features/journaling/resolve";
import { ToolbarController } from "@/capabilities/features/toolbar/controller";
import {
	normalizeToolbarSettings,
	syncToolbarCompatibility,
	TOOLBAR_ITEMS,
} from "@/capabilities/features/toolbar/settings";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { createFloatyToolbarSurface } from "@/components/floaty-toolbar/toolbar";
import { addableActions } from "@/components/toolbar-button-order";
import { FakeDocument, type FakeElement } from "./fixtures/toolbar-dom";

const JOURNAL_ACTIONS = ["new-journal-entry", "set-journal-duration", "open-journal-today"];
const DOCK = "unisastra-floaty-toolbar-dock";
const ROOT = "unisastra-floaty-toolbar";
const PATH = "Daily/2027-01-01.md";

function source(id: "core" | "navigator", path: string | null): DailySource {
	return {
		id,
		unavailable: () => (path === null ? `${id} is off` : null),
		match: () => null,
		pathFor: () => path as string,
	};
}

function fixture() {
	const doc = new FakeDocument();
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.general.isPluginActivated = true;
	settings.general.enabledPlatforms = "both";
	settings.toolbar.dockEnabled = true;
	settings.toolbar.selectionEnabled = false;
	settings.toolbar.dockAlwaysVisible = true;
	settings.toolbar.timers.sessionVisible = false;
	settings.toolbar.timers.fileVisible = false;

	const entries = new Map<string, { path: string }>();
	entries.set("Daily", new FolderClass("Daily"));
	entries.set(PATH, new FileClass(PATH));
	const vault = {
		getAbstractFileByPath: (path: string) => entries.get(path) ?? null,
		getAllLoadedFiles: () => [...entries.values()],
		create: vi.fn(async (path: string, _data: string) => {
			const file = new FileClass(path);
			entries.set(path, file);
			return file;
		}),
		createFolder: vi.fn(),
		modify: vi.fn(),
		process: vi.fn(),
	};

	const frontmatter = new Map<TFile, Record<string, unknown>>();
	const events = new Map<string, (...args: never[]) => void>();
	const modes = new Map<EditorView, string>();
	const tokens = new Map<
		EditorView,
		{ cm: EditorView; file: TFile; leaf: Leaf; view: MarkdownView }
	>();
	const leaves: Leaf[] = [];
	const cleanups: (() => void)[] = [];
	let active: EditorView | null = null;
	const on = (name: string, run: (...args: never[]) => void) => {
		events.set(name, run);
		return name;
	};
	const context = {
		capture: (cm: EditorView) => tokens.get(cm) ?? null,
		captureActive: () => (active ? (tokens.get(active) ?? null) : null),
		validate: (token: { cm: EditorView } | null, { requireActive = false } = {}) =>
			token !== null && tokens.get(token.cm) === token && (!requireActive || active === token.cm),
	};

	const workspace = {
		current: null as Leaf | null,
		getLeaf: vi.fn(() => workspace.current),
		getMostRecentLeaf: () => workspace.current,
		iterateAllLeaves: (each: (leaf: Leaf) => void) => {
			leaves.forEach(each);
		},
		revealLeaf: vi.fn(async (_leaf: Leaf) => {}),
		setActiveLeaf: vi.fn((leaf: Leaf, _params: unknown) => {
			workspace.current = leaf;
			if (leaf.cm) active = leaf.cm;
		}),
		on,
		onLayoutReady: vi.fn(),
		containerEl: { ownerDocument: doc },
	};

	const core = {
		settings,
		dailySources: { core: source("core", null), navigator: source("navigator", null) },
		writingModeContext: context,
		writingModes: {
			current: ({ cm }: { cm: EditorView }) => modes.get(cm) ?? "none",
			select: ({ cm }: { cm: EditorView }, mode: string) => modes.set(cm, mode),
		},
		saveSettings: vi.fn(() => {
			syncToolbarCompatibility(settings.toolbar);
			controller.refresh();
			return Promise.resolve();
		}),
		plugin: {
			registerEvent: vi.fn(),
			register: vi.fn((cleanup: () => void) => cleanups.push(cleanup)),
			addStatusBarItem: vi.fn(),
			addCommand: vi.fn(),
			app: {
				metadataCache: {
					on,
					getFileCache: (file: TFile) => ({ frontmatter: frontmatter.get(file) }),
				},
				vault,
				workspace,
			},
		},
	};
	const controller = new ToolbarController(core as never);
	(core as { toolbar?: ToolbarController }).toolbar = controller;
	controller.load();
	controller.setSurfaceFactory(createFloatyToolbarSurface);
	controller.setOptionalActions(journalDockActions(core as never));

	function editor(marked = "", mode = "journaling") {
		const anchor = marked.indexOf("|");
		const rest = marked.slice(anchor + 1);
		const second = anchor < 0 ? -1 : rest.indexOf("|");
		const text = marked.replaceAll("|", "");
		const selection =
			anchor < 0
				? { anchor: text.length }
				: { anchor, head: second < 0 ? anchor : anchor + second };
		const containerEl = doc.createElement();
		doc.body.appendChild(containerEl);
		const cm = {
			composing: false,
			compositionStarted: false,
			dom: containerEl,
			hasFocus: false,
			state: EditorState.create({
				doc: text,
				selection,
				extensions: [history(), EditorState.allowMultipleSelections.of(true)],
			}),
			dispatch: (spec: TransactionSpec) => {
				cm.state = cm.state.update(spec).state;
			},
			coordsAtPos: () => ({ top: 400, bottom: 420, left: 300, right: 300 }),
			focus: vi.fn(() => {
				doc.activeElement?.fire("focusout", { relatedTarget: null });
				doc.activeElement = null;
			}),
		};
		const view = cm as unknown as EditorView;
		const markdown = Object.assign(Object.create(MarkdownView.prototype), { containerEl });
		const leaf: Leaf = {
			type: "markdown",
			file: "Other.md",
			cm: view,
			view: markdown,
			getViewState: () => ({ type: "markdown", state: { file: leaf.file } }),
			openFile: vi.fn(async (opened: { path: string }) => {
				leaf.file = opened.path;
			}),
		};
		leaves.push(leaf);
		workspace.current ??= leaf;
		const file = { path: "a.md" } as TFile;
		const token = { cm: view, file, leaf, view: markdown };
		tokens.set(view, token);
		modes.set(view, mode);
		controller.attach(view);
		return {
			cm,
			container: containerEl,
			dock: () => containerEl.find(DOCK)[0] as FakeElement | undefined,
			labels: () => {
				const actions = containerEl.find(`${ROOT}-actions`)[0] as FakeElement | undefined;
				return (actions?.children ?? [])
					.map((child) => child.attributes.get("aria-label"))
					.filter((label): label is string => Boolean(label && !label.includes("dock")));
			},
			leaf,
			text: () => cm.state.doc.toString(),
			view,
			activate() {
				active = view;
				cm.hasFocus = true;
				controller.changed(view);
				cm.hasFocus = false;
			},
		};
	}

	const flush = () => doc.run("frames");
	const selectionBars = () =>
		doc.body.children.filter((el) => el.classes().includes(ROOT) && !el.classes().includes(DOCK));
	const activeView = () => active;
	const actionButton = (target: { container: FakeElement }, label: string) => {
		const button = target.container.find(DOCK)[0]?.labelled(label);
		if (!button) {
			throw new Error(`Missing dock button: ${label}`);
		}
		return button;
	};
	return {
		actionButton,
		activeView,
		controller,
		core,
		doc,
		editor,
		events,
		fixtureFrontmatter: frontmatter,
		flush,
		leaves,
		selectionBars,
		settings,
		tm: core as never,
		vault,
		workspace,
	};
}

type Editor = ReturnType<ReturnType<typeof fixture>["editor"]>;
interface Leaf {
	type: string;
	file: string;
	cm: EditorView;
	view: MarkdownView;
	getViewState(): { type: string; state: { file: string } };
	openFile: ReturnType<typeof vi.fn>;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date(2026, 11, 31, 8, 15));
});

afterEach(() => {
	notices.length = 0;
	modals.length = 0;
	host.contentEl = null;
	Platform.isMobile = false;
	vi.useRealTimers();
	vi.restoreAllMocks();
});

function submitDuration(target: Editor, end: string): Promise<void> {
	host.contentEl = target.container.ownerDocument.createElement();
	const button = target.container.find(DOCK)[0]?.labelled("Set duration");
	if (!button) {
		throw new Error("Missing dock button: Set duration");
	}
	button.click();
	expect(modals).toHaveLength(1);
	const input = (host.contentEl as FakeElement)
		.all()
		.find((el) => (el as FakeElement & { type?: string }).type === "time") as
		| (FakeElement & { value: string })
		| undefined;
	if (!input) {
		throw new Error("Missing duration input");
	}
	input.value = end;
	input.fire("input");
	input.fire("keydown", { key: "Enter" });
	return Promise.resolve();
}

async function settleDuration(target: Editor, before: string, end: string) {
	submitDuration(target, end);
	await vi.waitFor(() => expect(target.text()).not.toBe(before));
}

describe("JM-T13 default journaling dock list", () => {
	it("starts journaling with the three journal actions before the existing defaults", () => {
		const toolbar = normalizeToolbarSettings({});
		expect(toolbar.actionsByMode.journaling).toEqual([...JOURNAL_ACTIONS, ...TOOLBAR_ITEMS]);
		expect(DEFAULT_SETTINGS.toolbar.actionsByMode.journaling).toEqual([
			...JOURNAL_ACTIONS,
			...TOOLBAR_ITEMS,
		]);
		for (const mode of ["none", "normal", "idea", "writing", "editing"] as const) {
			expect(toolbar.actionsByMode[mode]).toEqual([...TOOLBAR_ITEMS]);
		}
	});

	it("keeps stored lists unchanged, including an empty or older journaling list", () => {
		const empty = normalizeToolbarSettings({
			actionsByMode: {
				none: [],
				writing: ["italic"],
				journaling: [],
			},
		});
		expect(empty.actionsByMode.none).toEqual([]);
		expect(empty.actionsByMode.writing).toEqual(["italic"]);
		expect(empty.actionsByMode.journaling).toEqual([]);

		const custom = normalizeToolbarSettings({
			actionsByMode: { journaling: ["bold", "new-journal-entry"] },
		});
		expect(custom.actionsByMode.journaling).toEqual(["bold", "new-journal-entry"]);

		// Older versions wrote the default formatting order here automatically; it is stored data.
		const previous = normalizeToolbarSettings({
			actionsByMode: { journaling: [...TOOLBAR_ITEMS] },
		});
		expect(previous.actionsByMode.journaling).toEqual([...TOOLBAR_ITEMS]);

		const partial = normalizeToolbarSettings({
			actionsByMode: { none: [], writing: ["italic"] },
		});
		expect(partial.actionsByMode.none).toEqual([]);
		expect(partial.actionsByMode.writing).toEqual(["italic"]);
		expect(partial.actionsByMode.normal).toEqual([...TOOLBAR_ITEMS]);
		expect(partial.actionsByMode.journaling).toEqual([...JOURNAL_ACTIONS, ...TOOLBAR_ITEMS]);

		const roundTrip = normalizeToolbarSettings(JSON.parse(JSON.stringify(empty)));
		expect(roundTrip.actionsByMode).toEqual(empty.actionsByMode);
	});
});

describe("JM-T13 dock actions", () => {
	it("offers only New entry, Set duration and Open today with Lucide icons", () => {
		const actions = journalDockActions({} as never);
		expect(Object.keys(actions).sort()).toEqual([...JOURNAL_ACTIONS].sort());
		expect(actions["new-journal-entry"]).toMatchObject({ icon: "plus" });
		expect(actions["set-journal-duration"]).toMatchObject({ icon: "clock" });
		expect(actions["open-journal-today"]).toMatchObject({ icon: "calendar-days" });
		expect(actions).not.toHaveProperty("extract-journal-entry");

		const f = fixture();
		const a = f.editor("|");
		f.flush();
		expect(a.labels()).toEqual(expect.arrayContaining(["New entry", "Set duration", "Open today"]));
		expect(a.dock()?.labelled("New entry")?.attributes.get("data-icon")).toBe("plus");
		expect(a.dock()?.labelled("Set duration")?.attributes.get("data-icon")).toBe("clock");
		expect(a.dock()?.labelled("Open today")?.attributes.get("data-icon")).toBe("calendar-days");
		expect(
			a
				.dock()
				?.all()
				.some((el) => el.attributes.get("aria-label")?.includes("Extract")),
		).toBe(false);
	});

	it("never offers Extract in Settings' add list", () => {
		const addable = addableActions([], journalDockActions({} as never));
		expect(addable).toEqual(expect.arrayContaining([...JOURNAL_ACTIONS]));
		expect(addable).not.toContain("extract-journal-entry");
	});

	it("runs New entry once on the dock's own editor and not on another pane", () => {
		const f = fixture();
		const a = f.editor("|");
		const b = f.editor("|");
		f.flush();
		const dispatch = vi.spyOn(a.cm, "dispatch");
		const notifyTyping = vi.spyOn(f.controller, "notifyTyping");
		f.actionButton(a, "New entry").click();
		expect(a.text()).toBe("- 08:15 ");
		expect(b.text()).toBe("");
		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(notifyTyping).not.toHaveBeenCalled();
		const tr = a.cm.state.update(dispatch.mock.calls[0]?.[0] as TransactionSpec);
		expect(tr.isUserEvent("input.journal")).toBe(true);
		expect(undoDepth(a.cm.state)).toBe(1);
		undo(a.cm);
		expect(a.text()).toBe("");
	});

	it("runs Set duration once on an inactive pane's editor and one undo restores", async () => {
		const f = fixture();
		const other = f.editor("- 09:00 Talk|");
		const a = f.editor("- 09:00 Talk|");
		f.flush();
		other.activate();
		f.flush();
		const dispatch = vi.spyOn(a.cm, "dispatch");
		const notifyTyping = vi.spyOn(f.controller, "notifyTyping");
		await settleDuration(a, "- 09:00 Talk", "09:45");
		expect(a.text()).toBe("- 09:00–09:45 Talk");
		expect(other.text()).toBe("- 09:00 Talk");
		expect(f.activeView()).toBe(a.view);
		expect(notifyTyping).not.toHaveBeenCalled();
		expect(modals).toHaveLength(1);
		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(
			a.cm.state
				.update(dispatch.mock.calls[0]?.[0] as TransactionSpec)
				.isUserEvent("input.journal"),
		).toBe(true);
		expect(undoDepth(a.cm.state)).toBe(1);
		undo(a.cm);
		expect(a.text()).toBe("- 09:00 Talk");
	});

	it("runs Open today once, ignores the editor and its edit guards", async () => {
		vi.setSystemTime(new Date(2027, 0, 1, 12, 0));
		const f = fixture();
		f.settings.hemingwayMode.isHemingwayModeEnabled = true;
		const a = f.editor("- 09:00 Talk|");
		a.cm.dispatch({
			selection: EditorSelection.create([
				EditorSelection.cursor(0),
				EditorSelection.cursor(a.cm.state.doc.length),
			]),
		});
		a.cm.composing = true;
		f.flush();
		const notifyTyping = vi.spyOn(f.controller, "notifyTyping");
		f.actionButton(a, "Open today").click();
		await vi.waitFor(() => expect(a.leaf.file).toBe(PATH));
		expect(a.leaf.openFile).toHaveBeenCalledTimes(1);
		expect(a.text()).toBe("- 09:00 Talk");
		expect(undoDepth(a.cm.state)).toBe(0);
		expect(notifyTyping).not.toHaveBeenCalled();
		expect(modals).toHaveLength(0);
		expect(notices).toEqual([]);
	});

	it("acts on the inactive pane's editor when its dock is clicked", () => {
		const f = fixture();
		const a = f.editor("|");
		const b = f.editor("|");
		f.flush();
		a.activate();
		f.flush();
		f.actionButton(b, "New entry").click();
		expect(b.text()).toBe("- 08:15 ");
		expect(a.text()).toBe("");
		expect(f.activeView()).toBe(b.view);
	});

	it("keeps journal actions out of the selection toolbar", () => {
		const f = fixture();
		f.settings.toolbar.selectionEnabled = true;
		const a = f.editor("|hello|");
		a.activate();
		f.flush();
		const bar = f.selectionBars()[0];
		expect(bar).toBeDefined();
		const labels = (bar?.find(`${ROOT}-actions`)[0]?.children ?? [])
			.map((child) => child.attributes.get("aria-label"))
			.filter((label): label is string => Boolean(label && !label.includes("dock")));
		expect(labels).toContain("Bold");
		for (const label of ["New entry", "Set duration", "Open today"]) {
			expect(labels).not.toContain(label);
		}
		expect(a.labels()).toEqual(expect.arrayContaining(["New entry", "Set duration", "Open today"]));
	});

	it("keeps refusing New entry and Set duration in Hemingway mode", async () => {
		const f = fixture();
		f.settings.hemingwayMode.isHemingwayModeEnabled = true;
		const a = f.editor("- 09:00 Talk|");
		f.flush();
		f.actionButton(a, "New entry").click();
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([expect.stringMatching(/Hemingway/)]);
		notices.length = 0;
		f.actionButton(a, "Set duration").click();
		await Promise.resolve();
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([expect.stringMatching(/Hemingway/)]);
		expect(modals).toHaveLength(0);
		expect(undoDepth(a.cm.state)).toBe(0);
	});

	it("keeps refusing New entry and Set duration with multiple selections", async () => {
		const f = fixture();
		const a = f.editor("- 09:00 Talk|");
		a.cm.dispatch({
			selection: EditorSelection.create([
				EditorSelection.cursor(0),
				EditorSelection.cursor(a.cm.state.doc.length),
			]),
		});
		f.flush();
		f.actionButton(a, "New entry").click();
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([expect.stringMatching(/Multiple/)]);
		notices.length = 0;
		f.actionButton(a, "Set duration").click();
		await Promise.resolve();
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([expect.stringMatching(/Multiple/)]);
		expect(modals).toHaveLength(0);
		expect(undoDepth(a.cm.state)).toBe(0);
	});

	it("keeps refusing New entry and Set duration during IME composition", async () => {
		const f = fixture();
		const a = f.editor("- 09:00 Talk|");
		f.flush();
		a.cm.composing = true;
		f.actionButton(a, "New entry").click();
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([expect.stringMatching(/compos/)]);
		notices.length = 0;
		a.cm.composing = false;
		a.cm.compositionStarted = true;
		f.actionButton(a, "Set duration").click();
		await Promise.resolve();
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([expect.stringMatching(/compos/)]);
		expect(modals).toHaveLength(0);
		expect(undoDepth(a.cm.state)).toBe(0);
	});

	it("leaves no optional actions after unload", () => {
		const f = fixture();
		const a = f.editor("|");
		f.flush();
		expect(Object.keys(f.controller.optionalActions())).toHaveLength(3);
		const oldButton = f.actionButton(a, "New entry");
		f.controller.destroy();
		expect(f.controller.optionalActions()).toEqual({});
		expect(a.container.find(DOCK)).toHaveLength(0);
		oldButton.click();
		expect(a.text()).toBe("");
	});
});

describe("JM-T13 mobile", () => {
	it("adds the three journal actions to the mobile allowlist and not Extract", () => {
		for (const id of JOURNAL_ACTIONS) {
			expect(MOBILE_COMMAND_IDS.has(id)).toBe(true);
		}
		expect(MOBILE_COMMAND_IDS.has("extract-journal-entry")).toBe(false);
		expect(MOBILE_COMMAND_IDS.size).toBe(25);
	});

	it("keeps journal commands respecting platformAllowed", () => {
		const f = fixture();
		const a = f.editor("- 09:00 Talk|");
		f.flush();
		for (const item of journalCommands(f.tm)) {
			item.load();
		}
		const registered = new Map(
			f.core.plugin.addCommand.mock.calls.map(([command]) => [
				(command as { id: string }).id,
				command as {
					checkCallback?: (checking: boolean) => boolean;
					editorCheckCallback?: (checking: boolean, editor: unknown) => boolean;
				},
			]),
		);
		expect(registered.size).toBe(3);
		const checks = [
			() => registered.get("new-journal-entry")?.editorCheckCallback?.(true, { cm: a.view }),
			() => registered.get("set-journal-duration")?.editorCheckCallback?.(true, { cm: a.view }),
			() => registered.get("open-journal-today")?.checkCallback?.(true),
		];
		f.settings.general.enabledPlatforms = "mobile";
		for (const check of checks) {
			expect(check()).toBe(false);
		}
		expect(registered.get("new-journal-entry")?.editorCheckCallback?.(false, { cm: a.view })).toBe(
			false,
		);
		expect(
			registered.get("set-journal-duration")?.editorCheckCallback?.(false, { cm: a.view }),
		).toBe(false);
		expect(registered.get("open-journal-today")?.checkCallback?.(false)).toBe(false);
		expect(a.text()).toBe("- 09:00 Talk");
		expect(notices).toEqual([]);
		expect(modals).toHaveLength(0);
		Platform.isMobile = true;
		f.settings.general.enabledPlatforms = "desktop";
		for (const check of checks) {
			expect(check()).toBe(false);
		}
		f.settings.general.enabledPlatforms = "both";
		for (const check of checks) {
			expect(check()).toBe(true);
		}
	});
});
