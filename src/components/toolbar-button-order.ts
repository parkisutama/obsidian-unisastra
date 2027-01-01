// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { Setting } from "obsidian";
import {
	TOOLBAR_ACTION_IDS,
	TOOLBAR_ACTION_LABELS,
	TOOLBAR_ITEMS,
	type ToolbarActionId,
	type ToolbarItemId,
	type ToolbarModeId,
} from "@/capabilities/features/toolbar/settings";
import { WRITING_MODES } from "@/capabilities/features/writing-modes/modes";
import type UnisastraCore from "@/lib";

/** Swaps `order[index]` with its neighbor at `index + delta`, in place. No-op past either end. */
export function moveToolbarItem<T>(order: T[], index: number, delta: number): void {
	const targetIndex = index + delta;
	if (targetIndex < 0 || targetIndex >= order.length) {
		return;
	}
	const [item] = order.splice(index, 1);
	order.splice(targetIndex, 0, item as T);
}

/** Actions that can still be added: every formatting item, plus optional ones that work right now. */
export function addableActions(
	order: readonly ToolbarActionId[],
	optional: object,
): ToolbarActionId[] {
	return TOOLBAR_ACTION_IDS.filter(
		(id) =>
			!order.includes(id) &&
			((TOOLBAR_ITEMS as readonly string[]).includes(id) || Object.hasOwn(optional, id)),
	);
}

function save(tm: UnisastraCore): void {
	tm.saveSettings().catch((error) => {
		console.error("Failed to save settings:", error);
	});
}

/**
 * Rows with real buttons, so every change works from the keyboard. `changed` redraws, and gets
 * the control that should have focus afterwards because the pressed one no longer exists.
 */
function renderOrder<T extends ToolbarActionId>(
	container: HTMLElement,
	order: T[],
	changed: (focus: string) => void,
	removable: boolean,
): void {
	for (const [index, id] of order.entries()) {
		const label = TOOLBAR_ACTION_LABELS[id];
		const row = new Setting(container).setName(label);
		for (const [icon, name, delta] of [
			["arrow-up", "up", -1],
			["arrow-down", "down", 1],
		] as const) {
			row.addButton((button) => {
				button
					.setIcon(icon)
					.setTooltip(`Move ${label} ${name}`)
					.setDisabled(index + delta < 0 || index + delta >= order.length)
					.onClick(() => {
						moveToolbarItem(order, index, delta);
						const next = index + delta;
						const atEnd = next + delta < 0 || next + delta >= order.length;
						changed(`${id}:${atEnd ? (delta < 0 ? "down" : "up") : name}`);
					});
				button.buttonEl.dataset.toolbarControl = `${id}:${name}`;
			});
		}
		if (removable) {
			row.addButton((button) => {
				button
					.setIcon("trash-2")
					.setTooltip(`Remove ${label}`)
					.onClick(() => {
						order.splice(index, 1);
						const neighbor = order[Math.min(index, order.length - 1)];
						changed(neighbor ? `${neighbor}:remove` : "add");
					});
				button.buttonEl.dataset.toolbarControl = `${id}:remove`;
			});
		}
	}
}

function section(
	container: HTMLElement,
	draw: (body: HTMLElement, redraw: (focus: string) => void) => void,
): void {
	const body = container.createDiv();
	const redraw = (focus: string) => {
		body.empty();
		draw(body, redraw);
		body.querySelector<HTMLElement>(`[data-toolbar-control="${focus}"]`)?.focus();
	};
	draw(body, redraw);
}

/**
 * Settings counterpart to long-pressing an item on either surface: both edit the same lists.
 * The selection toolbar has one order; the dock has a list per writing mode.
 */
export function renderToolbarButtonOrder(container: HTMLElement, tm: UnisastraCore): void {
	new Setting(container)
		.setName("Selection toolbar order")
		.setDesc("You can also long-press an item on the toolbar and drag it.")
		.setHeading();
	section(container, (body, redraw) =>
		renderOrder<ToolbarItemId>(
			body,
			tm.settings.toolbar.buttonOrder,
			(focus) => {
				save(tm);
				redraw(focus);
			},
			false,
		),
	);

	let mode: ToolbarModeId = "none";
	new Setting(container)
		.setName("Dock actions")
		.setDesc("Each writing mode has its own list. An empty list leaves only the mode picker.")
		.setHeading();
	section(container, (body, redraw) => {
		const lists = tm.settings.toolbar.actionsByMode;
		const order = lists[mode];
		const changed = (focus: string) => {
			save(tm);
			redraw(focus);
		};
		new Setting(body).setName("Writing mode").addDropdown((dropdown) => {
			for (const { mode: id, label } of WRITING_MODES) {
				dropdown.addOption(id, label);
			}
			dropdown.setValue(mode).onChange((value) => {
				mode = value as ToolbarModeId;
				redraw("mode");
			});
			dropdown.selectEl.dataset.toolbarControl = "mode";
		});
		renderOrder(body, order, changed, true);
		const addable = addableActions(order, tm.toolbar.optionalActions());
		if (addable.length === 0) {
			return;
		}
		new Setting(body).setName("Add action").addDropdown((dropdown) => {
			dropdown.addOption("", "Choose an action");
			for (const id of addable) {
				dropdown.addOption(id, TOOLBAR_ACTION_LABELS[id]);
			}
			dropdown.onChange((value) => {
				if (value) {
					order.push(value as ToolbarActionId);
					changed("add");
				}
			});
			dropdown.selectEl.dataset.toolbarControl = "add";
		});
	});
}
