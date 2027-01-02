// @vitest-environment happy-dom
// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorState } from "@codemirror/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OutlinerSidebar from "@/capabilities/features/outliner/outliner-sidebar";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { OutlineView } from "@/components/outline-view";
import type UnisastraCore from "@/lib";
import "./fixtures/obsidian-dom";
import { deferRendering, pending } from "./fixtures/performance-obsidian";

vi.mock("obsidian", () => import("./fixtures/performance-obsidian"));

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	vi.useFakeTimers();
	consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
	deferRendering(false);
	pending.length = 0;
	vi.useRealTimers();
});

describe("Outline panel", () => {
	function open(doc: string) {
		const settings = structuredClone(DEFAULT_SETTINGS);
		const saveSettings = vi.fn(() => Promise.resolve());
		const app = {
			metadataCache: { on: () => ({}) },
			workspace: { on: () => ({}) },
		};
		const view = new OutlineView(
			{ app } as never,
			{ saveSettings, settings } as unknown as UnisastraCore,
		);
		document.body.append(view.contentEl);
		const context = {
			cm: { state: EditorState.create({ doc }) },
			sourcePath: "note.md" as string,
		};
		const getContext = vi.fn(() => context);
		const internals = view as unknown as {
			children: Set<unknown>;
			collapseState: Map<string, boolean>;
			getActiveEditorContext: typeof getContext;
			persistCollapseState: () => void;
		};
		internals.getActiveEditorContext = getContext;
		return { context, getContext, internals, saveSettings, settings, view };
	}

	it("drops a render that is still running when the panel closes", async () => {
		const { internals, view } = open("# Late");
		deferRendering(true);
		await view.onOpen();
		expect(pending.length).toBeGreaterThan(0);
		await view.onClose();
		for (const finish of pending) finish();
		await vi.runAllTimersAsync();
		expect(view.contentEl.textContent).not.toContain("Late");
		expect(internals.children.size).toBe(0);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("logs a failed build and recovers on the next refresh", async () => {
		const { getContext, view } = open("# Title");
		getContext.mockImplementationOnce(() => {
			throw new Error("editor is gone");
		});
		await view.onOpen();
		await vi.advanceTimersByTimeAsync(0);
		expect(consoleError).toHaveBeenCalledOnce();
		view.requestRefresh();
		await vi.advanceTimersByTimeAsync(200);
		expect(view.contentEl.textContent).toContain("Title");
	});

	it("saves a collapse once when the panel closes right after it", async () => {
		const { internals, saveSettings, settings, view } = open("# Title");
		await view.onOpen();
		internals.collapseState.set("h", true);
		internals.persistCollapseState();
		await view.onClose();
		await vi.runAllTimersAsync();
		expect(settings.outliner.sidebarCollapseState).toEqual({ "note.md": { h: true } });
		expect(saveSettings).toHaveBeenCalledOnce();
	});

	it("keeps a pending collapse with its own note when the note changes", async () => {
		const { context, internals, settings, view } = open("# Title");
		await view.onOpen();
		view.requestRefresh();
		await vi.advanceTimersByTimeAsync(100);
		internals.collapseState.set("h", true);
		internals.persistCollapseState();
		context.sourcePath = "other.md";
		await vi.runAllTimersAsync();
		expect(settings.outliner.sidebarCollapseState).toEqual({ "note.md": { h: true } });
	});
});

describe("Sidebar outline toggle", () => {
	function setup(setViewState: () => Promise<void>) {
		let layoutReady = () => {};
		const workspace = {
			detachLeavesOfType: vi.fn(),
			getLeavesOfType: () => [],
			getRightLeaf: () => ({ setViewState }),
			onLayoutReady: (callback: () => void) => {
				layoutReady = callback;
			},
		};
		const feature = new OutlinerSidebar({
			plugin: { app: { workspace } },
		} as unknown as UnisastraCore);
		return { feature, layoutReady: () => layoutReady() };
	}

	it("logs an activation that fails", async () => {
		const { feature, layoutReady } = setup(() => Promise.reject(new Error("no leaf")));
		feature.enable();
		layoutReady();
		await vi.advanceTimersByTimeAsync(0);
		expect(consoleError).toHaveBeenCalledOnce();
	});

	it("does not open when disabled before the layout is ready", () => {
		const setViewState = vi.fn(() => Promise.resolve());
		const { feature, layoutReady } = setup(setViewState);
		feature.enable();
		feature.disable();
		layoutReady();
		expect(setViewState).not.toHaveBeenCalled();
	});
});
