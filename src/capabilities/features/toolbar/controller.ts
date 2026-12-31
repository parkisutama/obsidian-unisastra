// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { MarkdownView, Notice, Platform } from "obsidian";
import { calloutMenuOptions } from "@/capabilities/features/callouts/settings";
import type { WritingModeTarget } from "@/capabilities/features/writing-modes/context";
import { effectiveSettings } from "@/capabilities/features/writing-modes/effects";
import { WRITING_MODES } from "@/capabilities/features/writing-modes/modes";
import { getVisibleRange } from "@/cm6/outliner/utils";
import type UnisastraCore from "@/lib";
import { detectHeadingLevel, type ToolbarAction } from "./actions";
import {
	type ElapsedState,
	EMPTY_FILE_ELAPSED,
	elapsedMs,
	type FileElapsedState,
	nextFileElapsedState,
	STOPPED_ELAPSED,
	startElapsed,
} from "./elapsed";
import { executeToolbarAction, type ToolbarTarget } from "./executor";
import { hudSegments } from "./hud";
import { TOOLBAR_ITEMS, type ToolbarItemId, toolbarActive } from "./settings";
import type {
	DockFocus,
	GuidedControl,
	GuidedView,
	OptionalActionId,
	OptionalActionView,
	SurfaceFactory,
	SurfaceHost,
	SurfaceKind,
	SurfaceModel,
	ToolbarSurface,
} from "./surface";

export type DockEvent = "typing" | "leave" | "reveal";

/** Whether the dock's actions show. `held` means a control has focus or a menu is open. */
export function dockExpanded(persistent: boolean, held: boolean, event: DockEvent): boolean {
	return persistent || held || event === "reveal";
}

/** Supplied by composition for modules the toolbar must not import (Journaling, Extract). */
export type OptionalActions = Partial<
	Record<OptionalActionId, OptionalActionView & { run: (target: WritingModeTarget) => void }>
>;

interface LiveSurface {
	alive: boolean;
	readonly surface: ToolbarSurface;
}
interface EditorEntry {
	doc: Document;
	expanded: boolean;
	/** What this editor's dock shows in the guided control, if anything. */
	guided: GuidedView | null;
	held: boolean;
	readonly surfaces: Map<SurfaceKind, LiveSurface>;
	target: WritingModeTarget | null;
	/** Last document seen; other docks may be showing what it says. */
	text: Text | null;
	readonly view: EditorView;
}

function reportSaveFailure(error: unknown): void {
	console.error("Unisastra: failed to save settings.", error);
}

export class ToolbarController {
	private readonly editors = new Map<EditorView, EditorEntry>();
	private readonly active = new Map<Document, EditorView>();
	private readonly frames = new Map<Document, { id: number; win: Window }>();
	private readonly minuteTimers = new Map<Document, { id: number; win: Window }>();
	private readonly dirty = new Set<EditorEntry>();
	private readonly fileElapsed = new Map<Document, FileElapsedState>();
	private session: ElapsedState = STOPPED_ELAPSED;
	private statusBarEl: HTMLElement | null = null;
	private hudSignature = "";
	private tickHandle: number | null = null;
	private tickIntervalSeconds: number | null = null;
	private disposed = false;
	private factory: SurfaceFactory | null = null;
	private optional: OptionalActions = {};
	private focus: DockFocus | null = null;
	private guided: GuidedControl | null = null;
	private unsubscribeFocus: (() => void) | null = null;
	private readonly tm: UnisastraCore;
	constructor(tm: UnisastraCore) {
		this.tm = tm;
	}

	private get enabled(): boolean {
		return toolbarActive(this.tm.settings.toolbar);
	}
	private get mainDocument(): Document {
		return this.tm.plugin.app.workspace.containerEl.ownerDocument;
	}
	setSurfaceFactory(factory: SurfaceFactory): void {
		this.factory = factory;
		this.refresh();
	}
	setOptionalActions(actions: OptionalActions): void {
		this.optional = actions;
		this.refresh();
	}
	optionalActions(): OptionalActions {
		return this.optional;
	}
	setGuidedControl(guided: GuidedControl): void {
		this.guided = guided;
		this.refresh();
	}
	setFocusControl(focus: DockFocus): void {
		this.unsubscribeFocus?.();
		this.focus = focus;
		this.unsubscribeFocus = focus.onChange(() => this.scheduleAll());
		this.refresh();
	}
	load(): void {
		const workspace = this.tm.plugin.app.workspace;
		this.tm.plugin.registerEvent(
			workspace.on("active-leaf-change", (leaf) => {
				const view = leaf?.view;
				if (!view) {
					return;
				}
				const doc = view.containerEl.ownerDocument;
				const cm =
					view instanceof MarkdownView
						? (view.editor as unknown as { cm?: EditorView }).cm
						: undefined;
				this.setActive(doc, cm && this.editors.has(cm) ? cm : null);
				this.syncFileElapsed(view, doc);
				this.updateStatusBarHud();
			}),
		);
		this.tm.plugin.registerEvent(
			workspace.on("file-open", () => {
				const view = workspace.getActiveViewOfType(MarkdownView);
				if (!view) {
					return;
				}
				const doc = view.containerEl.ownerDocument;
				this.syncFileElapsed(view, doc);
				this.refresh();
			}),
		);
		this.tm.plugin.registerEvent(workspace.on("resize", () => this.scheduleAll()));
		this.tm.plugin.registerEvent(
			this.tm.plugin.app.metadataCache.on("changed", (file) => {
				for (const entry of this.editors.values()) {
					if (entry.target?.file === file) {
						this.schedule(entry);
					}
				}
			}),
		);
		this.tm.plugin.registerEvent(
			workspace.on("window-close", (_host, win) => this.closeWindow(win.document)),
		);
		this.syncSession();
		workspace.onLayoutReady(() => {
			if (this.disposed) {
				return;
			}
			const view = workspace.getActiveViewOfType(MarkdownView);
			if (view) {
				this.syncFileElapsed(view, view.containerEl.ownerDocument);
			}
			this.refresh();
		});
	}
	private syncFileElapsed(view: unknown, doc: Document): void {
		const activePath = view instanceof MarkdownView ? (view.file?.path ?? null) : null;
		this.fileElapsed.set(
			doc,
			nextFileElapsedState(this.fileElapsed.get(doc) ?? EMPTY_FILE_ELAPSED, activePath, Date.now()),
		);
	}
	private syncSession(): void {
		const enabled = this.enabled;
		if (enabled && this.session.startedAt === null) {
			this.session = startElapsed(Date.now());
		} else if (!enabled && this.session.startedAt !== null) {
			this.session = STOPPED_ELAPSED;
			this.fileElapsed.clear();
		}
		const timers = this.tm.settings.toolbar.timers;
		if (enabled && !Platform.isMobile && (timers.sessionVisible || timers.fileVisible)) {
			this.ensureTick();
		} else {
			this.stopTick();
		}
	}
	private ensureTick(): void {
		if (this.disposed) {
			return;
		}
		const intervalSeconds = this.tm.settings.toolbar.timers.updateIntervalSeconds;
		if (this.tickHandle !== null) {
			if (this.tickIntervalSeconds === intervalSeconds) {
				return;
			}
			this.stopTick();
		}
		const win = this.mainDocument.defaultView;
		if (!win) {
			return;
		}
		this.tickIntervalSeconds = intervalSeconds;
		this.tickHandle = win.setInterval(() => this.tick(), intervalSeconds * 1000);
	}
	private stopTick(): void {
		if (this.tickHandle === null) {
			return;
		}
		const win = this.mainDocument.defaultView;
		win?.clearInterval(this.tickHandle);
		this.tickHandle = null;
		this.tickIntervalSeconds = null;
	}
	private tick(): void {
		this.updateStatusBarHud();
	}
	resetSession(): void {
		if (this.session.startedAt !== null) {
			this.session = startElapsed(Date.now());
			this.updateStatusBarHud();
		}
	}
	/** Pinning only turns the dock on or off; the selection toolbar keeps its own setting. */
	togglePin(): void {
		const toolbar = this.tm.settings.toolbar;
		toolbar.dockEnabled = !toolbar.dockEnabled;
		this.tm.saveSettings().catch(reportSaveFailure);
	}
	getSessionElapsedMs(now = Date.now()): number {
		return elapsedMs(this.session, now);
	}
	getFileElapsedMs(doc: Document, now = Date.now()): number {
		const state = this.fileElapsed.get(doc);
		return state ? elapsedMs(state.elapsed, now) : 0;
	}

	attach(view: EditorView): void {
		if (this.disposed || Platform.isMobile) {
			return;
		}
		this.editors.set(view, {
			doc: view.dom.ownerDocument,
			expanded: true,
			guided: null,
			held: false,
			surfaces: new Map(),
			target: null,
			text: null,
			view,
		});
		this.changed(view);
	}
	changed(view: EditorView): void {
		const entry = this.editors.get(view);
		if (this.disposed || !entry) {
			return;
		}
		const doc = view.dom.ownerDocument;
		if (view.hasFocus || !this.active.has(doc)) {
			this.setActive(doc, view);
		}
		this.schedule(entry);
		if (this.guided && entry.text !== view.state.doc) {
			entry.text = view.state.doc;
			this.scheduleGuided();
		}
	}
	notifyTyping(view: EditorView): void {
		const entry = this.editors.get(view);
		if (entry) {
			this.dockEvent(entry, "typing");
			// Panes on one file receive each other's edits; only the one holding focus is typing.
			// `contains` covers the nested editor of a table cell.
			if (
				this.tm.settings.toolbar.dockDimWhileTyping &&
				(view.hasFocus || view.dom.contains(view.dom.ownerDocument.activeElement))
			) {
				entry.surfaces.get("dock")?.surface.dim();
			}
		}
	}
	detach(view: EditorView): void {
		const entry = this.editors.get(view);
		if (!entry) {
			return;
		}
		this.dropSurfaces(entry);
		this.editors.delete(view);
		this.dirty.delete(entry);
		for (const [doc, active] of this.active) {
			if (active === view) {
				this.active.delete(doc);
			}
		}
		if (![...this.editors.values()].some((other) => other.doc === entry.doc)) {
			this.cancelFrame(entry.doc);
		}
		this.scheduleGuided();
		this.updateStatusBarHud();
	}
	private setActive(doc: Document, view: EditorView | null): void {
		const previous = this.active.get(doc);
		if (previous === (view ?? undefined)) {
			return;
		}
		if (view) {
			this.active.set(doc, view);
		} else {
			this.active.delete(doc);
		}
		// Only the active editor of a window shows a selection toolbar.
		for (const changed of [previous, view]) {
			const entry = changed && this.editors.get(changed);
			if (entry) {
				this.schedule(entry);
			}
		}
	}
	private dockEvent(entry: EditorEntry, event: DockEvent): void {
		const { dockAlwaysVisible } = this.tm.settings.toolbar;
		const expanded = dockExpanded(dockAlwaysVisible, entry.held, event);
		if (expanded !== entry.expanded) {
			entry.expanded = expanded;
			this.schedule(entry);
		}
	}

	platformAllowed(): boolean {
		const { enabledPlatforms } = this.tm.settings.general;
		return enabledPlatforms !== (Platform.isMobile ? "desktop" : "mobile");
	}
	private available(target: WritingModeTarget): boolean {
		return (
			this.tm.settings.general.isPluginActivated &&
			this.platformAllowed() &&
			this.tm.plugin.app.metadataCache.getFileCache(target.file)?.frontmatter?.unisastra !== false
		);
	}
	private editable(view: EditorView): boolean {
		return view.dom.isConnected && view.state.facet(EditorView.editable) && !view.state.readOnly;
	}
	/**
	 * Bound to the editor, file, document and range at call time; any later change refuses the edit.
	 * `requireSurface: false` is for commands that have no button and work with the toolbar off.
	 */
	target(view: EditorView, { requireSurface = true } = {}): ToolbarTarget {
		const context = this.tm.writingModeContext;
		const token = context.capture(view);
		const doc = view.state.doc;
		const { from, to } = view.state.selection.main;
		return {
			get state() {
				return view.state;
			},
			dispatch: (spec) => view.dispatch(spec),
			readClipboardText: () => {
				const clipboard = view.dom.ownerDocument.defaultView?.navigator.clipboard;
				if (!clipboard?.readText) {
					return Promise.reject(new Error("Clipboard access unavailable."));
				}
				return clipboard.readText();
			},
			policy: () => {
				const range = view.state.selection.main;
				return {
					// The surface settings are desktop-only; mobile commands have no surface to enable.
					enabled:
						(!requireSurface || Platform.isMobile || this.enabled) &&
						(token === null || this.available(token)),
					current:
						!this.disposed &&
						context.validate(token, { requireActive: true }) &&
						this.editable(view) &&
						view.state.doc === doc &&
						range.from === from &&
						range.to === to,
					hemingway: effectiveSettings(this.tm, view).hemingwayMode.isHemingwayModeEnabled,
					smartUrl: this.tm.settings.toolbar.smartUrl,
					visible: getVisibleRange(view.state),
				};
			},
		};
	}

	refresh(): void {
		if (this.disposed) {
			return;
		}
		this.syncSession();
		if (this.enabled) {
			this.scheduleAll();
			return;
		}
		for (const entry of this.editors.values()) {
			this.dropSurfaces(entry);
			this.cancelFrame(entry.doc);
		}
		this.dirty.clear();
		this.updateStatusBarHud();
	}
	private scheduleAll(): void {
		for (const entry of this.editors.values()) {
			this.schedule(entry);
		}
	}
	private schedule(entry: EditorEntry): void {
		if (this.disposed || !this.enabled) {
			return;
		}
		// Obsidian can move a live editor into another window.
		const doc = entry.view.dom.ownerDocument;
		if (doc !== entry.doc) {
			this.dropSurfaces(entry);
			entry.doc = doc;
		}
		this.dirty.add(entry);
		const win = doc.defaultView;
		if (!win || this.frames.has(doc)) {
			return;
		}
		const id = win.requestAnimationFrame(() => {
			this.frames.delete(doc);
			for (const pending of [...this.dirty]) {
				if (pending.doc === doc) {
					this.dirty.delete(pending);
					this.render(pending);
				}
			}
			this.syncMinute(doc);
			this.updateStatusBarHud();
		});
		this.frames.set(doc, { id, win });
	}
	private scheduleGuided(doc?: Document): void {
		for (const entry of this.editors.values()) {
			if (entry.guided && (!doc || entry.doc === doc)) {
				this.schedule(entry);
			}
		}
	}
	/** One timeout per window, to the next minute, only while a dock there is counting. */
	private syncMinute(doc: Document): void {
		const needed = [...this.editors.values()].some(
			(entry) => entry.doc === doc && entry.guided?.ticking,
		);
		const timer = this.minuteTimers.get(doc);
		if (!needed) {
			timer?.win.clearTimeout(timer.id);
			this.minuteTimers.delete(doc);
			return;
		}
		const win = doc.defaultView;
		if (timer || !win) {
			return;
		}
		const id = win.setTimeout(
			() => {
				this.minuteTimers.delete(doc);
				this.scheduleGuided(doc);
			},
			60_000 - (Date.now() % 60_000),
		);
		this.minuteTimers.set(doc, { id, win });
	}
	private cancelFrame(doc: Document): void {
		const frame = this.frames.get(doc);
		if (frame) {
			frame.win.cancelAnimationFrame(frame.id);
			this.frames.delete(doc);
		}
	}
	private render(entry: EditorEntry): void {
		const { view } = entry;
		const target = this.tm.writingModeContext.capture(view);
		if (target !== entry.target) {
			this.dropSurfaces(entry);
			entry.target = target;
		}
		if (!(target && this.factory && this.available(target) && this.editable(view))) {
			this.dropSurfaces(entry);
			return;
		}
		const { settings } = this.tm;
		const { toolbar } = settings;
		const mode = this.tm.writingModes.current(target);
		const { selection, doc } = view.state;
		const locked = effectiveSettings(this.tm, view).hemingwayMode.isHemingwayModeEnabled;
		entry.guided = toolbar.dockEnabled ? (this.guided?.view(mode, view) ?? null) : null;
		const model: SurfaceModel = {
			callouts: calloutMenuOptions(settings.callouts),
			docked: toolbar.dockEnabled,
			dimAllowed: toolbar.dockDimWhileTyping,
			dockRect: null,
			dockStyle: toolbar.dockStyle,
			expanded: toolbar.dockAlwaysVisible || entry.expanded,
			focused: this.focus?.focusedDocument === entry.doc,
			guided: entry.guided,
			headingLevel: detectHeadingLevel(doc.lineAt(selection.main.head).text),
			items: toolbar.actionsByMode[mode],
			locked,
			mode,
			modes: WRITING_MODES,
			optional: this.optional,
			selection: null,
		};
		if (toolbar.dockEnabled) {
			this.surface(entry, target, "dock").update(model);
		} else {
			this.dropSurface(entry, "dock");
		}
		if (!toolbar.selectionEnabled) {
			this.dropSurface(entry, "selection");
			return;
		}
		const eligible =
			this.active.get(entry.doc) === view &&
			!locked &&
			!selection.main.empty &&
			selection.ranges.length === 1;
		if (eligible || entry.surfaces.has("selection")) {
			this.surface(entry, target, "selection").update({
				...model,
				dockRect: entry.surfaces.get("dock")?.surface.rect() ?? null,
				items: toolbar.buttonOrder,
				selection: eligible ? view.coordsAtPos(selection.main.head) : null,
			});
		}
	}
	private surface(
		entry: EditorEntry,
		target: WritingModeTarget,
		kind: SurfaceKind,
	): ToolbarSurface {
		const existing = entry.surfaces.get(kind);
		if (existing) {
			return existing.surface;
		}
		const factory = this.factory as SurfaceFactory;
		const live: { alive: boolean; surface?: ToolbarSurface } = { alive: true };
		const surface = factory(this.host(entry, target, kind, () => live.alive));
		live.surface = surface;
		entry.surfaces.set(kind, live as LiveSurface);
		return surface;
	}
	private host(
		entry: EditorEntry,
		target: WritingModeTarget,
		kind: SurfaceKind,
		alive: () => boolean,
	): SurfaceHost {
		const { tm } = this;
		const { view } = entry;
		const usable = () => alive() && !this.disposed && tm.writingModeContext.validate(target);
		const activate = () => {
			// Using a dock is an explicit choice of its editor, even when another pane has focus.
			if (tm.writingModeContext.captureActive() !== target) {
				tm.plugin.app.workspace.setActiveLeaf(target.leaf, { focus: false });
			}
			this.setActive(entry.doc, view);
		};
		return {
			doc: entry.doc,
			kind,
			mount: kind === "dock" ? target.view.containerEl : entry.doc.body,
			capture: () => {
				if (!usable()) {
					return null;
				}
				activate();
				return this.target(view);
			},
			execute: (action, captured) => {
				if (usable() && captured) {
					this.execute(entry, action, captured);
				}
			},
			focusEditor: () => {
				if (usable()) {
					view.focus();
				}
			},
			openCalloutManager: () => {
				if (usable()) {
					tm.openCalloutManager();
				}
			},
			reorder: (mode, order) => {
				if (!usable()) {
					return;
				}
				const { toolbar } = tm.settings;
				if (kind === "selection") {
					toolbar.buttonOrder = order.filter((id): id is ToolbarItemId =>
						(TOOLBAR_ITEMS as readonly string[]).includes(id),
					);
				} else if (tm.writingModes.current(target) === mode) {
					toolbar.actionsByMode[mode] = order;
				} else {
					return;
				}
				tm.saveSettings().catch(reportSaveFailure);
			},
			reportDock: (event, held) => {
				if (alive()) {
					entry.held = held;
					this.dockEvent(entry, event);
				}
			},
			runGuided: (id) => {
				if (usable() && this.guided) {
					activate();
					this.guided.run(id, view);
				}
			},
			runOptional: (id) => {
				const action = this.optional[id];
				if (usable() && action) {
					activate();
					action.run(target);
				}
			},
			selectMode: (mode) => {
				if (usable()) {
					tm.writingModes.select(target, mode);
					this.schedule(entry);
					view.focus();
				}
			},
			toggleFocus: () => {
				const { focus } = this;
				if (!(usable() && focus)) {
					return;
				}
				activate();
				const owner = focus.focusedDocument;
				// Another window's focus is left first; this window's own is only left.
				if (owner) {
					focus.disableFocusMode();
				}
				if (owner !== entry.doc) {
					focus.enableFocusMode();
				}
				view.focus();
			},
			togglePin: () => {
				if (alive()) {
					this.togglePin();
				}
			},
		};
	}
	private execute(entry: EditorEntry, action: ToolbarAction, target: ToolbarTarget): void {
		Promise.resolve(executeToolbarAction(target, action))
			.then((issue) => {
				if (issue) {
					new Notice(issue);
				} else {
					entry.view.focus();
				}
			})
			.catch((error: unknown) => {
				console.error("Unisastra: toolbar action failed.", error);
			});
	}
	private dropSurface(entry: EditorEntry, kind: SurfaceKind): void {
		const live = entry.surfaces.get(kind);
		if (!live) {
			return;
		}
		// Callbacks die first: removing focused DOM fires events synchronously.
		live.alive = false;
		entry.surfaces.delete(kind);
		if (kind === "dock") {
			entry.held = false;
		}
		live.surface.destroy();
		if (kind === "dock") {
			entry.guided = null;
			this.syncMinute(entry.doc);
		}
	}
	private dropSurfaces(entry: EditorEntry): void {
		this.dropSurface(entry, "selection");
		this.dropSurface(entry, "dock");
	}

	private ensureStatusBarEl(): HTMLElement {
		if (!this.statusBarEl) {
			this.statusBarEl = this.tm.plugin.addStatusBarItem();
			this.statusBarEl.addClass("unisastra-floaty-toolbar-status-bar-hud");
		}
		return this.statusBarEl;
	}
	/** The main window's HUD follows its active editor, whichever surfaces are on. */
	private updateStatusBarHud(): void {
		if (this.disposed) {
			return;
		}
		const doc = this.mainDocument;
		const view = this.active.get(doc);
		const target = view && this.enabled ? this.tm.writingModeContext.capture(view) : null;
		if (!(view && target && this.available(target) && this.editable(view))) {
			this.statusBarEl?.hide();
			return;
		}
		const segments = hudSegments(
			this.tm.settings.toolbar.timers,
			this.getSessionElapsedMs(),
			this.getFileElapsedMs(doc),
		);
		if (segments.length === 0) {
			this.statusBarEl?.hide();
			return;
		}
		const el = this.ensureStatusBarEl();
		const signature = JSON.stringify(segments);
		if (signature === this.hudSignature) {
			el.show();
			return;
		}
		this.hudSignature = signature;
		const ownerDoc = el.ownerDocument;
		el.replaceChildren();
		for (const [index, segment] of segments.entries()) {
			if (index > 0) {
				el.appendChild(ownerDoc.createTextNode(" · "));
			}
			const span = ownerDoc.createElement("span");
			span.textContent = segment.label;
			span.title = segment.tooltip;
			if (segment.resettable) {
				span.classList.add("unisastra-floaty-toolbar-status-bar-hud-reset");
				span.setAttribute("role", "button");
				span.tabIndex = 0;
				span.addEventListener("click", (event) => {
					event.stopPropagation();
					this.resetSession();
				});
				span.addEventListener("keydown", (event) => {
					if (event.key === "Enter" || event.key === " ") {
						event.preventDefault();
						this.resetSession();
					}
				});
			}
			el.appendChild(span);
		}
		el.show();
	}
	private closeWindow(doc: Document): void {
		for (const entry of [...this.editors.values()]) {
			if (entry.doc === doc) {
				this.detach(entry.view);
			}
		}
		this.cancelFrame(doc);
		this.fileElapsed.delete(doc);
		this.active.delete(doc);
	}
	destroy(): void {
		this.disposed = true;
		this.optional = {};
		this.guided = null;
		this.unsubscribeFocus?.();
		for (const entry of this.editors.values()) {
			this.dropSurfaces(entry);
		}
		for (const doc of [...this.frames.keys()]) {
			this.cancelFrame(doc);
		}
		this.editors.clear();
		this.dirty.clear();
		this.active.clear();
		this.fileElapsed.clear();
		this.session = STOPPED_ELAPSED;
		this.stopTick();
		this.statusBarEl?.remove();
		this.statusBarEl = null;
	}
}
