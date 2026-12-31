// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { setIcon } from "obsidian";
import type { ToolbarAction } from "@/capabilities/features/toolbar/actions";
import type { ToolbarTarget } from "@/capabilities/features/toolbar/executor";
import type { ToolbarActionId, ToolbarItemId } from "@/capabilities/features/toolbar/settings";
import type {
	GuidedStep,
	GuidedView,
	OptionalActionId,
	SurfaceFactory,
	SurfaceModel,
} from "@/capabilities/features/toolbar/surface";
import { LongPressReorder } from "./reorder";

const TOOLBAR_BUTTONS: ReadonlyArray<{
	action: ToolbarAction;
	icon: string;
	id: Exclude<ToolbarItemId, "callout" | "heading">;
	title: string;
}> = [
	{ id: "bold", action: { kind: "bold" }, icon: "bold", title: "Bold" },
	{ id: "italic", action: { kind: "italic" }, icon: "italic", title: "Italic" },
	{
		id: "strikethrough",
		action: { kind: "strikethrough" },
		icon: "strikethrough",
		title: "Strikethrough",
	},
	{ id: "code", action: { kind: "code" }, icon: "code", title: "Code" },
	{
		id: "highlight",
		action: { kind: "highlight" },
		icon: "highlighter",
		title: "Highlight",
	},
	{
		id: "link",
		action: { kind: "link" },
		icon: "link",
		title: "Insert or remove link",
	},
];

const HEADING_OPTIONS: ReadonlyArray<{
	full: string;
	level: 0 | 1 | 2 | 3 | 4;
	short: string;
}> = [
	{ level: 0, short: "P", full: "Paragraph" },
	{ level: 1, short: "H1", full: "Heading 1" },
	{ level: 2, short: "H2", full: "Heading 2" },
	{ level: 3, short: "H3", full: "Heading 3" },
	{ level: 4, short: "H4", full: "Heading 4" },
];

const MARGIN_PX = 8;
/** Below this pane width the guided button keeps only its icon. */
const NARROW_PANE_PX = 360;
const BASE = "unisastra-floaty-toolbar";
const DOCK_CLASS = `${BASE}-dock`;

type Rect = Pick<DOMRect, "bottom" | "left" | "right" | "top">;

function overlaps(a: Rect, b: Rect): boolean {
	return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** How far the status bar reaches into the editor pane; it floats over the window's corner. */
export function statusBarOverlapPx(pane: Rect, statusBar: Rect | null): number {
	return statusBar && overlaps(pane, statusBar) ? pane.bottom - statusBar.top : 0;
}

/** Above the selection when that fits and clears the dock, otherwise below it. */
export function selectionPlacement(
	anchor: { bottom: number; left: number; top: number },
	size: { height: number; width: number },
	viewport: { height: number; width: number },
	dock: Rect | null,
): { left: number; top: number } {
	const maxLeft = viewport.width - size.width - MARGIN_PX;
	const left = Math.max(MARGIN_PX, Math.min(anchor.left - size.width / 2, maxLeft));
	const above = anchor.top - size.height - MARGIN_PX;
	const below = anchor.bottom + MARGIN_PX;
	const fits = (top: number) => {
		const box = { left, right: left + size.width, top, bottom: top + size.height };
		return (
			top >= MARGIN_PX &&
			box.bottom <= viewport.height - MARGIN_PX &&
			!(dock && overlaps(box, dock))
		);
	};
	const top = [above, below].find(fits) ?? Math.max(above, MARGIN_PX);
	return { left, top };
}

interface MenuItem {
	checked?: boolean;
	label: string;
	onSelect: () => void;
}

export const createFloatyToolbarSurface: SurfaceFactory = (host) => {
	const { doc, kind, mount } = host;
	const win = doc.defaultView ?? window;
	const docked = kind === "dock";

	function element(cls: string, tag = "div"): HTMLElement {
		const el = doc.createElement(tag);
		el.className = cls;
		return el;
	}
	function activatable(
		el: HTMLElement,
		label: string,
		onActivate: (event: MouseEvent | KeyboardEvent) => void,
	): void {
		el.setAttribute("role", "button");
		// Obsidian shows a tooltip for aria-label; a title would add the browser's own.
		el.setAttribute("aria-label", label);
		el.tabIndex = 0;
		el.addEventListener("click", (event) => {
			event.preventDefault();
			if (!reorder.consumeSuppressClick()) {
				onActivate(event);
			}
		});
		el.addEventListener("keydown", (event) => {
			if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				onActivate(event);
			}
		});
	}

	const root = element(docked ? `${BASE} ${DOCK_CLASS}` : BASE);
	root.setAttribute("role", "toolbar");
	root.setAttribute("aria-label", docked ? "Writing dock" : "Formatting toolbar");
	root.hidden = !docked;
	// Keep the editor's focus and selection while the pointer uses a control.
	root.addEventListener("mousedown", (event) => {
		event.preventDefault();
		// A new press starts a new click; only the click that ends a drag is swallowed.
		reorder.consumeSuppressClick();
	});

	let model: SurfaceModel | null = null;
	let pointerInside = false;
	let focusInside = false;
	let menu: { close: (restoreFocus: boolean) => void; trigger: HTMLElement } | null = null;

	function reportDock(): void {
		if (docked) {
			const held = focusInside || menu !== null;
			host.reportDock(pointerInside || held ? "reveal" : "leave", held);
		}
	}
	root.addEventListener("mouseenter", () => {
		undim();
		pointerInside = true;
		reportDock();
	});
	root.addEventListener("mouseleave", () => {
		pointerInside = false;
		reportDock();
	});
	root.addEventListener("focusin", () => {
		undim();
		focusInside = true;
		reportDock();
	});
	root.addEventListener("focusout", (event) => {
		if (!root.contains(event.relatedTarget as Node | null)) {
			focusInside = false;
			reportDock();
		}
	});

	// The pane is only watched while dimmed. The first mousemove just records where the pointer is:
	// content scrolling under a still pointer fires one too, at unchanged screen coordinates.
	let dimmed = false;
	let pointerAt: string | null = null;
	function onPaneMove(event: MouseEvent): void {
		const at = `${event.screenX},${event.screenY}`;
		if (pointerAt !== null && at !== pointerAt) {
			undim();
		} else {
			pointerAt = at;
		}
	}
	function undim(): void {
		if (dimmed) {
			dimmed = false;
			mount.removeEventListener("mousemove", onPaneMove);
			root.classList.remove(`${DOCK_CLASS}-dimmed`);
		}
	}

	function openMenu(trigger: HTMLElement, label: string, items: readonly MenuItem[]): void {
		const panel = element(`${BASE}-dropdown-panel`);
		panel.setAttribute("role", "menu");
		panel.setAttribute("aria-label", label);
		const close = (restoreFocus: boolean) => {
			if (menu?.trigger !== trigger) {
				return;
			}
			menu = null;
			doc.removeEventListener("mousedown", onOutside, true);
			panel.remove();
			trigger.classList.remove("is-open");
			trigger.setAttribute("aria-expanded", "false");
			if (restoreFocus && trigger.isConnected) {
				trigger.focus();
			}
			reportDock();
		};
		const onOutside = (event: MouseEvent) => {
			const node = event.target as Node;
			if (!(panel.contains(node) || trigger.contains(node))) {
				close(false);
			}
		};
		const rows = items.map((item) => {
			const row = element(`${BASE}-dropdown-item`);
			row.setAttribute("role", item.checked === undefined ? "menuitem" : "menuitemradio");
			if (item.checked !== undefined) {
				row.setAttribute("aria-checked", String(item.checked));
			}
			row.tabIndex = -1;
			row.textContent = item.label;
			row.addEventListener("click", () => {
				// A refused action leaves focus here; an accepted one moves it to the editor.
				close(true);
				item.onSelect();
			});
			panel.appendChild(row);
			return row;
		});
		panel.addEventListener("keydown", (event) => {
			const index = rows.indexOf(doc.activeElement as HTMLElement);
			const moves: Record<string, number> = {
				ArrowDown: (index + 1) % rows.length,
				ArrowUp: (index - 1 + rows.length) % rows.length,
				Home: 0,
				End: rows.length - 1,
			};
			if (Object.hasOwn(moves, event.key)) {
				rows[moves[event.key] as number]?.focus();
			} else if (event.key === "Enter" || event.key === " ") {
				rows[index]?.click();
			} else if (event.key === "Escape" || event.key === "Tab") {
				close(true);
			} else {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
		});

		doc.body.appendChild(panel);
		const anchor = trigger.getBoundingClientRect();
		const size = panel.getBoundingClientRect();
		const maxLeft = win.innerWidth - size.width - MARGIN_PX;
		panel.style.left = `${Math.max(MARGIN_PX, Math.min(anchor.left, maxLeft))}px`;
		const below = anchor.bottom + 4;
		panel.style.top =
			docked || below + size.height > win.innerHeight
				? `${Math.max(MARGIN_PX, anchor.top - size.height - 4)}px`
				: `${below}px`;
		undim();
		menu = { close, trigger };
		trigger.classList.add("is-open");
		trigger.setAttribute("aria-expanded", "true");
		doc.addEventListener("mousedown", onOutside, true);
		rows[
			Math.max(
				0,
				items.findIndex((item) => item.checked),
			)
		]?.focus();
		reportDock();
	}
	function menuTrigger(cls: string, label: string, getItems: () => MenuItem[]) {
		const trigger = element(`${BASE}-dropdown-trigger${cls && ` ${cls}`}`);
		const content = element("", "span");
		const chevron = element(`${BASE}-chevron`, "span");
		setIcon(chevron, "chevron-down");
		trigger.append(content, chevron);
		activatable(trigger, label, () => {
			if (menu?.trigger === trigger) {
				menu.close(false);
				return;
			}
			menu?.close(false);
			const items = getItems();
			if (items.length > 0) {
				openMenu(trigger, label, items);
			}
		});
		trigger.setAttribute("aria-haspopup", "menu");
		trigger.setAttribute("aria-expanded", "false");
		return { content, trigger };
	}

	// Long-press reorder: one gesture at a time per surface; see reorder.ts.
	const itemEls = new Map<ToolbarActionId, HTMLElement>();
	let ghostEl: HTMLElement | null = null;
	let dragSourceEl: HTMLElement | null = null;
	function findDropTarget(x: number, y: number): ToolbarActionId | null {
		for (const [id, itemEl] of itemEls) {
			const r = itemEl.getBoundingClientRect();
			if (itemEl.isConnected && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
				return id;
			}
		}
		return null;
	}
	function clearDropHighlight(): void {
		for (const itemEl of itemEls.values()) {
			itemEl.classList.remove(`${BASE}-drop-target`);
		}
	}
	function onDragMove(event: MouseEvent): void {
		if (!ghostEl) {
			return;
		}
		ghostEl.style.left = `${event.clientX - ghostEl.offsetWidth / 2}px`;
		ghostEl.style.top = `${event.clientY - ghostEl.offsetHeight / 2}px`;
		const target = findDropTarget(event.clientX, event.clientY);
		clearDropHighlight();
		if (target) {
			itemEls.get(target)?.classList.add(`${BASE}-drop-target`);
		}
	}
	function onDragMouseUp(event: MouseEvent): void {
		reorder.drop(findDropTarget(event.clientX, event.clientY));
	}
	function onDragKey(event: KeyboardEvent): void {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			reorder.cancel();
		}
	}
	const reorder = new LongPressReorder<ToolbarActionId>(() => model?.items ?? [], {
		setTimeout: (fn, ms) => win.setTimeout(fn, ms),
		clearTimeout: (handle) => win.clearTimeout(handle),
		onDragStart: (itemId) => {
			const sourceEl = itemEls.get(itemId);
			if (!sourceEl) {
				return;
			}
			dragSourceEl = sourceEl;
			sourceEl.classList.add(`${BASE}-drag-source`);
			const rect = sourceEl.getBoundingClientRect();
			const ghost = element(`${BASE}-drag-ghost`);
			ghost.style.width = `${rect.width}px`;
			ghost.style.height = `${rect.height}px`;
			ghost.style.left = `${rect.left}px`;
			ghost.style.top = `${rect.top}px`;
			for (const child of Array.from(sourceEl.childNodes)) {
				ghost.appendChild(child.cloneNode(true));
			}
			doc.body.appendChild(ghost);
			ghostEl = ghost;
			doc.addEventListener("mousemove", onDragMove);
			doc.addEventListener("mouseup", onDragMouseUp, { once: true });
			// The editor keeps focus during a drag, so Escape never reaches the toolbar itself.
			doc.addEventListener("keydown", onDragKey, true);
		},
		onDragEnd: () => {
			doc.removeEventListener("mousemove", onDragMove);
			doc.removeEventListener("mouseup", onDragMouseUp);
			doc.removeEventListener("keydown", onDragKey, true);
			dragSourceEl?.classList.remove(`${BASE}-drag-source`);
			dragSourceEl = null;
			ghostEl?.remove();
			ghostEl = null;
			clearDropHighlight();
		},
		onReorder: (order) => {
			if (model) {
				host.reorder(model.mode, order);
			}
		},
	});
	function addItem(id: ToolbarActionId, itemEl: HTMLElement): void {
		itemEl.addEventListener("mousedown", (event) => {
			if (event.button === 0) {
				reorder.pressStart(id);
			}
		});
		itemEl.addEventListener("mouseup", () => reorder.cancelPending());
		itemEl.addEventListener("mouseleave", () => reorder.cancelPending());
		itemEls.set(id, itemEl);
	}

	function run(action: ToolbarAction): void {
		host.execute(action, host.capture());
	}
	/** Menu actions keep the target from when the menu opened. */
	function pinned(target: ToolbarTarget | null, action: ToolbarAction): () => void {
		return () => host.execute(action, target);
	}
	for (const { id, action, icon, title } of TOOLBAR_BUTTONS) {
		const button = element(`${BASE}-button`);
		setIcon(button, icon);
		activatable(button, title, () => run(action));
		addItem(id, button);
	}
	const heading = menuTrigger("", "Heading level", () => {
		if (model?.headingLevel === -1) {
			return [];
		}
		const target = host.capture();
		return HEADING_OPTIONS.map(({ full, level }) => ({
			label: full,
			checked: level === model?.headingLevel,
			onSelect: pinned(target, { kind: "heading", level }),
		}));
	});
	addItem("heading", heading.trigger);
	const callout = menuTrigger(`${BASE}-callout-trigger`, "Insert callout", () => {
		const target = host.capture();
		return [
			...(model?.callouts ?? []).map(({ id, label }) => ({
				label,
				onSelect: pinned(target, { kind: "callout", id }),
			})),
			{ label: "Manage callouts…", onSelect: host.openCalloutManager },
		];
	});
	setIcon(callout.content, "quote");
	addItem("callout", callout.trigger);

	const picker = menuTrigger(`${BASE}-mode-picker`, "Writing mode", () =>
		(model?.modes ?? []).map(({ mode, label }) => ({
			label,
			checked: mode === model?.mode,
			onSelect: () => host.selectMode(mode),
		})),
	);
	const pin = element(`${BASE}-pin-btn`);
	setIcon(pin, "pin");
	activatable(pin, docked ? "Turn off dock" : "Show or hide dock", () => host.togglePin());

	// Outside the reorderable actions, so the way out of full screen survives peek and Hemingway.
	const focusButton = element(`${BASE}-button ${BASE}-focus-btn`);
	activatable(focusButton, "Enter writing focus", () => host.toggleFocus());

	const actions = element(`${BASE}-actions`);
	if (docked) {
		mount.classList.add(`${DOCK_CLASS}-host`);
		root.append(picker.trigger, focusButton);
	}
	root.append(actions);
	mount.appendChild(root);

	function guidedButton(cls: string, step: () => GuidedStep | null | undefined): HTMLElement {
		const button = element(`${BASE}-button ${BASE}-${cls}`);
		activatable(button, "", (event) => {
			// The second click of a double click, or a held key, must not run the next step.
			const repeated = (event as MouseEvent).detail > 1 || (event as KeyboardEvent).repeat;
			const id = step()?.id;
			if (!(repeated || model?.locked) && id) {
				host.runGuided(id);
			}
		});
		return button;
	}
	let guided: ReturnType<typeof createGuided> | null = null;
	function createGuided() {
		const box = element(`${BASE}-guided`);
		const primary = guidedButton("guided-primary", () => model?.guided?.primary);
		const icon = element(`${BASE}-guided-icon`, "span");
		const text = element(`${BASE}-guided-text`, "span");
		primary.append(icon, text);
		const secondary = guidedButton("guided-secondary", () => model?.guided?.secondary);
		box.append(primary, secondary);
		return { box, icon, primary, secondary, text };
	}
	// Changes what differs only: replacing elements would drop focus, and tooltips flicker.
	function setStep(
		button: HTMLElement,
		icon: HTMLElement,
		step: GuidedStep,
		locked: boolean,
	): void {
		if (button.getAttribute("aria-label") !== step.label) {
			button.setAttribute("aria-label", step.label);
		}
		if (icon.getAttribute("data-step") !== step.icon) {
			icon.setAttribute("data-step", step.icon);
			setIcon(icon, step.icon);
		}
		button.setAttribute("aria-disabled", String(locked));
	}
	function applyGuided(view: GuidedView | null, locked: boolean): void {
		if (!view) {
			guided?.box.remove();
			guided = null;
			return;
		}
		if (!guided) {
			guided = createGuided();
			root.insertBefore(guided.box, actions);
		}
		const { primary, icon, text, secondary } = guided;
		setStep(primary, icon, view.primary, locked);
		if (text.textContent !== view.primary.text) {
			text.textContent = view.primary.text;
		}
		secondary.hidden = !view.secondary;
		if (view.secondary) {
			setStep(secondary, secondary, view.secondary, locked);
		}
	}

	function optionalItem(id: OptionalActionId, next: SurfaceModel): HTMLElement | null {
		const view = next.optional[id];
		if (!view) {
			return null;
		}
		let button = itemEls.get(id);
		if (!button) {
			button = element(`${BASE}-button`);
			setIcon(button, view.icon);
			activatable(button, view.label, () => host.runOptional(id));
			addItem(id, button);
		}
		return button;
	}
	let focused: boolean | null = null;
	function applyFocus(next: boolean): void {
		if (next === focused) {
			return;
		}
		focused = next;
		const label = next ? "Leave writing focus" : "Enter writing focus";
		focusButton.setAttribute("aria-label", label);
		focusButton.setAttribute("aria-pressed", String(next));
		setIcon(focusButton, next ? "minimize" : "maximize");
	}
	let layout = "";
	function applyItems(next: SurfaceModel): void {
		const signature = JSON.stringify([next.mode, next.items, Object.keys(next.optional)]);
		if (signature === layout) {
			return;
		}
		layout = signature;
		// A gesture or menu belongs to the list it started from.
		reorder.cancel();
		menu?.close(false);
		const visible = next.items.flatMap((id) => {
			const itemEl = isOptional(id) ? optionalItem(id, next) : itemEls.get(id);
			return itemEl ? [itemEl] : [];
		});
		actions.replaceChildren(...visible, element(`${BASE}-divider`), pin);
	}
	function isOptional(id: ToolbarActionId): id is OptionalActionId {
		return !(id === "heading" || id === "callout" || TOOLBAR_BUTTONS.some((b) => b.id === id));
	}

	return {
		dim() {
			if (!docked || dimmed || focusInside || menu) {
				return;
			}
			dimmed = true;
			pointerAt = null;
			root.classList.add(`${DOCK_CLASS}-dimmed`);
			mount.addEventListener("mousemove", onPaneMove);
		},
		destroy() {
			undim();
			reorder.cancel();
			menu?.close(false);
			if (docked) {
				mount.classList.remove(`${DOCK_CLASS}-host`);
			}
			root.remove();
		},
		rect: () => (root.hidden ? null : root.getBoundingClientRect()),
		update(next) {
			applyItems(next);
			model = next;
			pin.classList.toggle("is-pinned", next.docked);
			pin.setAttribute("aria-pressed", String(next.docked));
			const option = HEADING_OPTIONS.find(({ level }) => level === next.headingLevel);
			heading.content.textContent = option?.short ?? "–";
			heading.trigger.classList.toggle("is-disabled", !option);
			// Hemingway forbids edits, never the way out of the mode.
			for (const [id, itemEl] of itemEls) {
				const disabled = !isOptional(id) && (next.locked || (id === "heading" && !option));
				itemEl.setAttribute("aria-disabled", String(disabled));
			}
			if (docked) {
				const label = next.modes.find(({ mode }) => mode === next.mode)?.label ?? next.mode;
				if (!next.dimAllowed) {
					undim();
				}
				applyFocus(next.focused);
				applyGuided(next.guided, next.locked);
				picker.content.textContent = label;
				picker.trigger.setAttribute("aria-label", `Writing mode: ${label}`);
				root.classList.toggle(`${DOCK_CLASS}-unibody`, next.dockStyle === "unibody");
				root.classList.toggle(`${DOCK_CLASS}-peek`, !next.expanded);
				const statusBar = doc.querySelector(".status-bar")?.getBoundingClientRect() ?? null;
				const pane = mount.getBoundingClientRect();
				root.classList.toggle(`${DOCK_CLASS}-narrow`, pane.width < NARROW_PANE_PX);
				const overlap = statusBarOverlapPx(pane, statusBar);
				root.style.setProperty("--unisastra-dock-inset", `${overlap}px`);
				return;
			}
			root.hidden = !next.selection;
			if (!next.selection) {
				menu?.close(false);
				return;
			}
			const { left, top } = selectionPlacement(
				next.selection,
				{ width: root.offsetWidth, height: root.offsetHeight },
				{ width: win.innerWidth, height: win.innerHeight },
				next.dockRect,
			);
			root.style.left = `${left}px`;
			root.style.top = `${top}px`;
		},
	};
};
