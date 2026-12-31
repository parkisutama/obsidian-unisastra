// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { type App, Modal, Notice, TFile, TFolder, type WorkspaceLeaf } from "obsidian";
import type UnisastraCore from "@/lib";
import { dailySources, localDateOf, previewDailyPath, SOURCE_NAMES } from "./activation";
import type { LocalDate } from "./daily-path";
import { resolveDate, type SourceId } from "./resolve";

/** Resolves to true only when the writer chooses Create */
export type CreatePrompt = (app: App, path: string, signal: AbortSignal) => Promise<boolean>;

/** DOM only. Obsidian closes it on Escape. */
export function openCreateModal(app: App, path: string, signal: AbortSignal): Promise<boolean> {
	return new Promise((resolve) => {
		const opener = activeDocument.activeElement as HTMLElement | null;
		const modal = new Modal(app);
		const close = () => modal.close();
		let confirmed = false;
		modal.onClose = () => {
			signal.removeEventListener("abort", close);
			opener?.focus();
			resolve(confirmed);
		};
		modal.setTitle("Create today's journal?");

		const doc = modal.contentEl.ownerDocument;
		const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") => {
			const el = doc.createElement(tag);
			el.textContent = text;
			return el;
		};
		const buttons = element("div");
		buttons.className = "modal-button-container";
		const create = element("button", "Create");
		create.type = "button";
		create.className = "mod-cta";
		const cancel = element("button", "Cancel");
		cancel.type = "button";
		buttons.append(create, cancel);
		create.addEventListener("click", () => {
			confirmed = true;
			close();
		});
		cancel.addEventListener("click", close);
		// The Enter that ran the command, still held, must not also confirm.
		buttons.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && event.repeat) {
				event.preventDefault();
			}
		});

		modal.contentEl.append(element("p", `Create an empty note at ${path}.`), buttons);
		signal.addEventListener("abort", close);
		modal.open();
		create.focus();
	});
}

interface Today {
	date: LocalDate;
	path: string;
	sources: SourceId[];
}

function resolveToday(tm: UnisastraCore, now: () => Date): Today | { reason: string } {
	const { journaling } = tm.settings;
	const date = localDateOf(now());
	const sources = dailySources(journaling, tm.dailySources);
	const destination = resolveDate(journaling.source, sources, date);
	if (destination.status === "match") {
		return { date, path: destination.path, sources: destination.sources };
	}
	const preview = previewDailyPath(journaling, date, tm.dailySources);
	return { reason: preview.ok ? "Try again" : preview.reason };
}

/** Everything a confirmation was given for; a change to any of it voids the confirmation */
function fingerprint(tm: UnisastraCore, { date, path }: Today): string {
	const { source, folder, pattern } = tm.settings.journaling;
	return JSON.stringify([source, folder, pattern, date, path]);
}

/** A leaf already showing the file, preferring the current one. Deferred leaves count too. */
function leafShowing(app: App, path: string): WorkspaceLeaf | null {
	const shows = (leaf: WorkspaceLeaf) => {
		const view = leaf.getViewState();
		return view.type === "markdown" && view.state?.file === path;
	};
	const recent = app.workspace.getMostRecentLeaf();
	if (recent && shows(recent)) {
		return recent;
	}
	let found: WorkspaceLeaf | null = null;
	app.workspace.iterateAllLeaves((leaf) => {
		if (!found && shows(leaf)) {
			found = leaf;
		}
	});
	return found;
}

async function openFile(app: App, file: TFile): Promise<void> {
	let leaf = leafShowing(app, file.path);
	if (!leaf) {
		// Unlike the most recent leaf itself, this leaves a pinned tab alone.
		leaf = app.workspace.getLeaf(false);
		await leaf.openFile(file);
	}
	await app.workspace.revealLeaf(leaf);
	app.workspace.setActiveLeaf(leaf, { focus: true });
}

/** Opens what is at the path (true), or says why it cannot (false). Null: the path is free. */
async function openExisting(app: App, path: string): Promise<boolean | null> {
	const found = app.vault.getAbstractFileByPath(path);
	if (found instanceof TFile) {
		await openFile(app, found);
		return true;
	}
	if (found instanceof TFolder) {
		new Notice(`${path} is a folder, so today's journal cannot be opened.`);
		return false;
	}
	const lower = path.toLowerCase();
	const other = app.vault.getAllLoadedFiles().find((item) => item.path.toLowerCase() === lower);
	if (other) {
		new Notice(`${other.path} differs from ${path} only in letter case. Rename it first.`);
		return false;
	}
	return null;
}

function missingFolder(app: App, path: string): boolean {
	const folder = path.slice(0, Math.max(path.lastIndexOf("/"), 0));
	if (folder === "" || app.vault.getAbstractFileByPath(folder) instanceof TFolder) {
		return false;
	}
	new Notice(`Folder "${folder}" does not exist. Create it, then try again.`);
	return true;
}

async function createNote(app: App, path: string): Promise<boolean> {
	let file: TFile;
	try {
		file = await app.vault.create(path, "");
	} catch (error) {
		// Someone else may have created it first. Open theirs; never write over it.
		const opened = await openExisting(app, path);
		if (opened === null) {
			console.error("Unisastra: creating today's journal failed.", error);
			new Notice(`Could not create ${path}.`);
		}
		return opened === true;
	}
	await openFile(app, file);
	return true;
}

async function openOrCreate(
	tm: UnisastraCore,
	today: Today,
	confirm: CreatePrompt,
	now: () => Date,
	signal: AbortSignal,
): Promise<boolean> {
	const { app } = tm.plugin;
	const { path } = today;
	const existing = await openExisting(app, path);
	if (existing !== null) {
		return existing;
	}
	// Core and Navigator have no public way to create a note from their template.
	if (tm.settings.journaling.source !== "custom") {
		const names = today.sources.map((id) => SOURCE_NAMES[id]).join(" or ");
		new Notice(`Today's journal does not exist yet. Create it from ${names}: ${path}`);
		return false;
	}
	if (missingFolder(app, path)) {
		return false;
	}
	const asked = fingerprint(tm, today);
	if (!(await confirm(app, path, signal)) || signal.aborted) {
		return false;
	}
	const current = resolveToday(tm, now);
	if ("reason" in current || fingerprint(tm, current) !== asked) {
		new Notice("The date or journal settings changed. Run open today's journal again.");
		return false;
	}
	const appeared = await openExisting(app, path);
	if (appeared !== null) {
		return appeared;
	}
	return !missingFolder(app, path) && createNote(app, path);
}

interface State {
	unload: AbortController;
	running: Map<string, Promise<boolean>>;
}

const states = new WeakMap<UnisastraCore, State>();

function stateOf(tm: UnisastraCore): State {
	let state = states.get(tm);
	if (!state) {
		const unload = new AbortController();
		tm.plugin.register(() => unload.abort());
		state = { unload, running: new Map() };
		states.set(tm, state);
	}
	return state;
}

/**
 * Opens today's daily note, offering to create it for the custom source only. Needs no editor.
 * Calls for the same path share one operation, so there is one dialog and one file.
 * Resolves to false when the note was not opened; the reason has been said by then.
 */
export function openTodayJournal(
	tm: UnisastraCore,
	confirm: CreatePrompt = openCreateModal,
	now: () => Date = () => new Date(),
): Promise<boolean> {
	if (!tm.toolbar.platformAllowed()) {
		return Promise.resolve(false);
	}
	const today = resolveToday(tm, now);
	if ("reason" in today) {
		new Notice(`Cannot open today's journal. ${today.reason}.`);
		return Promise.resolve(false);
	}
	const { running, unload } = stateOf(tm);
	const key = today.path.toLowerCase();
	let operation = running.get(key);
	if (!operation) {
		operation = openOrCreate(tm, today, confirm, now, unload.signal)
			.catch((error: unknown) => {
				console.error("Unisastra: opening today's journal failed.", error);
				new Notice("Could not open today's journal.");
				return false;
			})
			.finally(() => running.delete(key));
		running.set(key, operation);
	}
	return operation;
}
