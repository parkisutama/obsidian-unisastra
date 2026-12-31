// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import SetWritingModeCommand from "@/capabilities/commands/set-writing-mode";
import {
	dispatchMode,
	effectiveSettings,
	writingModeEffects,
} from "@/capabilities/features/writing-modes/effects";
import { DEFAULT_SETTINGS } from "@/capabilities/settings";
import { createOutlinerExtension } from "@/cm6/outliner";
import { getEditorDom, getScrollDom, getSizerDom } from "@/cm6/selectors";

it("WM-01/02 applies both Line Width flags in one local transaction without mutating recipes or selection", () => {
	const settings = structuredClone(DEFAULT_SETTINGS);
	const getFileCache = vi.fn().mockReturnValue({});
	const tm = {
		settings,
		plugin: { app: { metadataCache: { getFileCache } } },
		writingModeContext: { validate: () => true },
	};
	function editor() {
		const cm = {
			state: EditorState.create({
				doc: "test",
				selection: { anchor: 1, head: 3 },
				extensions: [writingModeEffects, createOutlinerExtension(settings.outliner, vi.fn())],
			}),
			dispatch: vi.fn((spec: Parameters<EditorState["update"]>[0]) => {
				cm.state = cm.state.update(spec).state;
			}),
		};
		return cm;
	}
	const a = editor(),
		b = editor();
	const initial = b.state;
	const preset = settings.writingMode.presets.editing;
	dispatchMode(tm as never, { cm: a } as never, preset);
	const classes = () => a.state.facet(EditorView.editorAttributes);
	expect(classes()).toContainEqual({
		class: expect.stringContaining("unisastra-max-chars-per-line unisastra-warn-long-line"),
	});
	preset.maxChars = false;
	const read = () => effectiveSettings(tm as never, a as never).maxChars;
	expect(read()).toMatchObject({ isWarnLongLineEnabled: true, isMaxCharsPerLineEnabled: true });
	expect(a.dispatch).toHaveBeenCalledTimes(1);
	expect(a.state.selection.eq(initial.selection)).toBe(true);
	expect(a.state.doc.eq(initial.doc)).toBe(true);
	expect(effectiveSettings(tm as never, b as never)).toBe(settings);
	dispatchMode(tm as never, { cm: a } as never, preset);
	expect(read()).toMatchObject({ isWarnLongLineEnabled: false, isMaxCharsPerLineEnabled: false });
	getFileCache.mockReturnValue({ frontmatter: { unisastra: false } });
	dispatchMode(tm as never, { cm: a } as never, { ...preset, dimming: true });
	expect(classes()).toContainEqual({ class: "unisastra-local-mode" });
	dispatchMode(tm as never, { cm: a } as never, null);
	expect(effectiveSettings(tm as never, a as never)).toBe(settings);
});

it("WM-01 queries only the target editor even when another split is focused", () => {
	const sizer = {};
	const view = { dom: { querySelector: () => sizer }, scrollDOM: { querySelector: () => sizer } };
	expect(getEditorDom(view as never)).toBe(view.dom);
	expect(getScrollDom(view as never)).toBe(view.scrollDOM);
	expect(getSizerDom(view as never)).toBe(sizer);
});

it("WM-01/07 keeps legacy commands inert without an eligible active editor", () => {
	const addCommand = vi.fn(),
		select = vi.fn(),
		saveSettings = vi.fn();
	const tm = {
		plugin: { addCommand },
		writingModeContext: { captureActive: () => null },
		writingModes: { select },
		saveSettings,
	};
	new SetWritingModeCommand(tm as never, "editing", "Editing").load();
	const command = addCommand.mock.calls[0][0];
	expect(command.id).toBe("set-writing-mode-editing");
	command.callback();
	expect(select).not.toHaveBeenCalled();
	expect(saveSettings).not.toHaveBeenCalled();
});
