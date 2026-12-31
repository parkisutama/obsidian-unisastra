// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { history } from "@codemirror/commands";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { MarkdownView, TFile, TFolder } from "obsidian";
import { vi } from "vitest";
import type { DailySource } from "@/capabilities/features/journaling/resolve";
import { ToolbarController } from "@/capabilities/features/toolbar/controller";
import { syncToolbarCompatibility } from "@/capabilities/features/toolbar/settings";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { FakeDocument, type FakeElement } from "./toolbar-dom";

export interface Leaf {
	cm: EditorView;
	view: MarkdownView;
	readonly pane: Pane;
	getViewState(): { type: string; state: { file: string } };
	openFile: ReturnType<typeof vi.fn<(opened: { path: string }) => Promise<void>>>;
}

export interface Pane {
	cm: {
		composing: boolean;
		compositionStarted: boolean;
		dom: FakeElement;
		hasFocus: boolean;
		state: EditorState;
		dispatch: ReturnType<typeof vi.fn<(spec: TransactionSpec) => void>>;
		focus: ReturnType<typeof vi.fn>;
	};
	view: EditorView;
	markdown: MarkdownView;
	leaf: Leaf;
	container: FakeElement;
	file: string;
	preview: boolean;
	ready: boolean;
	text(): string;
	load(): void;
	type(text: string): void;
	activate(): void;
	dock(): FakeElement | undefined;
}

/**
 * A vault, a workspace with panes and a real ToolbarController. Unlike the dock fixtures, a
 * pane follows its file and its view mode, so opening a note changes what its editor holds.
 * Callers mock "obsidian" with MarkdownView, TFile and TFolder.
 */
export function journalWorkspace(docs = [new FakeDocument()]) {
	const main = docs[0] as FakeDocument;
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.general.isPluginActivated = true;
	settings.general.enabledPlatforms = "both";
	settings.toolbar.dockEnabled = true;
	settings.toolbar.selectionEnabled = false;
	settings.toolbar.dockAlwaysVisible = true;
	settings.toolbar.timers.sessionVisible = false;
	settings.toolbar.timers.fileVisible = false;

	const FileClass = TFile as unknown as new (path: string) => { path: string };
	const FolderClass = TFolder as unknown as new (path: string) => { path: string };
	const notes = new Map<string, string>();
	const entries = new Map<string, { path: string }>([["Daily", new FolderClass("Daily")]]);
	const note = (path: string, text = "") => {
		notes.set(path, text);
		entries.set(path, new FileClass(path));
	};
	const vault = {
		getAbstractFileByPath: (path: string) => entries.get(path) ?? null,
		getAllLoadedFiles: () => [...entries.values()],
		create: vi.fn(async (path: string, data: string) => {
			note(path, data);
			return entries.get(path);
		}),
	};

	const events = new Map<string, (...args: never[]) => void>();
	const on = (name: string, run: (...args: never[]) => void) => {
		events.set(name, run);
		return name;
	};
	const modes = new Map<EditorView, string>();
	const panes: Pane[] = [];
	const cleanups: (() => void)[] = [];
	let active: Pane | null = null;

	const tokens = new Map<
		EditorView,
		{ cm: EditorView; file: TFile; leaf: unknown; view: unknown; key: string }
	>();
	const capture = (cm: EditorView) => {
		const pane = panes.find((item) => item.view === cm);
		if (!pane?.ready || pane.preview) return null;
		let token = tokens.get(cm);
		if (token?.key !== pane.file) {
			token = {
				cm,
				file: { path: pane.file } as TFile,
				leaf: pane.leaf,
				view: pane.markdown,
				key: pane.file,
			};
			tokens.set(cm, token);
		}
		return token;
	};
	const captureActive = () => (active ? capture(active.view) : null);
	const context = {
		capture,
		captureActive,
		targets: () => panes.flatMap((pane) => capture(pane.view) ?? []),
		validate: (token: { cm: EditorView } | null, { requireActive = false } = {}) =>
			token !== null &&
			capture(token.cm) === token &&
			(!requireActive || active?.view === token.cm),
	};

	const workspace = {
		current: null as Leaf | null,
		getLeaf: vi.fn(() => workspace.current),
		getMostRecentLeaf: () => workspace.current,
		iterateAllLeaves: (each: (leaf: Leaf) => void) => {
			for (const pane of panes) each(pane.leaf);
		},
		revealLeaf: vi.fn(async (leaf: Leaf) => {
			if (!leaf.pane.ready) leaf.pane.load();
		}),
		setActiveLeaf: vi.fn((leaf: Leaf, _params: unknown) => {
			workspace.current = leaf;
			active = leaf.pane;
		}),
		on,
		onLayoutReady: vi.fn(),
		containerEl: { ownerDocument: main },
	};

	const unused = (id: "core" | "navigator"): DailySource => ({
		id,
		unavailable: () => `${id} is off`,
		match: () => null,
		pathFor: () => "",
	});
	const core = {
		settings,
		dailySources: { core: unused("core"), navigator: unused("navigator") },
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
				metadataCache: { on, getFileCache: () => ({}) },
				vault,
				workspace,
			},
		},
	};
	const controller: ToolbarController = new ToolbarController(core as never);
	(core as { toolbar?: ToolbarController }).toolbar = controller;

	/** `deferred` panes hold a file but have no editor until revealed. */
	function open(
		file: string,
		{
			mode = "journaling",
			doc = main,
			preview = false,
			deferred = false,
		}: { mode?: string; doc?: FakeDocument; preview?: boolean; deferred?: boolean } = {},
	) {
		const containerEl = doc.createElement();
		doc.body.appendChild(containerEl);
		const stored = () => {
			const text = notes.get(pane.file) ?? "";
			return EditorState.create({
				doc: text,
				selection: { anchor: text.length },
				extensions: [history()],
			});
		};
		const cm = {
			composing: false,
			compositionStarted: false,
			dom: containerEl,
			hasFocus: false,
			state: EditorState.create(),
			dispatch: vi.fn((spec: TransactionSpec) => {
				cm.state = cm.state.update(spec).state;
				// As the editor extension does after a transaction.
				controller.changed(view);
			}),
			coordsAtPos: () => ({ top: 400, bottom: 420, left: 300, right: 300 }),
			focus: vi.fn(() => {
				doc.activeElement?.fire("focusout", { relatedTarget: null });
				doc.activeElement = null;
			}),
		};
		const view = cm as unknown as EditorView;
		const markdown = Object.assign(Object.create(MarkdownView.prototype), { containerEl });
		const leaf: Leaf = {
			cm: view,
			view: markdown as MarkdownView,
			get pane() {
				return pane;
			},
			getViewState: () => ({ type: "markdown", state: { file: pane.file } }),
			openFile: vi.fn(async (opened: { path: string }) => {
				pane.file = opened.path;
				pane.load();
			}),
		};
		const pane: Pane = {
			cm,
			view,
			markdown,
			leaf,
			container: containerEl,
			file,
			preview,
			ready: false,
			text: () => cm.state.doc.toString(),
			load() {
				cm.state = stored();
				if (!pane.ready) {
					pane.ready = true;
					controller.attach(view);
				}
			},
			type(text: string) {
				cm.state = cm.state.update({
					changes: { from: 0, to: cm.state.doc.length, insert: text },
				}).state;
				controller.changed(view);
			},
			activate() {
				active = pane;
				workspace.current = leaf;
				cm.hasFocus = true;
				controller.changed(view);
				cm.hasFocus = false;
			},
			dock: () => containerEl.find("unisastra-floaty-toolbar-dock")[0],
		};
		panes.push(pane);
		modes.set(view, mode);
		if (!deferred) pane.load();
		if (!active) {
			active = pane;
			workspace.current = leaf;
		}
		return pane;
	}

	return {
		controller,
		core,
		docs,
		events,
		modes,
		note,
		notes,
		entries,
		open,
		settings,
		tm: core as never,
		vault,
		workspace,
		activePane: () => active,
		unload: () => {
			for (const cleanup of cleanups) cleanup();
			controller.destroy();
		},
		flush: () => {
			for (const doc of docs) doc.run("frames");
		},
	};
}
