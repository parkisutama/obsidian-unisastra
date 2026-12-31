// SPDX-License-Identifier: MPL-2.0
// Derived from Typewriter Mode (https://github.com/davisriedel/obsidian-typewriter-mode)
// Copyright (c) 2023-2026 Davis Riedel
// Modifications Copyright (C) 2025-2026 Parkis Utama
// Adapted from an MPL-2.0 project; this file stays under MPL-2.0. See the notice below.

// Writing focus, adapted for Unisastra from Obsidian Focus Mode by
// ryanpcmcquen, licensed under the Mozilla Public License 2.0.
// https://github.com/ryanpcmcquen/obsidian-focus-mode, main.ts
// (FocusMode: storeSplitsValues, collapseSplits, restoreSplits,
// removeExtraneousClasses, enableFocusMode, disableFocusMode,
// toggleFocusMode).
// Revision cd68eda3c035e0340ff7da730e1f2a5acd3465e4.
// Copyright (c) 2024-2026 ryanpcmcquen. Full notice:
// third-party-notices/writing-focus-MPL2.0.txt.
//
// Differences from upstream, deliberate:
// - Drops "Super Focus Mode" (hide-all-but-active-pane) entirely; only the
//   single collapse-splits focus mode is kept.
// - Scopes DOM and fullscreen operations to the window that owns the view.
// - Adds optional native Electron fullscreen (startFullscreen/
//   exitFullscreen), which upstream does not have.
// - Uses `this.tm.plugin.app.workspace` (this codebase's DI pattern)
//   instead of upstream's direct, type-suppressed `this.app` access.

import { ItemView, Platform } from "obsidian";
import type UnisastraCore from "@/lib";

const maximizedClass = "unisastra-maximized";
const focusModeClass = "unisastra-focus-mode";
const hiddenWorkspaceSplitClass = "unisastra-writing-focus-hidden-split";

export class WritingFocus {
	private restoreOwner: ((exitFullscreen: boolean) => void) | null = null;

	private ownerDoc: Document | null = null;
	private readonly listeners = new Set<() => void>();

	constructor(private readonly tm: UnisastraCore) {}

	/** The document in writing focus, so other controls never keep their own copy of the state. */
	get focusedDocument(): Document | null {
		return this.ownerDoc;
	}

	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	enableFocusMode(): void {
		if (this.restoreOwner) {
			return;
		}

		const workspace = this.tm.plugin.app.workspace;
		const view = workspace.getActiveViewOfType(ItemView);
		const viewType = view?.getViewType();
		if (!view || !viewType || viewType === "empty") {
			return;
		}

		const { containerEl, leaf } = view;
		const ownerDocument = containerEl.ownerDocument;
		const ownerWindow = ownerDocument.defaultView;
		if (!ownerWindow) {
			return;
		}

		const inMainWindow = workspace.containerEl.ownerDocument === ownerDocument;
		const workspaceRoot = inMainWindow ? workspace.containerEl : containerEl.closest(".workspace");
		const splitsToRestore = inMainWindow
			? [workspace.leftSplit, workspace.rightSplit].filter((split) => !split.collapsed)
			: [];
		const hiddenSplits = Array.from(ownerDocument.querySelectorAll(".workspace-split")).filter(
			(split) => !split.contains(containerEl),
		);
		const fullscreen =
			!Platform.isMobile && this.tm.settings.writingFocus.isWritingFocusFullscreen
				? ownerWindow.electron?.remote.getCurrentWindow()
				: undefined;
		const wasFullscreen = fullscreen?.isFullScreen();
		const onLeaveFullscreen = () => this.restore(false);

		const layoutEvent = workspace.on("layout-change", () => {
			if (
				leaf.view !== view ||
				containerEl.ownerDocument !== ownerDocument ||
				!workspace.getLeavesOfType(viewType).includes(leaf)
			) {
				this.disableFocusMode();
			}
		});
		const closeEvent = workspace.on("window-close", (_host, window) => {
			if (window === ownerWindow) {
				this.restore(false);
			}
		});

		this.restoreOwner = (exitFullscreen) => {
			workspace.offref(layoutEvent);
			workspace.offref(closeEvent);
			ownerDocument.body.classList.remove(focusModeClass);
			workspaceRoot?.classList.remove(maximizedClass);
			for (const split of hiddenSplits) {
				split.classList.remove(hiddenWorkspaceSplitClass);
			}
			for (const split of splitsToRestore) {
				split.expand();
			}
			fullscreen?.off("leave-full-screen", onLeaveFullscreen);
			if (exitFullscreen && !wasFullscreen && !ownerWindow.closed) {
				fullscreen?.setFullScreen(false);
			}
		};

		ownerDocument.body.classList.add(focusModeClass);
		workspaceRoot?.classList.add(maximizedClass);
		for (const split of hiddenSplits) {
			split.classList.add(hiddenWorkspaceSplitClass);
		}
		for (const split of splitsToRestore) {
			split.collapse();
		}
		fullscreen?.on("leave-full-screen", onLeaveFullscreen);
		if (!wasFullscreen) {
			fullscreen?.setFullScreen(true);
		}
		this.ownerDoc = ownerDocument;
		this.notify();
	}

	disableFocusMode(): void {
		this.restore(true);
	}

	toggleFocusMode(): void {
		this.restoreOwner ? this.disableFocusMode() : this.enableFocusMode();
	}

	dispose(): void {
		this.disableFocusMode();
	}

	private restore(exitFullscreen: boolean): void {
		const restoreOwner = this.restoreOwner;
		if (!restoreOwner) {
			return;
		}
		this.restoreOwner = null;
		this.ownerDoc = null;
		restoreOwner(exitFullscreen);
		this.notify();
	}

	private notify(): void {
		for (const listener of this.listeners) {
			listener();
		}
	}
}
