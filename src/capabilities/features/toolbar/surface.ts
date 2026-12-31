// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

// Contract between the controller, which owns targets and lifecycle, and the DOM in
// components/floaty-toolbar. A host stops answering as soon as its surface is dropped.
import type { EditorView } from "@codemirror/view";
import type { WritingMode } from "@/capabilities/settings";
import type { ToolbarAction } from "./actions";
import type { ToolbarTarget } from "./executor";
import type { ToolbarActionId, ToolbarItemId, ToolbarModeId, ToolbarSettings } from "./settings";

export type SurfaceKind = "dock" | "selection";
export type OptionalActionId = Exclude<ToolbarActionId, ToolbarItemId>;

export interface ToolbarCalloutOption {
	readonly id: string;
	readonly label: string;
}
export interface OptionalActionView {
	readonly icon: string;
	readonly label: string;
}
/** The existing Writing Focus, supplied by composition; the toolbar stores no state of its own. */
export interface DockFocus {
	readonly focusedDocument: Document | null;
	disableFocusMode: () => void;
	enableFocusMode: () => void;
	onChange: (listener: () => void) => () => void;
}
export interface GuidedStep {
	readonly icon: string;
	readonly id: string;
	/** Accessible name and tooltip. */
	readonly label: string;
}
export interface GuidedView {
	readonly primary: GuidedStep & { readonly text: string };
	readonly secondary: GuidedStep | null;
	/** The text counts minutes, so the dock redraws when the clock does. */
	readonly ticking: boolean;
}
/** A fixed dock control outside the writer's action list, supplied by composition. */
export interface GuidedControl {
	run: (id: string, editor: EditorView) => void;
	/** Null when this mode has no guided control. */
	view: (mode: ToolbarModeId, editor: EditorView) => GuidedView | null;
}
export interface SurfaceModel {
	readonly callouts: readonly ToolbarCalloutOption[];
	/** False restores a dimmed dock. */
	readonly dimAllowed: boolean;
	/** Dock bounds the selection toolbar has to avoid. */
	readonly dockRect: DOMRect | null;
	readonly dockStyle: ToolbarSettings["dockStyle"];
	readonly docked: boolean;
	/** False hides the actions of an auto-hiding dock; the mode picker stays. */
	readonly expanded: boolean;
	/** This dock's window is in writing focus. */
	readonly focused: boolean;
	/** Only docks show it. */
	readonly guided: GuidedView | null;
	readonly headingLevel: number;
	/** Full stored order, including optional actions that are unavailable right now. */
	readonly items: readonly ToolbarActionId[];
	readonly locked: boolean;
	readonly mode: ToolbarModeId;
	readonly modes: ReadonlyArray<{ mode: WritingMode; label: string }>;
	readonly optional: Partial<Record<OptionalActionId, OptionalActionView>>;
	/** Selection head in viewport coordinates, or null to hide the selection toolbar. */
	readonly selection: { bottom: number; left: number; top: number } | null;
}
export interface SurfaceHost {
	/** Pins the current editor, document and range; call when a menu opens or an action starts. */
	capture: () => ToolbarTarget | null;
	readonly doc: Document;
	execute: (action: ToolbarAction, target: ToolbarTarget | null) => void;
	focusEditor: () => void;
	readonly kind: SurfaceKind;
	readonly mount: HTMLElement;
	openCalloutManager: () => void;
	reorder: (mode: ToolbarModeId, order: ToolbarActionId[]) => void;
	reportDock: (event: "leave" | "reveal", held: boolean) => void;
	runGuided: (id: string) => void;
	runOptional: (id: OptionalActionId) => void;
	selectMode: (mode: WritingMode) => void;
	toggleFocus: () => void;
	togglePin: () => void;
}
export interface ToolbarSurface {
	destroy: () => void;
	/** Fades a dock until the pointer or keyboard comes back to it; no render involved. */
	dim: () => void;
	rect: () => DOMRect | null;
	update: (model: SurfaceModel) => void;
}
export type SurfaceFactory = (host: SurfaceHost) => ToolbarSurface;
