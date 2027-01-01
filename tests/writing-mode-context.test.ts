// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { EditorView } from "@codemirror/view";
import { MarkdownView, type TFile, type Workspace } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import { WritingModeContext } from "@/capabilities/features/writing-modes/context";

vi.mock("obsidian", () => ({ editorInfoField: {}, MarkdownView: class {} }));

function ownerWindow() {
	let handle = 0;
	const frames = new Map<number, FrameRequestCallback>();
	return {
		requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => {
			frames.set(++handle, callback);
			return handle;
		}),
		cancelAnimationFrame: vi.fn((id: number) => frames.delete(id)),
		flush() {
			for (const [id, callback] of frames) {
				frames.delete(id);
				callback(0);
			}
		},
	};
}

function editor(file: TFile, win = ownerWindow()) {
	const view = Object.assign(Object.create(MarkdownView.prototype) as MarkdownView, {
		editor: {} as { cm?: EditorView },
		file,
		getMode: () => "source",
	});
	const leaf = { view };
	Object.assign(view, { leaf });
	const cm = {
		dom: { ownerDocument: { defaultView: win } },
		state: { field: () => view },
	} as unknown as EditorView;
	view.editor.cm = cm;
	return { cm, leaf, view, win };
}

function fixture() {
	const file = { path: "same.md" } as TFile;
	const first = editor(file);
	const second = editor(file);
	const leaves = [first.leaf, second.leaf];
	const listeners = new Map<string, () => void>();
	const workspace = {
		on: (name: string, callback: () => void) => {
			listeners.set(name, callback);
			return name;
		},
		offref: (name: string) => listeners.delete(name),
		getLeavesOfType: () => leaves,
		getActiveViewOfType: () => active.view,
	};
	let active = first;
	const context = new WritingModeContext(workspace as unknown as Workspace);
	context.load();
	const detachFirst = context.attach(first.cm);
	context.attach(second.cm);
	return {
		context,
		first,
		second,
		leaves,
		file,
		listeners,
		detachFirst,
		focus(target: typeof first) {
			active = target;
			listeners.get("active-leaf-change")?.();
		},
	};
}

describe("writing mode editor context", () => {
	it("captures each pane independently and treats focus as an optional validation requirement", () => {
		const { context, first, second, focus } = fixture();
		const firstToken = context.captureActive();
		const secondToken = context.capture(second.cm);
		expect(firstToken).toMatchObject({ leaf: first.leaf, view: first.view, cm: first.cm });
		expect(firstToken?.file).toBe(secondToken?.file);
		expect(secondToken).toMatchObject({ leaf: second.leaf, view: second.view, cm: second.cm });

		focus(second);
		expect(context.captureActive()).toBe(secondToken);
		expect(context.validate(firstToken)).toBe(true);
		expect(context.validate(firstToken, { requireActive: true })).toBe(false);
		focus(first);
		expect(context.captureActive()).toBe(firstToken);
	});

	it("invalidates A → B → A tokens, including for a background pane", () => {
		const { context, first, second, focus, file, listeners } = fixture();
		const original = context.captureActive();
		focus(second);
		first.view.file = { path: "other.md" } as TFile;
		listeners.get("file-open")?.();
		first.view.file = file;
		listeners.get("layout-change")?.();

		expect(context.validate(original)).toBe(false);
		expect(context.capture(first.cm)?.generation).toBeGreaterThan(original?.generation ?? 0);
	});

	it("rejects embedded editors and multiple leaves claiming the same editor", () => {
		const { context, first, leaves, listeners } = fixture();
		const embed = editor(first.view.file as TFile);
		context.attach(embed.cm);
		embed.win.flush();
		expect(context.capture(embed.cm)).toBeNull();

		const original = context.capture(first.cm);
		leaves.push({ view: first.view });
		listeners.get("layout-change")?.();
		expect(context.capture(first.cm)).toBeNull();
		leaves.pop();
		expect(context.validate(original)).toBe(false);
		expect(context.capture(first.cm)).not.toBeNull();
	});

	it("reconciles a new CM6 registration after Obsidian connects editor.cm", async () => {
		const { context, first, detachFirst } = fixture();
		const original = context.captureActive();
		const observer = vi.fn();
		const unsubscribe = context.observe(observer);

		detachFirst();
		delete first.view.editor.cm;
		context.attach(first.cm);
		expect(context.captureActive()).toBeNull();
		expect(context.validate(original)).toBe(false);

		first.view.editor.cm = first.cm;
		first.win.flush();
		await Promise.resolve();
		expect(context.captureActive()).toMatchObject({ cm: first.cm, file: first.view.file });
		expect(observer).toHaveBeenCalledOnce();
		unsubscribe();
		detachFirst();
		expect(context.captureActive()).not.toBeNull();
	});

	it("releases listeners and cancels frames in the registering editor's window", async () => {
		const { context, first, second, listeners, detachFirst } = fixture();
		const observer = vi.fn();
		context.observe(observer);
		detachFirst();
		expect(first.win.cancelAnimationFrame).toHaveBeenCalledOnce();
		expect(second.win.cancelAnimationFrame).not.toHaveBeenCalled();

		context.destroy();
		expect(second.win.cancelAnimationFrame).toHaveBeenCalledOnce();
		expect(listeners.size).toBe(0);
		first.win.flush();
		second.win.flush();
		await Promise.resolve();
		expect(observer).not.toHaveBeenCalled();
		expect(context.captureActive()).toBeNull();
	});
});
