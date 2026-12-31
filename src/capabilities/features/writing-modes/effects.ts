// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Annotation, Compartment, type Extension, Facet, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Platform, type TFile } from "obsidian";
import type { UnisastraSettings, WritingModePreset } from "@/capabilities/settings";
import { getOutlinerReconfigureEffects } from "@/cm6/outliner";
import type UnisastraCore from "@/lib";
import type { WritingModeTarget } from "./context";

export const localModeChange = Annotation.define<boolean>();
const localMode = new Compartment();
const recipe = Facet.define<WritingModePreset>();
const localClasses = Facet.define<string>({
	enables: (self) =>
		EditorView.editorAttributes.computeN([self], (state) =>
			state.facet(self).map((value) => ({ class: value })),
		),
});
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

const LOCAL_CLASS = "unisastra-local-mode";

export function isOptedOut(tm: UnisastraCore, file: TFile): boolean {
	const frontmatter = tm.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
	return Boolean(frontmatter && Object.hasOwn(frontmatter, "unisastra") && !frontmatter.unisastra);
}

/** Null leaves the editor to the window classes; the bare local class shields it from them. */
function modeClasses(
	tm: UnisastraCore,
	target: WritingModeTarget,
	p: WritingModePreset | null,
): string | null {
	const { isPluginActivated, enabledPlatforms } = tm.settings.general;
	if (isOptedOut(tm, target.file)) return LOCAL_CLASS;
	if (!p) return null;
	if (
		!isPluginActivated ||
		(enabledPlatforms === "desktop" && Platform.isMobile) ||
		(enabledPlatforms === "mobile" && Platform.isDesktop)
	)
		return LOCAL_CLASS;
	return [
		LOCAL_CLASS,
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

function localExtensions(p: WritingModePreset | null, classes: string | null): Extension[] {
	return [...(p ? [recipe.of({ ...p })] : []), ...(classes ? [localClasses.of(classes)] : [])];
}

const localAnnotations = () => [Transaction.addToHistory.of(false), localModeChange.of(true)];

/** Re-evaluate the classes after a settings or frontmatter change, keeping the recipe. */
export function refreshModeClasses(tm: UnisastraCore, target: WritingModeTarget): void {
	if (!tm.writingModeContext.validate(target)) return;
	const p = target.cm.state.facet(recipe)[0] ?? null;
	const classes = modeClasses(tm, target, p);
	if (classes === (target.cm.state.facet(localClasses)[0] ?? null)) return;
	target.cm.dispatch({
		effects: localMode.reconfigure(localExtensions(p, classes)),
		annotations: localAnnotations(),
	});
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
			localMode.reconfigure(localExtensions(p, modeClasses(tm, target, p))),
			...getOutlinerReconfigureEffects(
				{ ...outliner, isOutlinerEnabled: p?.outliner ?? outliner.isOutlinerEnabled },
				(view, pos) => tm.outlinerFocusAtPosition(view, pos),
			),
		],
		annotations: localAnnotations(),
	});
}
