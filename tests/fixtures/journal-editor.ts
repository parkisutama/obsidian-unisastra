// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { history } from "@codemirror/commands";
import { codeFolding } from "@codemirror/language";
import { EditorState, type Extension, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { TFile } from "obsidian";
import { vi } from "vitest";
import { ToolbarController } from "@/capabilities/features/toolbar/controller";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { outlinerStateField } from "@/cm6/outliner/state-field";

/**
 * A real ToolbarController over a fake editor, so journal actions meet the real guards.
 * Callers mock "obsidian". `|` in the text marks the caret; two of them a selection.
 */
export function journalEditor(marked: string, extensions: Extension = []) {
	const anchor = marked.indexOf("|");
	const rest = marked.slice(anchor + 1);
	const second = rest.indexOf("|");
	const text = marked.replaceAll("|", "");
	const selection =
		anchor < 0 ? { anchor: 0 } : { anchor, head: second < 0 ? anchor : anchor + second };

	const settings = structuredClone(DEFAULT_SETTINGS);
	settings.general.isPluginActivated = true;
	settings.toolbar.dockEnabled = false;
	settings.toolbar.selectionEnabled = false;

	const frontmatter: Record<string, unknown> = {};
	const file = { path: "Daily/2026-12-31.md" } as TFile;
	const flags = { active: true, source: true, generation: 0 };
	const tokens = new Map<number, { cm: EditorView; file: TFile }>();

	const cm = {
		composing: false,
		compositionStarted: false,
		dom: { isConnected: true },
		focus: vi.fn(),
		state: EditorState.create({
			doc: text,
			selection,
			extensions: [
				history(),
				codeFolding(),
				outlinerStateField,
				EditorState.allowMultipleSelections.of(true),
				extensions,
			],
		}),
		dispatch: (spec: TransactionSpec) => {
			cm.state = cm.state.update(spec).state;
		},
	};
	const view = cm as unknown as EditorView;
	const token = () => {
		if (!flags.source) return null;
		let current = tokens.get(flags.generation);
		if (!current) {
			current = { cm: view, file };
			tokens.set(flags.generation, current);
		}
		return current;
	};
	const addCommand = vi.fn();
	const core = {
		settings,
		writingModeContext: {
			capture: () => token(),
			validate: (captured: unknown) => captured !== null && captured === token() && flags.active,
		},
		plugin: {
			addCommand,
			app: { metadataCache: { getFileCache: () => ({ frontmatter }) } },
		},
	} as Record<string, unknown>;
	const toolbar = new ToolbarController(core as never);
	core.toolbar = toolbar;

	return {
		addCommand,
		cm,
		flags,
		frontmatter,
		settings,
		tm: core as never,
		toolbar,
		view,
		text: () => cm.state.doc.toString(),
		marked: () => {
			const { anchor: a, head: h } = cm.state.selection.main;
			const doc = cm.state.doc.toString();
			const [from, to] = [Math.min(a, h), Math.max(a, h)];
			const tail = from === to ? "" : `|${doc.slice(from, to)}`;
			return `${doc.slice(0, from)}${tail}|${doc.slice(to)}`;
		},
	};
}

export type JournalEditor = ReturnType<typeof journalEditor>;
