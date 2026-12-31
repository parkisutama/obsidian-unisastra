// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Annotation, Compartment, Facet, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Platform } from "obsidian";
import type { UnisastraSettings, WritingModePreset } from "@/capabilities/settings";
import { getOutlinerReconfigureEffects } from "@/cm6/outliner";
import type UnisastraCore from "@/lib";
import type { WritingModeTarget } from "./context";

export const localModeChange = Annotation.define<boolean>();
const localMode = new Compartment();
const recipe = Facet.define<WritingModePreset>();
export const writingModeEffects = localMode.of([]);

export function effectiveSettings(tm: UnisastraCore, cm: EditorView): UnisastraSettings {
	const s = tm.settings;
	const p = cm.state?.facet?.(recipe)?.[0];
	if (!p) return s;
	return {
		...s,
		currentLine: { ...s.currentLine, isHighlightCurrentLineEnabled: p.currentLine },
		dimming: { ...s.dimming, isDimUnfocusedEnabled: p.dimming },
		hemingwayMode: { ...s.hemingwayMode, isHemingwayModeEnabled: p.hemingwayMode },
		maxChars: {
			...s.maxChars,
			isMaxCharsPerLineEnabled: p.maxChars,
			isWarnLongLineEnabled: p.maxChars,
		},
		outliner: { ...s.outliner, isOutlinerEnabled: p.outliner },
		showWhitespace: { ...s.showWhitespace, isShowWhitespaceEnabled: p.showWhitespace },
		typewriter: { ...s.typewriter, isTypewriterScrollEnabled: p.typewriter },
	};
}

function modeClasses(tm: UnisastraCore, target: WritingModeTarget, p: WritingModePreset) {
	const { isPluginActivated, enabledPlatforms } = tm.settings.general;
	const frontmatter = tm.plugin.app.metadataCache.getFileCache(target.file)?.frontmatter;
	if (
		!isPluginActivated ||
		(enabledPlatforms === "desktop" && Platform.isMobile) ||
		(enabledPlatforms === "mobile" && Platform.isDesktop) ||
		(frontmatter && Object.hasOwn(frontmatter, "unisastra") && !frontmatter.unisastra)
	)
		return "unisastra-local-mode";
	return [
		"unisastra-local-mode",
		p.currentLine && "unisastra-highlight-current-line",
		p.dimming && "unisastra-dim-unfocused",
		p.hemingwayMode && "unisastra-hemingway-mode-enabled",
		p.maxChars && "unisastra-max-chars-per-line unisastra-warn-long-line",
		p.showWhitespace && "unisastra-show-whitespace",
		p.typewriter && "unisastra-typewriter-scroll",
	]
		.filter(Boolean)
		.join(" ");
}

export function dispatchMode(
	tm: UnisastraCore,
	target: WritingModeTarget,
	p: WritingModePreset | null,
) {
	if (!tm.writingModeContext.validate(target)) return;
	const outliner = tm.settings.outliner;
	target.cm.dispatch({
		effects: [
			localMode.reconfigure(
				p
					? [
							recipe.of({ ...p }),
							EditorView.editorAttributes.of({ class: modeClasses(tm, target, p) }),
						]
					: [],
			),
			...getOutlinerReconfigureEffects(
				{ ...outliner, isOutlinerEnabled: p?.outliner ?? outliner.isOutlinerEnabled },
				(view, pos) => tm.outlinerFocusAtPosition(view, pos),
			),
		],
		annotations: [Transaction.addToHistory.of(false), localModeChange.of(true)],
	});
}
