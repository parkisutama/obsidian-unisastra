// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { history, undo, undoDepth } from "@codemirror/commands";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { MarkdownView, Platform, type TFile, type WorkspaceLeaf } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";

const notices = vi.hoisted(() => [] as string[]);
vi.mock("obsidian", () => ({
	editorInfoField: {},
	MarkdownView: class {},
	Notice: class {
		constructor(text: string) {
			notices.push(text);
		}
	},
	Platform: { isMobile: false, isDesktop: true },
	setIcon: (el: { setAttribute: (k: string, v: string) => void }, icon: string) =>
		el.setAttribute("data-icon", icon),
}));

import {
	dockExpanded,
	type OptionalActions,
	ToolbarController,
} from "@/capabilities/features/toolbar/controller";
import { executeToolbarAction } from "@/capabilities/features/toolbar/executor";
import { syncToolbarCompatibility } from "@/capabilities/features/toolbar/settings";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { createToolbarSelectionExtension } from "@/cm6/toolbar-selection";
import {
	createFloatyToolbarSurface,
	selectionPlacement,
	statusBarOverlapPx,
} from "@/components/floaty-toolbar/toolbar";
import { FakeDocument, type FakeElement } from "./fixtures/toolbar-dom";

const DOCK = "unisastra-floaty-toolbar-dock";
const ROOT = "unisastra-floaty-toolbar";
const PEEK = `${DOCK}-peek`;

function fixture(docs = [new FakeDocument()]) {
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.general.isPluginActivated = true;
	settings.toolbar.dockEnabled = true;
	settings.toolbar.selectionEnabled = true;
	settings.toolbar.timers.sessionVisible = false;
	settings.toolbar.timers.fileVisible = false;
	const frontmatter = new Map<TFile, Record<string, unknown>>();
	const events = new Map<string, (...args: never[]) => void>();
	const modes = new Map<EditorView, string>();
	const tokens = new Map<EditorView, { cm: EditorView; file: TFile; leaf: WorkspaceLeaf }>();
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
	const core = {
		settings,
		openCalloutManager: vi.fn(),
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
			addStatusBarItem: vi.fn(),
			app: {
				metadataCache: {
					on,
					getFileCache: (file: TFile) => ({ frontmatter: frontmatter.get(file) }),
				},
				workspace: {
					on,
					onLayoutReady: vi.fn(),
					containerEl: { ownerDocument: docs[0] },
					setActiveLeaf: (leaf: { cm: EditorView }) => {
						active = leaf.cm;
					},
				},
			},
		},
	};
	const controller: ToolbarController = new ToolbarController(core as never);
	controller.load();
	controller.setSurfaceFactory(createFloatyToolbarSurface);

	function editor(text = "hello", doc = docs[0] as FakeDocument) {
		const containerEl = doc.createElement();
		doc.body.appendChild(containerEl);
		const cm = {
			dom: containerEl,
			hasFocus: false,
			state: EditorState.create({
				doc: text,
				selection: { anchor: 0, head: text.length },
				extensions: [history()],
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
		const bind = (path: string) => {
			const markdown = Object.assign(Object.create(MarkdownView.prototype), { containerEl });
			const leaf = { cm: view, view: markdown } as unknown as WorkspaceLeaf;
			const token = { cm: view, file: { path } as TFile, leaf, view: markdown };
			tokens.set(view, token);
			return token;
		};
		const token = bind("a.md");
		controller.attach(view);
		return {
			bind,
			cm,
			container: containerEl,
			doc,
			token,
			view,
			activate() {
				active = view;
				cm.hasFocus = true;
				controller.changed(view);
				cm.hasFocus = false;
			},
			dock: () => containerEl.find(DOCK)[0] as FakeElement,
			picker: () => containerEl.find(`${ROOT}-mode-picker`)[0] as FakeElement,
			labels: () =>
				(containerEl.find(`${ROOT}-actions`)[0] as FakeElement).children
					.map((child) => child.attributes.get("aria-label"))
					.filter((label) => label && !label.includes("dock")),
			text: () => cm.state.doc.toString(),
		};
	}
	const selectionBars = (doc = docs[0] as FakeDocument) =>
		doc.body.children.filter((el) => el.classes().includes(ROOT) && !el.hidden);
	const menuRows = (doc = docs[0] as FakeDocument) => doc.body.find(`${ROOT}-dropdown-item`);
	const flush = () => {
		for (const doc of docs) {
			doc.run("frames");
		}
	};
	return {
		context,
		controller,
		core,
		docs,
		editor,
		events,
		flush,
		frontmatter,
		menuRows,
		activeView: () => active,
		modes,
		selectionBars,
		settings,
	};
}

afterEach(() => {
	notices.length = 0;
	Platform.isMobile = false;
});

describe("TB-01 surfaces", () => {
	it.each([
		[false, false],
		[true, false],
		[false, true],
		[true, true],
	])("empat kombinasi permukaan: dock %s, selection %s", (dock, selection) => {
		const f = fixture();
		f.settings.toolbar.dockEnabled = dock;
		f.settings.toolbar.selectionEnabled = selection;
		const a = f.editor();
		a.activate();
		f.flush();
		expect(a.container.find(DOCK)).toHaveLength(dock ? 1 : 0);
		expect(f.selectionBars()).toHaveLength(selection ? 1 : 0);
	});

	it("dua leaf satu document: each dock follows its own editor's mode and list", () => {
		const f = fixture();
		f.settings.toolbar.actionsByMode.writing = ["italic"];
		f.settings.toolbar.actionsByMode.journaling = [];
		const a = f.editor();
		const b = f.editor();
		f.modes.set(a.view, "writing");
		f.modes.set(b.view, "journaling");
		a.activate();
		f.flush();
		expect(a.labels()).toEqual(["Italic"]);
		expect(b.labels()).toEqual([]);
		expect(b.picker()).toBeDefined();
		expect(f.selectionBars()).toHaveLength(1);
	});

	it("applies the style independently of persistence and keeps public classes", () => {
		const f = fixture();
		const a = f.editor();
		for (const dockStyle of ["panel", "unibody"] as const) {
			for (const persistent of [true, false]) {
				Object.assign(f.settings.toolbar, { dockStyle, dockAlwaysVisible: persistent });
				f.controller.notifyTyping(a.view);
				f.controller.refresh();
				f.flush();
				const classes = a.dock().classes();
				expect(classes).toContain(ROOT);
				expect(classes.includes(`${DOCK}-unibody`)).toBe(dockStyle === "unibody");
				expect(classes.includes(PEEK)).toBe(!persistent);
			}
		}
	});

	it("pin changes the dock only, and saving projects the legacy flags", () => {
		const f = fixture();
		const a = f.editor();
		f.flush();
		a.dock().labelled("Turn off dock")?.click();
		f.flush();
		expect(a.container.find(DOCK)).toHaveLength(0);
		expect(a.container.className).toBe("");
		expect(f.settings.toolbar).toMatchObject({
			dockEnabled: false,
			selectionEnabled: true,
			enabled: true,
			mode: "floating",
		});
	});

	it("moves the selection toolbar below the selection when the dock is in the way", () => {
		const size = { width: 100, height: 30 };
		const viewport = { width: 1000, height: 800 };
		const anchor = { top: 400, bottom: 420, left: 300 };
		expect(selectionPlacement(anchor, size, viewport, null)).toEqual({ left: 250, top: 362 });
		const dock = { top: 350, bottom: 390, left: 200, right: 600 };
		expect(selectionPlacement(anchor, size, viewport, dock).top).toBe(428);
		expect(selectionPlacement({ ...anchor, left: 990 }, size, viewport, null).left).toBe(892);
		expect(selectionPlacement({ top: 5, bottom: 25, left: 0 }, size, viewport, null)).toEqual({
			left: 8,
			top: 33,
		});
	});

	it("clears the status bar only where it covers the pane", () => {
		const pane = { top: 0, bottom: 800, left: 0, right: 500 };
		expect(statusBarOverlapPx(pane, { top: 776, bottom: 800, left: 400, right: 1000 })).toBe(24);
		expect(statusBarOverlapPx(pane, { top: 776, bottom: 800, left: 600, right: 1000 })).toBe(0);
		expect(statusBarOverlapPx(pane, null)).toBe(0);
	});
});

describe("TB-02 mode picker and auto-hide", () => {
	it("hides on typing or leaving unless persistent or in use", () => {
		expect(dockExpanded(true, false, "typing")).toBe(true);
		expect(dockExpanded(false, true, "leave")).toBe(true);
		expect(dockExpanded(false, false, "typing")).toBe(false);
		expect(dockExpanded(false, false, "leave")).toBe(false);
		expect(dockExpanded(false, false, "reveal")).toBe(true);
	});

	it("pemilih tetap tersedia saat aksi tersembunyi, with Hemingway and no selection", () => {
		const f = fixture();
		f.settings.hemingwayMode.isHemingwayModeEnabled = true;
		const a = f.editor("hello");
		a.cm.dispatch({ selection: { anchor: 0 } });
		a.activate();
		f.controller.notifyTyping(a.view);
		f.flush();
		expect(a.dock().classes()).toContain(PEEK);
		expect(f.selectionBars()).toHaveLength(0);

		a.picker().focus();
		f.flush();
		expect(a.dock().classes()).not.toContain(PEEK);
		a.picker().fire("keydown", { key: "Enter" });
		f.menuRows()
			.find((row) => row.textContent === "Editing")
			?.click();
		f.flush();
		expect(f.modes.get(a.view)).toBe("editing");
		expect(a.text()).toBe("hello");
		expect(undoDepth(a.cm.state)).toBe(0);
		expect(a.picker().attributes.get("aria-label")).toBe("Writing mode: Editing");
		expect(a.dock().classes()).toContain(PEEK);
	});

	it("offers no selection toolbar under Hemingway even with text selected", () => {
		const f = fixture();
		const a = f.editor();
		a.activate();
		f.flush();
		expect(f.selectionBars()).toHaveLength(1);
		f.settings.hemingwayMode.isHemingwayModeEnabled = true;
		f.controller.refresh();
		f.flush();
		expect(f.selectionBars()).toHaveLength(0);
		expect(a.dock().labelled("Bold")?.attributes.get("aria-disabled")).toBe("true");
	});

	it("shows collapsed actions at once when the dock becomes persistent", () => {
		const f = fixture();
		const a = f.editor();
		f.controller.notifyTyping(a.view);
		f.flush();
		expect(a.dock().classes()).toContain(PEEK);
		f.settings.toolbar.dockAlwaysVisible = true;
		f.controller.refresh();
		f.flush();
		expect(a.dock().classes()).not.toContain(PEEK);
	});

	it("treats typing as typing, but not the toolbar's own edit", () => {
		const controller = {
			attach: vi.fn(),
			changed: vi.fn(),
			detach: vi.fn(),
			notifyTyping: vi.fn(),
		};
		const plugin = createToolbarSelectionExtension(controller as never) as unknown as {
			create: (view: unknown) => { update: (update: unknown) => void };
		};
		const instance = plugin.create({});
		const state = EditorState.create({ doc: "a" });
		const edit = (userEvent: string) => {
			const tr = state.update({ changes: { from: 0, insert: "b" }, userEvent });
			instance.update({ docChanged: true, transactions: [tr] });
		};
		edit("input.toolbar");
		edit("input.journal");
		expect(controller.notifyTyping).not.toHaveBeenCalled();
		edit("input.type");
		expect(controller.notifyTyping).toHaveBeenCalledTimes(1);
	});

	it("keeps actions while a menu is open, and Escape returns focus to its trigger", () => {
		const f = fixture();
		const a = f.editor();
		f.flush();
		a.dock().fire("mouseenter");
		a.picker().click();
		a.dock().fire("mouseleave");
		f.controller.notifyTyping(a.view);
		f.flush();
		expect(a.dock().classes()).not.toContain(PEEK);
		a.doc.activeElement?.fire("keydown", { key: "Escape" });
		expect(f.menuRows()).toHaveLength(0);
		expect(a.doc.activeElement).toBe(a.picker());
		a.view.focus();
		f.flush();
		expect(a.dock().classes()).toContain(PEEK);
	});

	it("keeps keyboard focus on the trigger when a menu action is refused", async () => {
		const f = fixture();
		const a = f.editor();
		a.cm.dispatch({ selection: { anchor: 0 } });
		a.activate();
		f.flush();
		const trigger = a.dock().labelled("Insert callout") as FakeElement;
		trigger.focus();
		trigger.fire("keydown", { key: "Enter" });
		a.doc.activeElement?.fire("keydown", { key: "Enter" });
		await vi.waitFor(() => expect(notices).toHaveLength(1));
		expect(f.menuRows()).toHaveLength(0);
		expect(a.doc.activeElement).toBe(trigger);
	});

	it("changes the dock's own editor, not the focused one", () => {
		const f = fixture();
		const a = f.editor();
		const b = f.editor();
		a.activate();
		f.flush();
		b.picker().click();
		f.menuRows()
			.find((row) => row.textContent === "Idea")
			?.click();
		expect(f.modes.get(b.view)).toBe("idea");
		expect(f.modes.has(a.view)).toBe(false);
		b.dock().labelled("Bold")?.click();
		expect(b.text()).toBe("**hello**");
		expect(a.text()).toBe("hello");
	});

	it("shows optional actions only while their provider is present", () => {
		const f = fixture();
		f.settings.toolbar.actionsByMode.journaling = ["new-journal-entry", "bold"];
		const a = f.editor();
		f.modes.set(a.view, "journaling");
		f.flush();
		expect(a.labels()).toEqual(["Bold"]);
		const run = vi.fn();
		const provider: OptionalActions = {
			"new-journal-entry": { icon: "plus", label: "New entry", run },
		};
		f.controller.setOptionalActions(provider);
		f.flush();
		expect(a.labels()).toEqual(["New entry", "Bold"]);
		a.dock().labelled("New entry")?.click();
		expect(run).toHaveBeenCalledWith(a.token);
		f.controller.setOptionalActions({});
		f.flush();
		expect(a.labels()).toEqual(["Bold"]);
		expect(f.settings.toolbar.actionsByMode.journaling).toHaveLength(2);
	});
});

describe("TB-AC-05 target binding", () => {
	it.each([
		[
			"file A→B→A",
			(f: ReturnType<typeof fixture>, a: ReturnType<typeof f.editor>) => {
				a.bind("b.md");
				a.bind("a.md");
				f.flush();
			},
		],
		["another active editor", (f: ReturnType<typeof fixture>) => f.editor().activate()],
		[
			"a changed document",
			(_f: unknown, a: { cm: { dispatch: (s: TransactionSpec) => void } }) =>
				a.cm.dispatch({
					changes: { from: 0, to: 5, insert: "HELLO" },
					selection: { anchor: 0, head: 5 },
				}),
		],
		[
			"a changed range",
			(_f: unknown, a: { cm: { dispatch: (s: TransactionSpec) => void } }) =>
				a.cm.dispatch({ selection: { anchor: 0, head: 2 } }),
		],
		[
			"Hemingway",
			(f: ReturnType<typeof fixture>) => {
				f.settings.hemingwayMode.isHemingwayModeEnabled = true;
			},
		],
		[
			"note opt-out",
			(f: ReturnType<typeof fixture>, a: { token: { file: TFile } }) => {
				f.frontmatter.set(a.token.file, { unisastra: false });
			},
		],
		[
			"platform opt-out",
			(f: ReturnType<typeof fixture>) => {
				f.settings.general.enabledPlatforms = "mobile";
			},
		],
	])("an open menu makes no edit after %s", async (_name, change) => {
		const f = fixture();
		const a = f.editor();
		a.activate();
		f.flush();
		a.dock().labelled("Heading level")?.click();
		const row = f.menuRows().find((item) => item.textContent === "Heading 2");
		expect(row).toBeDefined();
		const before = a.text();
		change(f, a as never);
		const text = a.text();
		row?.click();
		await Promise.resolve();
		expect(a.text()).toBe(text);
		expect([before, "HELLO"]).toContain(text);
	});

	it.each(["leaf", "file"])(
		"a pending clipboard read writes nowhere after a %s change",
		async (kind) => {
			const f = fixture();
			f.settings.toolbar.smartUrl = true;
			const a = f.editor();
			const b = f.editor();
			a.activate();
			let finish!: (value: string) => void;
			a.doc.defaultView.navigator.clipboard.readText = () =>
				new Promise((resolve) => {
					finish = resolve;
				});
			const pending = executeToolbarAction(f.controller.target(a.view), { kind: "link" });
			if (kind === "leaf") {
				b.activate();
			} else {
				a.bind("b.md");
			}
			finish("https://example.com");
			expect(await pending).toMatch("changed");
			expect([a.text(), b.text()]).toEqual(["hello", "hello"]);
		},
	);

	it("still accepts a reversed selection, and two edits are two undo steps", () => {
		const f = fixture();
		const a = f.editor();
		a.activate();
		const target = f.controller.target(a.view);
		a.cm.dispatch({ selection: { anchor: 5, head: 0 } });
		expect(executeToolbarAction(target, { kind: "bold" })).toBeNull();
		expect(executeToolbarAction(f.controller.target(a.view), { kind: "italic" })).toBeNull();
		expect(undoDepth(a.cm.state)).toBe(2);
		undo(a.cm);
		expect(a.text()).toBe("**hello**");
		undo(a.cm);
		expect(a.text()).toBe("hello");
	});

	it("refuses read-only and detached editors and multiple selections", () => {
		const f = fixture();
		const a = f.editor();
		a.activate();
		const run = () => executeToolbarAction(f.controller.target(a.view), { kind: "bold" });
		const editable = a.cm.state;
		a.cm.state = EditorState.create({
			doc: "hello",
			selection: { anchor: 0, head: 5 },
			extensions: [EditorState.readOnly.of(true)],
		});
		expect(run()).toMatch("changed");
		a.cm.state = editable;
		a.container.remove();
		expect(run()).toMatch("changed");
		expect(a.text()).toBe("hello");
	});
});

describe("TB-AC-07 lifecycle", () => {
	it("callback usang setelah detach: closes menus and leaves the other window working", () => {
		const f = fixture([new FakeDocument(), new FakeDocument()]);
		const [main, popout] = f.docs as [FakeDocument, FakeDocument];
		const a = f.editor("main", main);
		const b = f.editor("popout", popout);
		b.activate();
		f.flush();
		b.dock().labelled("Heading level")?.click();
		const row = f.menuRows(popout)[2];
		const bold = b.dock().labelled("Bold");
		(f.events.get("window-close") as (host: unknown, win: unknown) => void)(null, {
			document: popout,
		});
		row?.click();
		bold?.click();
		expect(b.text()).toBe("popout");
		expect(popout.body.find(ROOT)).toHaveLength(0);
		expect(popout.body.find(`${ROOT}-dropdown-panel`)).toHaveLength(0);
		expect(popout.count()).toBe(0);
		expect(popout.frames.size).toBe(0);

		a.dock().labelled("Bold")?.click();
		expect(a.text()).toBe("**main**");
	});

	it("rebuilds surfaces on a file change and follows an editor moved to another window", () => {
		const f = fixture([new FakeDocument(), new FakeDocument()]);
		const a = f.editor();
		f.flush();
		const first = a.dock();
		a.bind("b.md");
		f.controller.refresh();
		f.flush();
		expect(a.dock()).not.toBe(first);
		expect(a.container.find(DOCK)).toHaveLength(1);

		const [main, popout] = f.docs as [FakeDocument, FakeDocument];
		a.activate();
		f.flush();
		popout.body.appendChild(a.container);
		Object.assign(a.container, { ownerDocument: popout });
		a.activate();
		f.flush();
		expect(f.selectionBars(main)).toHaveLength(0);
		expect(f.selectionBars(popout)).toHaveLength(1);
		expect(a.container.find(DOCK)).toHaveLength(1);
	});

	it("removes the dock when the note opts out", () => {
		const f = fixture();
		const a = f.editor();
		f.flush();
		f.frontmatter.set(a.token.file, { unisastra: false });
		(f.events.get("changed") as (file: TFile) => void)(a.token.file);
		f.flush();
		expect(a.container.find(DOCK)).toHaveLength(0);
	});

	it("schedules one shared frame, cancels it with the last editor, and none when both are off", () => {
		const f = fixture();
		const doc = f.docs[0] as FakeDocument;
		const a = f.editor();
		const b = f.editor();
		expect(doc.frames.size).toBe(1);
		f.controller.detach(a.view);
		expect(doc.frames.size).toBe(1);
		f.controller.detach(b.view);
		expect(doc.frames.size).toBe(0);

		const c = f.editor();
		f.flush();
		f.settings.toolbar.timers.sessionVisible = true;
		f.controller.refresh();
		expect(doc.intervals.size).toBe(1);
		f.settings.toolbar.dockEnabled = false;
		f.settings.toolbar.selectionEnabled = false;
		f.controller.refresh();
		f.controller.changed(c.view);
		f.controller.notifyTyping(c.view);
		expect([doc.frames.size, doc.intervals.size, doc.body.find(ROOT).length]).toEqual([0, 0, 0]);
	});

	it("unload removes every surface, frame and listener", () => {
		const f = fixture();
		const doc = f.docs[0] as FakeDocument;
		const a = f.editor();
		a.activate();
		f.flush();
		a.picker().click();
		f.controller.changed(a.view);
		f.controller.destroy();
		expect(doc.body.find(ROOT)).toHaveLength(0);
		expect(f.menuRows()).toHaveLength(0);
		expect([doc.frames.size, doc.count()]).toEqual([0, 0]);
	});

	it("never attaches on mobile", () => {
		Platform.isMobile = true;
		const f = fixture();
		const a = f.editor();
		f.controller.refresh();
		f.flush();
		expect(a.container.children).toHaveLength(0);
		expect(f.docs[0]?.frames.size).toBe(0);
	});
});

describe("TB-04 focus button", () => {
	function focusFixture(docs?: FakeDocument[]) {
		const f = fixture(docs);
		let owner: Document | null = null;
		const listeners = new Set<() => void>();
		const log: string[] = [];
		const set = (next: Document | null) => {
			owner = next;
			for (const listener of [...listeners]) listener();
		};
		let entered: unknown = null;
		const focus = {
			get focusedDocument() {
				return owner;
			},
			enableFocusMode: () => {
				entered = f.activeView();
				log.push("enter");
				set(f.activeView()?.dom.ownerDocument ?? null);
			},
			disableFocusMode: () => {
				log.push("leave");
				set(null);
			},
			onChange: (listener: () => void) => {
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
		};
		f.controller.setFocusControl(focus);
		return { ...f, entered: () => entered, focus, listeners, log, set };
	}
	const button = (a: { dock: () => FakeElement }) =>
		a.dock().find(`${ROOT}-focus-btn`)[0] as FakeElement;
	const state = (a: { dock: () => FakeElement }) => [
		button(a).attributes.get("aria-label"),
		button(a).attributes.get("aria-pressed"),
		button(a).attributes.get("data-icon"),
	];

	it("names controls once, so Obsidian and the browser do not both show a tooltip", () => {
		const f = focusFixture();
		const a = f.editor();
		a.cm.dispatch({ selection: { anchor: 0, head: 5 } });
		a.activate();
		f.set(a.doc as unknown as Document);
		f.flush();
		const roots = [a.dock(), ...f.selectionBars()];
		const named = roots
			.flatMap((root) => root.all())
			.filter((el) => el.attributes.has("aria-label"));
		expect(roots).toHaveLength(2);
		expect(named.length).toBeGreaterThan(10);
		expect(named.filter((el) => el.title || el.attributes.has("title"))).toEqual([]);
	});
	const OFF = ["Enter writing focus", "false", "maximize"];
	const ON = ["Leave writing focus", "true", "minimize"];

	it("sits after the mode picker, outside the actions, on the dock only", () => {
		const f = focusFixture();
		const a = f.editor();
		a.activate();
		f.flush();
		expect(a.dock().children[1]).toBe(button(a));
		expect(button(a).tabIndex).toBe(0);
		expect(state(a)).toEqual(OFF);
		expect(f.selectionBars()[0]?.find(`${ROOT}-focus-btn`)).toHaveLength(0);
	});

	it("follows focus that starts or ends anywhere else", () => {
		const f = focusFixture();
		const a = f.editor();
		f.flush();
		f.set(a.doc as unknown as Document);
		f.flush();
		expect(state(a)).toEqual(ON);
		f.set(null);
		f.flush();
		expect(state(a)).toEqual(OFF);
	});

	it("activates an inactive pane first, toggles, and returns focus to its editor", () => {
		const f = focusFixture();
		const a = f.editor();
		const b = f.editor();
		a.activate();
		f.flush();
		button(b).focus();
		button(b).fire("keydown", { key: "Enter" });
		f.flush();
		expect(f.entered()).toBe(b.view);
		expect(b.cm.focus).toHaveBeenCalled();
		expect(a.cm.focus).not.toHaveBeenCalled();
		// One window, one state: both docks offer the way out.
		expect([state(a), state(b)]).toEqual([ON, ON]);
		expect([b.text(), undoDepth(b.cm.state), f.modes.size]).toEqual(["hello", 0, 0]);
		expect(b.cm.state.selection.main.to).toBe(5);

		button(a).click();
		f.flush();
		expect(f.log).toEqual(["enter", "leave"]);
		expect(f.activeView()).toBe(a.view);
		expect([state(a), state(b)]).toEqual([OFF, OFF]);
	});

	it("moves focus to this window when a popout owns it", () => {
		const f = focusFixture([new FakeDocument(), new FakeDocument()]);
		const [main, popout] = f.docs as [FakeDocument, FakeDocument];
		const a = f.editor("main", main);
		const b = f.editor("popout", popout);
		f.flush();
		button(b).click();
		f.flush();
		expect([state(a), state(b)]).toEqual([OFF, ON]);
		button(a).click();
		f.flush();
		expect(f.log).toEqual(["enter", "leave", "enter"]);
		expect(f.entered()).toBe(a.view);
		expect([state(a), state(b)]).toEqual([ON, OFF]);
	});

	it.each(["panel", "unibody"] as const)(
		"works in a peeking %s dock while typing under Hemingway",
		(dockStyle) => {
			const f = focusFixture();
			f.settings.toolbar.dockStyle = dockStyle;
			f.settings.hemingwayMode.isHemingwayModeEnabled = true;
			const a = f.editor();
			f.controller.notifyTyping(a.view);
			f.flush();
			expect(a.dock().classes()).toContain(PEEK);
			expect(button(a).attributes.get("aria-disabled")).toBeUndefined();
			button(a).click();
			f.flush();
			expect(state(a)).toEqual(ON);
		},
	);

	it("does nothing from a dropped dock and stops listening on unload", () => {
		const f = focusFixture();
		const a = f.editor();
		f.flush();
		const stale = button(a);
		f.controller.destroy();
		stale.click();
		f.set(a.doc as unknown as Document);
		expect(f.log).toEqual([]);
		expect(f.listeners.size).toBe(0);
		expect(a.doc.frames.size).toBe(0);
	});
});

describe("TB-05 dimming while typing", () => {
	const DIMMED = `${DOCK}-dimmed`;
	const dimmed = (a: { dock: () => FakeElement }) => a.dock().classes().includes(DIMMED);
	const move = (el: FakeElement, screenX: number, screenY = 0) =>
		el.fire("mousemove", { screenX, screenY });
	type Fixture = ReturnType<typeof fixture>;
	type Editor = ReturnType<Fixture["editor"]>;
	function typing(f: Fixture, a: Editor) {
		a.cm.hasFocus = true;
		f.controller.notifyTyping(a.view);
		a.cm.hasFocus = false;
	}
	function setup(patch: Partial<Fixture["settings"]["toolbar"]> = {}) {
		const f = fixture();
		Object.assign(f.settings.toolbar, patch);
		const a = f.editor();
		a.activate();
		f.flush();
		return { f, a };
	}

	it.each([
		["panel", true],
		["panel", false],
		["unibody", true],
		["unibody", false],
	] as const)("dims a %s dock, persistent %s, without hiding its controls", (dockStyle, on) => {
		const { f, a } = setup({ dockStyle, dockAlwaysVisible: on });
		typing(f, a);
		f.flush();
		expect(dimmed(a)).toBe(true);
		expect(a.dock().classes().includes(PEEK)).toBe(!on);
		a.dock().labelled("Bold")?.click();
		expect(a.text()).toBe("**hello**");
	});

	it("dims only the editor being typed in, also when another one receives the same change", () => {
		const { f, a } = setup();
		const b = f.editor();
		f.flush();
		typing(f, a);
		f.controller.notifyTyping(b.view);
		expect([dimmed(a), dimmed(b)]).toEqual([true, false]);
		expect([a.container.count(), b.container.count()]).toEqual([1, 0]);
	});

	it("does not request a frame for further keystrokes", () => {
		const { f, a } = setup({ dockAlwaysVisible: true });
		typing(f, a);
		typing(f, a);
		expect(a.doc.frames.size).toBe(0);
		expect(a.container.count()).toBe(1);
	});

	it("ignores the synthetic mousemove of content scrolling under a still pointer", () => {
		const { f, a } = setup();
		typing(f, a);
		move(a.container, 40);
		move(a.container, 40);
		expect(dimmed(a)).toBe(true);
		move(a.container, 41);
		expect(dimmed(a)).toBe(false);
		expect(a.container.count()).toBe(0);
		// The next dim starts from a fresh position.
		typing(f, a);
		move(a.container, 90);
		expect(dimmed(a)).toBe(true);
		move(a.container, 90, 1);
		expect(dimmed(a)).toBe(false);
	});

	it.each([
		["the pointer enters the dock", (a: Editor) => a.dock().fire("mouseenter")],
		["a control gets keyboard focus", (a: Editor) => a.picker().focus()],
		["a menu opens", (a: Editor) => a.picker().click()],
	])("undims when %s", (_name, act) => {
		const { f, a } = setup();
		typing(f, a);
		expect(dimmed(a)).toBe(true);
		act(a);
		expect(dimmed(a)).toBe(false);
		expect(a.container.count()).toBe(0);
	});

	it("stays clear while a control has focus or a menu is open", () => {
		const { f, a } = setup();
		a.picker().focus();
		typing(f, a);
		expect(dimmed(a)).toBe(false);
		a.view.focus();
		a.picker().click();
		a.doc.activeElement = null;
		typing(f, a);
		expect(dimmed(a)).toBe(false);
	});

	it("does nothing when off, and undims when switched off", () => {
		const { f, a } = setup();
		typing(f, a);
		expect(dimmed(a)).toBe(true);
		f.settings.toolbar.dockDimWhileTyping = false;
		f.controller.refresh();
		f.flush();
		expect(dimmed(a)).toBe(false);
		expect(a.container.count()).toBe(0);
		typing(f, a);
		expect(dimmed(a)).toBe(false);
	});

	it.each([
		["detach", (f: Fixture, a: Editor) => f.controller.detach(a.view)],
		["unload", (f: Fixture) => f.controller.destroy()],
		[
			"dock removal",
			(f: Fixture) => {
				f.settings.toolbar.dockEnabled = false;
				f.controller.refresh();
				f.flush();
			},
		],
		[
			"a file change",
			(f: Fixture, a: Editor) => {
				a.bind("b.md");
				f.controller.refresh();
				f.flush();
			},
		],
		[
			"popout close",
			(f: Fixture, a: Editor) =>
				(f.events.get("window-close") as (host: unknown, win: unknown) => void)(null, {
					document: a.doc,
				}),
		],
	])("releases the pane listener on %s", (_name, end) => {
		const { f, a } = setup();
		typing(f, a);
		expect(a.container.count()).toBe(1);
		end(f, a);
		expect(a.container.count()).toBe(0);
	});
});

describe("reordering on a surface", () => {
	function drag(a: ReturnType<ReturnType<typeof fixture>["editor"]>) {
		const [first, second] = [a.dock().labelled("Bold"), a.dock().labelled("Italic")];
		if (!(first && second)) throw new Error("missing buttons");
		first.box = { ...first.box, left: 0, right: 10 };
		second.box = { ...second.box, left: 20, right: 30 };
		for (const node of a.dock().all()) {
			if (node !== first && node !== second) node.box = { ...node.box, left: 500, right: 510 };
		}
		first.fire("mousedown", { button: 0 });
		a.doc.run("timers");
		return { drop: () => a.doc.body.fire("mouseup", { clientX: 5, clientY: 5 }), first, second };
	}

	it("isolasi daftar Manual dan Writing: a drag edits the current mode only", () => {
		const f = fixture();
		f.settings.toolbar.actionsByMode.writing = ["bold", "new-journal-entry", "italic"];
		const manual = [...f.settings.toolbar.actionsByMode.none];
		const a = f.editor();
		f.modes.set(a.view, "writing");
		f.flush();
		const { second } = drag(a);
		a.doc.body.fire("mouseup", { clientX: 5, clientY: 5 });
		expect(f.settings.toolbar.actionsByMode.writing).toEqual([
			"bold",
			"new-journal-entry",
			"italic",
		]);
		second.fire("mousedown", { button: 0 });
		a.doc.run("timers");
		a.doc.body.fire("mouseup", { clientX: 5, clientY: 5 });
		expect(f.settings.toolbar.actionsByMode.writing).toEqual([
			"italic",
			"bold",
			"new-journal-entry",
		]);
		expect(f.settings.toolbar.actionsByMode.none).toEqual(manual);
	});

	it("a finished drag does not swallow the next click on the picker or pin", () => {
		const f = fixture();
		const a = f.editor();
		a.activate();
		f.flush();
		a.dock().labelled("Bold")?.fire("mousedown", { button: 0 });
		a.doc.run("timers");
		a.doc.body.fire("mouseup", { clientX: 5, clientY: 5 });
		a.picker().fire("mousedown", { button: 0 });
		a.picker().click();
		expect(f.menuRows()).not.toHaveLength(0);
	});

	it("perubahan mode membatalkan reorder", () => {
		const f = fixture();
		const before = structuredClone(f.settings.toolbar.actionsByMode);
		const a = f.editor();
		f.flush();
		const { second } = drag(a);
		a.doc.body.fire("mouseup", { clientX: 5, clientY: 5 });
		second.fire("mousedown", { button: 0 });
		a.doc.run("timers");
		f.modes.set(a.view, "writing");
		a.doc.body.fire("mouseup", { clientX: 5, clientY: 5 });
		expect(f.settings.toolbar.actionsByMode).toEqual(before);

		f.controller.refresh();
		f.flush();
		second.fire("mousedown", { button: 0 });
		a.doc.run("timers");
		f.modes.set(a.view, "idea");
		f.controller.refresh();
		f.flush();
		expect(a.doc.body.find(`${ROOT}-drag-ghost`)).toHaveLength(0);
		expect(a.doc.count()).toBe(0);
		expect(f.settings.toolbar.actionsByMode).toEqual(before);
	});
});
