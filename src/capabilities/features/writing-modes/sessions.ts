// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { WorkspaceLeaf } from "obsidian";
import type { UnisastraSettings, WritingMode, WritingModePreset } from "@/capabilities/settings";
import type { WritingModeTarget } from "./context";

type Detector = (target: WritingModeTarget) => Promise<WritingMode | null>;
type Snapshot = { mode: WritingMode; effects: WritingModePreset | null };
interface Session {
	target: WritingModeTarget;
	active: Snapshot;
	baseline: Snapshot;
	origin: "manual" | "saved" | "auto" | "default";
	/** A manual choice made over this note's own mode; it ends with the note. */
	override?: boolean;
}

export class WritingModeSessions {
	private readonly sessions = new WeakMap<WorkspaceLeaf, Session>();
	private detector: Detector | null = null;

	constructor(
		private readonly settings: () => UnisastraSettings,
		private readonly valid: (target: WritingModeTarget) => boolean,
		private readonly apply: (target: WritingModeTarget, preset: WritingModePreset | null) => void,
	) {}

	setDetector(detector: Detector | null) {
		this.detector = detector;
	}

	current(target: WritingModeTarget): WritingMode {
		const session = this.sessions.get(target.leaf);
		return session?.target === target
			? session.active.mode
			: this.settings().writingMode.activeMode;
	}

	/** The recipe copy in force on this editor, or null while it follows the plugin settings. */
	effects(target: WritingModeTarget): WritingModePreset | null {
		const session = this.sessions.get(target.leaf);
		return session?.target === target ? session.active.effects : null;
	}

	/** Change one local effect (null flips it). False when the editor has no local effects. */
	setEffect(
		target: WritingModeTarget,
		key: keyof WritingModePreset,
		value: boolean | null,
	): boolean {
		const session = this.sessions.get(target.leaf);
		const effects = this.effects(target);
		if (!session || !effects || !this.valid(target)) return false;
		const active = {
			...session.active,
			effects: { ...effects, [key]: value ?? !effects[key] },
		};
		if (session.baseline === session.active) session.baseline = active;
		session.active = active;
		this.apply(target, active.effects);
		return true;
	}

	private snapshot(mode: WritingMode): Snapshot {
		return {
			mode,
			effects: mode === "none" ? null : { ...this.settings().writingMode.presets[mode] },
		};
	}

	select(target: WritingModeTarget, mode: WritingMode) {
		if (!this.valid(target)) return;
		const prior = this.sessions.get(target.leaf);
		const active = this.snapshot(mode);
		const same = prior?.target === target ? prior : undefined;
		if (mode === "none" && same) active.effects = same.active.effects;
		const override = same && (same.override || same.origin === "auto" || same.origin === "saved");
		const baseline = override ? same.baseline : active;
		this.sessions.set(target.leaf, { target, active, baseline, origin: "manual", override });
		this.apply(target, active.effects);
	}

	reconcile(targets: readonly WritingModeTarget[]) {
		for (const target of targets) {
			const previous = this.sessions.get(target.leaf);
			if (previous?.target === target) continue;
			const sameFile =
				previous?.target.file === target.file && previous.target.view === target.view;
			if (previous && sameFile && (previous.origin === "manual" || previous.origin === "saved")) {
				this.sessions.set(target.leaf, { ...previous, target });
				this.apply(target, previous.active.effects);
				continue;
			}
			const settings = this.settings().writingMode;
			const baseline = previous?.baseline ?? { mode: settings.activeMode, effects: null };
			const saved = this.saved(target);
			const active = saved ? this.snapshot(saved) : baseline;
			const session: Session = { target, active, baseline, origin: saved ? "saved" : "default" };
			this.sessions.set(target.leaf, session);
			if (previous || active.effects) this.apply(target, active.effects);
			const detect = this.detector;
			if (!saved && detect) void this.resolve(session, detect);
		}
	}

	/** Ask again about notes already open, after a rename or a detection setting change. */
	redetect(targets: readonly WritingModeTarget[]) {
		const detect = this.detector;
		if (!detect) return;
		for (const target of targets) {
			const previous = this.sessions.get(target.leaf);
			if (previous?.target !== target) continue;
			const { origin } = previous;
			if (origin !== "auto" && (origin !== "default" || this.saved(target))) continue;
			// A new object, so an answer still pending for this editor is ignored.
			const session = { ...previous };
			this.sessions.set(target.leaf, session);
			void this.resolve(session, detect);
		}
	}

	private saved(target: WritingModeTarget): WritingMode | undefined {
		const { rememberNotes, noteModes, presets } = this.settings().writingMode;
		const stored =
			rememberNotes && Object.hasOwn(noteModes, target.file.path)
				? noteModes[target.file.path]
				: undefined;
		const known = stored === "none" || (stored && Object.hasOwn(presets, stored));
		return known ? stored : undefined;
	}

	private async resolve(session: Session, detect: Detector) {
		const { target } = session;
		let mode: WritingMode | null;
		try {
			mode = await detect(target);
		} catch (error) {
			console.warn("Unisastra daily note detection failed", error);
			return;
		}
		if (
			detect !== this.detector ||
			this.sessions.get(target.leaf) !== session ||
			!this.valid(target)
		)
			return;
		if (mode) {
			// Keeps local effect changes when the note merely still matches.
			if (session.origin === "auto" && session.active.mode === mode) return;
			session.active = this.snapshot(mode);
			session.origin = "auto";
		} else {
			if (session.origin !== "auto") return;
			session.active = session.baseline;
			session.origin = "default";
		}
		this.apply(target, session.active.effects);
	}
}
