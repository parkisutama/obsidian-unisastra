// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorView } from "@codemirror/view";
import {
	type EventRef,
	editorInfoField,
	MarkdownView,
	type TFile,
	type Workspace,
	type WorkspaceLeaf,
} from "obsidian";

export interface WritingModeTarget {
	readonly leaf: WorkspaceLeaf;
	readonly view: MarkdownView;
	readonly file: TFile;
	readonly cm: EditorView;
	readonly generation: number;
}

interface EditorBinding {
	target: WritingModeTarget | null;
	frame: { window: Window; id: number } | null;
}

function codeMirror(view: MarkdownView): EditorView | undefined {
	return (view.editor as unknown as { cm?: EditorView } | undefined)?.cm;
}

export class WritingModeContext {
	private readonly bindings = new Map<EditorView, EditorBinding>();
	private readonly listeners = new Set<() => void>();
	private readonly workspaceEvents: EventRef[] = [];
	private revision = 0;
	private notifying = false;
	private disposed = false;

	constructor(private readonly workspace: Workspace) {}

	load(): void {
		if (this.disposed || this.workspaceEvents.length) {
			return;
		}
		this.workspaceEvents.push(
			this.workspace.on("active-leaf-change", () => {
				this.refresh();
				this.notify();
			}),
			this.workspace.on("file-open", () => this.refresh()),
			this.workspace.on("layout-change", () => this.refresh()),
			this.workspace.on("window-close", (_host, ownerWindow) => {
				for (const [cm, binding] of this.bindings) {
					if (cm.dom.ownerDocument.defaultView === ownerWindow) {
						this.detach(cm, binding);
					}
				}
				this.refresh();
			}),
		);
	}

	attach(cm: EditorView): () => void {
		if (this.disposed) {
			return () => {};
		}
		const previous = this.bindings.get(cm);
		if (previous) {
			this.detach(cm, previous);
		}
		const binding: EditorBinding = { target: null, frame: null };
		this.bindings.set(cm, binding);
		this.capture(cm);
		// Obsidian may finish wiring editor.cm after CM6 constructs the plugin.
		this.schedule(cm, binding);
		return () => this.detach(cm, binding);
	}

	update(cm: EditorView): void {
		const binding = this.bindings.get(cm);
		if (!binding) {
			return;
		}
		const view = this.primaryView(cm);
		const target = binding.target;
		if (!target || view !== target.view || view.file !== target.file || view.leaf !== target.leaf) {
			this.capture(cm);
		}
	}

	capture(cm: EditorView): WritingModeTarget | null {
		const binding = this.bindings.get(cm);
		if (!binding) {
			return null;
		}
		const view = this.primaryView(cm);
		const file = view?.file;
		const leaf = view?.leaf;
		const candidate =
			view && file && leaf && this.hasUniqueOwner(cm, leaf, view) ? { leaf, view, file } : null;
		const previous = binding.target;

		if (!candidate) {
			binding.target = null;
		} else if (
			!previous ||
			previous.leaf !== leaf ||
			previous.view !== view ||
			previous.file !== file
		) {
			binding.target = Object.freeze({ ...candidate, cm, generation: ++this.revision });
		}

		if (previous !== binding.target) {
			this.notify();
		}
		return binding.target;
	}

	captureActive(): WritingModeTarget | null {
		if (this.disposed) {
			return null;
		}
		const view = this.workspace.getActiveViewOfType(MarkdownView);
		const cm = view && codeMirror(view);
		const target = cm ? this.capture(cm) : null;
		return target?.view === view ? target : null;
	}

	targets(): readonly WritingModeTarget[] {
		const targets: WritingModeTarget[] = [];
		for (const cm of this.bindings.keys()) {
			const target = this.capture(cm);
			if (target) {
				targets.push(target);
			}
		}
		return targets;
	}

	validate(
		target: WritingModeTarget | null,
		{ requireActive = false } = {},
	): target is WritingModeTarget {
		return (
			target !== null &&
			this.capture(target.cm) === target &&
			(!requireActive || this.captureActive() === target)
		);
	}

	observe(listener: () => void): () => void {
		if (!this.disposed) {
			this.listeners.add(listener);
		}
		return () => this.listeners.delete(listener);
	}

	destroy(): void {
		this.disposed = true;
		for (const ref of this.workspaceEvents) {
			this.workspace.offref(ref);
		}
		this.workspaceEvents.length = 0;
		for (const binding of this.bindings.values()) {
			this.cancelFrame(binding);
		}
		this.bindings.clear();
		this.listeners.clear();
	}

	private primaryView(cm: EditorView): MarkdownView | null {
		const info = cm.state.field(editorInfoField, false);
		if (!(info instanceof MarkdownView) || info.getMode() !== "source" || codeMirror(info) !== cm) {
			return null;
		}
		return info;
	}

	private hasUniqueOwner(cm: EditorView, leaf: WorkspaceLeaf, view: MarkdownView): boolean {
		let found = false;
		for (const candidate of this.workspace.getLeavesOfType("markdown")) {
			if (!(candidate.view instanceof MarkdownView) || codeMirror(candidate.view) !== cm) {
				continue;
			}
			if (found || candidate !== leaf || candidate.view !== view) {
				return false;
			}
			found = true;
		}
		return found;
	}

	private refresh(): void {
		for (const [cm, binding] of this.bindings) {
			this.capture(cm);
			this.schedule(cm, binding);
		}
	}

	private schedule(cm: EditorView, binding: EditorBinding): void {
		const ownerWindow = cm.dom.ownerDocument.defaultView;
		if (binding.frame?.window === ownerWindow) {
			return;
		}
		this.cancelFrame(binding);
		if (ownerWindow) {
			binding.frame = {
				window: ownerWindow,
				id: ownerWindow.requestAnimationFrame(() => {
					binding.frame = null;
					if (this.bindings.get(cm) === binding) {
						this.capture(cm);
					}
				}),
			};
		}
	}

	private cancelFrame(binding: EditorBinding): void {
		if (binding.frame) {
			binding.frame.window.cancelAnimationFrame(binding.frame.id);
			binding.frame = null;
		}
	}

	private detach(cm: EditorView, binding: EditorBinding): void {
		if (this.bindings.get(cm) !== binding) {
			return;
		}
		this.bindings.delete(cm);
		this.cancelFrame(binding);
		if (binding.target) {
			this.notify();
		}
	}

	private notify(): void {
		if (this.notifying || this.disposed) {
			return;
		}
		this.notifying = true;
		// Observers may dispatch CM6 transactions after its current update returns.
		queueMicrotask(() => {
			this.notifying = false;
			for (const listener of this.listeners) {
				listener();
			}
		});
	}
}
