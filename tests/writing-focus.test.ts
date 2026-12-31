// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Platform } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WritingFocus } from "@/capabilities/commands/writing-focus/writing-focus";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import type UnisastraCore from "@/lib";

vi.mock("obsidian", () => ({
	ItemView: class ItemView {},
	Platform: {
		get isMobile() {
			return false;
		},
	},
}));

const focusClass = "unisastra-focus-mode";

function createOwner() {
	const listeners = new Map<string, () => void>();
	const electronWindow = {
		isFullScreen: vi.fn(() => false),
		setFullScreen: vi.fn(),
		on: vi.fn((event: string, handler: () => void) => {
			listeners.set(event, handler);
		}),
		off: vi.fn((event: string) => {
			listeners.delete(event);
		}),
	};
	const win = { electron: { remote: { getCurrentWindow: vi.fn(() => electronWindow) } } };
	const classes = new Set<string>();
	const doc = {
		body: {
			classList: { add: classes.add.bind(classes), remove: classes.delete.bind(classes) },
		},
		defaultView: win,
		querySelectorAll: () => [],
	};
	const containerEl = { ownerDocument: doc, classList: doc.body.classList, closest: () => null };
	const leaf = { view: null as object | null };
	const view = { containerEl, leaf, getViewType: () => "markdown" };
	leaf.view = view;
	return { doc, win, leaf, view, classes, electronWindow, listeners };
}

function fixture() {
	const main = createOwner();
	const popout = createOwner();
	const workspaceListeners = new Map<string, (...args: unknown[]) => void>();
	const leftSplit = { collapsed: false, collapse: vi.fn(), expand: vi.fn() };
	const rightSplit = { collapsed: true, collapse: vi.fn(), expand: vi.fn() };
	const leaves = [main.leaf, popout.leaf];
	const workspace = {
		leftSplit,
		rightSplit,
		containerEl: main.view.containerEl,
		getActiveViewOfType: vi.fn<() => typeof main.view | null>(() => main.view),
		getLeavesOfType: () => leaves,
		on: (name: string, callback: (...args: unknown[]) => void) => {
			workspaceListeners.set(name, callback);
			return name;
		},
		offref: (name: string) => workspaceListeners.delete(name),
	};
	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.writingFocus.isWritingFocusFullscreen = true;
	const focus = new WritingFocus({
		plugin: { app: { workspace } },
		settings,
	} as unknown as UnisastraCore);
	return { main, popout, focus, workspace, workspaceListeners, leaves, settings };
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("Writing Focus window ownership", () => {
	it("can exit from a pane without an ItemView and restores the owner's fullscreen and sidebar", () => {
		const { main, popout, focus, workspace, workspaceListeners, settings } = fixture();
		vi.stubGlobal("window", { activeDocument: popout.doc, electron: popout.win.electron });
		focus.enableFocusMode();
		expect(main.classes.has(focusClass)).toBe(true);
		expect(main.electronWindow.setFullScreen).toHaveBeenCalledWith(true);
		expect(workspace.leftSplit.collapse).toHaveBeenCalledOnce();

		workspace.getActiveViewOfType.mockReturnValue(null);
		settings.writingFocus.isWritingFocusFullscreen = false;
		focus.disableFocusMode();

		expect(main.classes.has(focusClass)).toBe(false);
		expect(main.electronWindow.setFullScreen).toHaveBeenLastCalledWith(false);
		expect(popout.electronWindow.setFullScreen).not.toHaveBeenCalled();
		expect(workspace.leftSplit.expand).toHaveBeenCalledOnce();
		expect(workspace.rightSplit.expand).not.toHaveBeenCalled();
		expect(main.listeners.size).toBe(0);
		expect(workspaceListeners.size).toBe(0);
	});

	it("keeps the popout as owner during focus changes and cleans up when its leaf closes", () => {
		const { main, popout, focus, workspace, workspaceListeners, leaves } = fixture();
		workspace.getActiveViewOfType.mockReturnValue(popout.view);
		focus.enableFocusMode();
		workspace.getActiveViewOfType.mockReturnValue(main.view);
		workspaceListeners.get("layout-change")?.();

		expect(main.classes.has(focusClass)).toBe(false);
		expect(popout.classes.has(focusClass)).toBe(true);
		expect(workspace.leftSplit.collapse).not.toHaveBeenCalled();
		leaves.pop();
		workspaceListeners.get("layout-change")?.();
		expect(popout.classes.has(focusClass)).toBe(false);
		expect(popout.electronWindow.setFullScreen).toHaveBeenLastCalledWith(false);
	});

	it("releases the fullscreen listener when the owning window closes", () => {
		const { popout, focus, workspace, workspaceListeners } = fixture();
		workspace.getActiveViewOfType.mockReturnValue(popout.view);
		focus.enableFocusMode();
		workspaceListeners.get("window-close")?.(null, popout.win);
		expect(popout.listeners.size).toBe(0);
		expect(popout.classes.has(focusClass)).toBe(false);
		expect(popout.electronWindow.setFullScreen).toHaveBeenCalledExactlyOnceWith(true);
	});

	it("keeps enabling idempotent and releases its owner on unload", () => {
		const { main, focus, workspaceListeners } = fixture();
		focus.enableFocusMode();
		focus.enableFocusMode();
		focus.dispose();
		focus.dispose();
		expect(main.electronWindow.setFullScreen.mock.calls).toEqual([[true], [false]]);
		expect(main.classes.has(focusClass)).toBe(false);
		expect(workspaceListeners.size).toBe(0);
	});

	it("restores chrome on native fullscreen exit without another fullscreen request", () => {
		const { main, focus } = fixture();
		focus.enableFocusMode();
		main.listeners.get("leave-full-screen")?.();
		expect(main.classes.has(focusClass)).toBe(false);
		expect(main.listeners.size).toBe(0);
		expect(main.electronWindow.setFullScreen).toHaveBeenCalledExactlyOnceWith(true);
	});

	it("preserves fullscreen that was already enabled", () => {
		const { main, focus } = fixture();
		main.electronWindow.isFullScreen.mockReturnValue(true);
		focus.enableFocusMode();
		focus.dispose();
		expect(main.electronWindow.setFullScreen).not.toHaveBeenCalled();
		expect(main.listeners.size).toBe(0);
	});

	it("does not access Electron on mobile", () => {
		vi.spyOn(Platform, "isMobile", "get").mockReturnValue(true);
		const { main, focus } = fixture();
		focus.enableFocusMode();
		expect(main.classes.has(focusClass)).toBe(true);
		focus.dispose();
		expect(main.win.electron.remote.getCurrentWindow).not.toHaveBeenCalled();
	});
});

describe("Writing Focus change notifications (TB-04)", () => {
	function observed() {
		const f = fixture();
		const seen: Array<[boolean, boolean]> = [];
		const unsubscribe = f.focus.onChange(() => {
			seen.push([f.focus.focusedDocument !== null, f.main.classes.has(focusClass)]);
		});
		return { ...f, seen, unsubscribe };
	}
	const entered: [boolean, boolean] = [true, true];
	const left: [boolean, boolean] = [false, false];

	it("names the owning document and notifies once per change, after the classes", () => {
		const { main, focus, seen } = observed();
		expect(focus.focusedDocument).toBeNull();
		focus.disableFocusMode();
		expect(seen).toEqual([]);
		focus.toggleFocusMode();
		focus.enableFocusMode();
		expect(focus.focusedDocument).toBe(main.doc);
		focus.toggleFocusMode();
		expect(seen).toEqual([entered, left]);
	});

	it.each([
		[
			"system leave-full-screen",
			(f: ReturnType<typeof fixture>) => {
				f.main.listeners.get("leave-full-screen")?.();
			},
		],
		[
			"layout change",
			(f: ReturnType<typeof fixture>) => {
				f.leaves.shift();
				f.workspaceListeners.get("layout-change")?.();
			},
		],
		[
			"window close",
			(f: ReturnType<typeof fixture>) => {
				f.workspaceListeners.get("window-close")?.(null, f.main.win);
			},
		],
		["dispose", (f: ReturnType<typeof fixture>) => f.focus.dispose()],
	])("notifies when %s ends focus", (_name, end) => {
		const f = observed();
		f.focus.enableFocusMode();
		end(f);
		expect(f.focus.focusedDocument).toBeNull();
		expect(f.seen).toEqual([entered, left]);
	});

	it("stops notifying after unsubscribe", () => {
		const { focus, seen, unsubscribe } = observed();
		unsubscribe();
		focus.enableFocusMode();
		expect(seen).toEqual([]);
	});
});
