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

	reconcile(targets: readonly WritingModeTarget[], refresh = false) {
		for (const target of targets) {
			const previous = this.sessions.get(target.leaf);
			if (previous?.target === target && !refresh) continue;
			const sameFile =
				previous?.target.file === target.file && previous.target.view === target.view;
			if (previous && sameFile && (previous.origin === "manual" || previous.origin === "saved")) {
				if (previous.target !== target) {
					this.sessions.set(target.leaf, { ...previous, target });
					this.apply(target, previous.active.effects);
				}
				continue;
			}
			const settings = this.settings().writingMode;
			const baseline = previous?.baseline ?? { mode: settings.activeMode, effects: null };
			const stored =
				settings.rememberNotes && Object.hasOwn(settings.noteModes, target.file.path)
					? settings.noteModes[target.file.path]
					: undefined;
			const known = stored === "none" || (stored && Object.hasOwn(settings.presets, stored));
			const saved = known ? stored : undefined;
			const active = saved ? this.snapshot(saved) : baseline;
			const session: Session = { target, active, baseline, origin: saved ? "saved" : "default" };
			this.sessions.set(target.leaf, session);
			if (previous || active.effects) this.apply(target, active.effects);
			const detect = this.detector;
			if (!saved && detect) void this.resolve(session, detect);
		}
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
			!mode ||
			detect !== this.detector ||
			this.sessions.get(target.leaf) !== session ||
			!this.valid(target)
		)
			return;
		session.active = this.snapshot(mode);
		session.origin = "auto";
		this.apply(target, session.active.effects);
	}
}
