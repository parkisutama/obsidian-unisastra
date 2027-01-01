// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { EditorState } from "@codemirror/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { journalDockActions } from "@/capabilities/features/journaling/dock-actions";
import { journalGuidedControl } from "@/capabilities/features/journaling/guided";
import { readJournalDay } from "@/cm6/journal-day";
import { createFloatyToolbarSurface } from "@/components/floaty-toolbar/toolbar";
import { addableActions } from "@/components/toolbar-button-order";
import { journalWorkspace, type Pane } from "./fixtures/journal-workspace";
import { FakeDocument, type FakeElement } from "./fixtures/toolbar-dom";

const notices = vi.hoisted(() => [] as string[]);
const modals = vi.hoisted(() => [] as { close: () => void }[]);
const host = vi.hoisted(() => ({ contentEl: null as unknown }));
vi.mock("obsidian", () => ({
	editorInfoField: {},
	ItemView: class {},
	MarkdownView: class {},
	Modal: class {
		contentEl = host.contentEl;
		onClose = () => {};
		constructor() {
			modals.push(this);
		}
		setTitle() {}
		open() {}
		close() {
			this.onClose();
		}
	},
	Notice: class {
		constructor(text: string) {
			notices.push(text);
		}
	},
	Platform: { isMobile: false, isDesktop: true },
	TFile: class {
		constructor(readonly path: string) {}
	},
	TFolder: class {
		constructor(readonly path: string) {}
	},
	setIcon: (el: { setAttribute: (key: string, value: string) => void }, icon: string) =>
		el.setAttribute("data-icon", icon),
}));
vi.mock("@/cm6/journal-day", async (original) => {
	const actual = await original<typeof import("@/cm6/journal-day")>();
	return { ...actual, readJournalDay: vi.fn(actual.readJournalDay) };
});

const PATH = "Daily/2027-01-01.md";
const ROOT = "unisastra-floaty-toolbar";
const DOCK = `${ROOT}-dock`;
const RUNNING = "- [ ] 08:00 Reading";

const clock = (hour: number, minute = 0, second = 0, day = 1) =>
	vi.setSystemTime(new Date(2027, 0, day, hour, minute, second));
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	clock(8, 32);
	const doc = new FakeDocument();
	host.contentEl = doc.createElement();
	vi.stubGlobal("activeDocument", doc);
});
afterEach(() => {
	notices.length = 0;
	modals.length = 0;
	vi.mocked(readJournalDay).mockClear();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

function setup({ today = "" as string | null, docs = [new FakeDocument()] } = {}) {
	const w = journalWorkspace(docs);
	w.controller.load();
	w.controller.setSurfaceFactory(createFloatyToolbarSurface);
	w.controller.setOptionalActions(journalDockActions(w.tm));
	w.controller.setGuidedControl(journalGuidedControl(w.tm));
	w.note("Other.md", "other");
	if (today !== null) w.note(PATH, today);
	return { ...w, doc: docs[0] as FakeDocument };
}
type Setup = ReturnType<typeof setup>;

const part = (pane: Pane, name: string) => pane.dock()?.find(`${ROOT}-${name}`)[0];
const primary = (pane: Pane) => part(pane, "guided-primary") as FakeElement;
const secondary = (pane: Pane) => part(pane, "guided-secondary") as FakeElement;
const label = (pane: Pane) => primary(pane).attributes.get("aria-label");
const visibleText = (el: FakeElement) => [el, ...el.all()].map((node) => node.textContent).join("");
const ACTIVE = `${ROOT}-guided-active`;
const timers = (doc: FakeDocument) => [...doc.delays.values()];

/** A timer firing: the clock has moved, the callback runs, then the frame it asked for */
function tick(w: Setup, doc = w.doc) {
	doc.run("timers");
	w.flush();
}

describe("JF-01 the guided control", () => {
	it("sits after the mode picker and focus button, offering Start and Just finished", () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		const order = pane.dock()?.children.map((child) => child.classes().at(-1));
		expect(order).toEqual([
			`${ROOT}-mode-picker`,
			`${ROOT}-focus-btn`,
			`${ROOT}-guided`,
			`${ROOT}-actions`,
		]);
		expect(label(pane)).toBe("Start");
		expect(visibleText(primary(pane))).toBe("");
		expect(part(pane, "guided-text")).toBeUndefined();
		for (const button of [primary(pane), secondary(pane)]) {
			expect(button.attributes.get("role")).toBe("button");
			expect(button.tabIndex).toBe(0);
			expect(button.title).toBe("");
			expect(button.attributes.has("title")).toBe(false);
		}
		expect(secondary(pane).attributes.get("aria-label")).toBe("Just finished");
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("play");
		expect(secondary(pane).attributes.get("data-icon")).toBe("history");
		expect(primary(pane).classes()).not.toContain(ACTIVE);
		expect(secondary(pane).hidden).toBe(false);
	});

	it("shows no visible text in either state, only an icon and its label", () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		expect(visibleText(primary(pane))).toBe("");
		expect(label(pane)).toBe("Start");
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("play");

		pane.type(RUNNING);
		w.flush();
		expect(visibleText(primary(pane))).toBe("");
		expect(label(pane)).toBe("Finish · 32 min");
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("square");
	});

	it("uses the running class so the accent can mark an activity without colour alone", () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		expect(primary(pane).classes()).not.toContain(ACTIVE);
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("play");

		pane.type(RUNNING);
		w.flush();
		expect(primary(pane).classes()).toContain(ACTIVE);
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("square");

		pane.type("- [x] 08:00–08:30 Reading");
		w.flush();
		expect(primary(pane).classes()).not.toContain(ACTIVE);
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("play");
	});

	it("never sets title, in either state", () => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		for (const state of [RUNNING, "- [x] 08:00–08:30 Reading"]) {
			pane.type(state);
			w.flush();
			expect(
				pane
					.dock()
					?.all()
					.some((el) => el.attributes.has("title")),
			).toBe(false);
			expect(
				pane
					.dock()
					?.all()
					.some((el) => el.title !== ""),
			).toBe(false);
		}
	});

	it("exists only in Journaling mode, per pane, and never in the selection toolbar", () => {
		const w = setup();
		w.settings.toolbar.selectionEnabled = true;
		const journaling = w.open(PATH);
		const writing = w.open("Other.md", { mode: "writing" });
		writing.cm.state = EditorState.create({ doc: "other", selection: { anchor: 0, head: 5 } });
		writing.activate();
		w.flush();
		expect(part(journaling, "guided")).toBeDefined();
		expect(part(writing, "guided")).toBeUndefined();
		w.modes.set(writing.view, "journaling");
		w.controller.refresh();
		w.flush();
		expect(part(writing, "guided")).toBeDefined();
		const bar = w.doc.body.children.find(
			(el) => el.classes().includes(ROOT) && !el.classes().includes(DOCK),
		) as FakeElement;
		expect(bar.hidden).toBe(false);
		expect(bar.find(`${ROOT}-guided`)).toHaveLength(0);
		w.modes.set(journaling.view, "writing");
		w.controller.refresh();
		w.flush();
		expect(part(journaling, "guided")).toBeUndefined();
		expect(part(journaling, "guided-primary")).toBeUndefined();
	});

	it("is not one of the writer's actions", () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		const actions = part(pane, "actions") as FakeElement;
		expect(actions.find(`${ROOT}-guided-primary`)).toHaveLength(0);
		expect(w.settings.toolbar.actionsByMode.journaling.join()).not.toMatch(/start|finish/);
		expect(addableActions([], journalDockActions(w.tm)).join()).not.toMatch(/start|finish/);
	});

	it.each([
		["08:00:00", 8, 0, "Finish · 0 min"],
		["08:32", 8, 32, "Finish · 32 min"],
		["08:59", 8, 59, "Finish · 59 min"],
		["09:00", 9, 0, "Finish · 1 h 00 min"],
		["09:05", 9, 5, "Finish · 1 h 05 min"],
		["18:45", 18, 45, "Finish · 10 h 45 min"],
	])("shows the running label at %s and hides Just finished", (_at, hour, minute, text) => {
		clock(hour, minute);
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		expect(label(pane)).toBe(text);
		expect(visibleText(primary(pane))).toBe("");
		expect(primary(pane).classes()).toContain(ACTIVE);
		expect(part(pane, "guided-icon")?.attributes.get("data-icon")).toBe("square");
		expect(secondary(pane).hidden).toBe(true);
	});

	it("follows the text, not a stored state", () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		pane.type(RUNNING);
		w.flush();
		expect(label(pane)).toBe("Finish · 32 min");
		expect(primary(pane).classes()).toContain(ACTIVE);
		pane.type("- [x] 08:00–08:30 Reading");
		w.flush();
		expect(label(pane)).toBe("Start");
		expect(primary(pane).classes()).not.toContain(ACTIVE);
		expect(secondary(pane).hidden).toBe(false);
	});
});

describe("docks on other notes", () => {
	it("follow an editor that shows today's note", () => {
		const w = setup();
		const other = w.open("Other.md");
		const today = w.open(PATH);
		w.flush();
		expect(label(other)).toBe("Start");
		today.type(RUNNING);
		w.flush();
		expect(label(other)).toBe("Finish · 32 min");
		today.ready = false;
		w.controller.detach(today.view);
		w.flush();
		expect(label(other)).toBe("Start");
	});

	it("say Start when today's note is not open", () => {
		const w = setup({ today: RUNNING });
		const other = w.open("Other.md");
		w.flush();
		expect(label(other)).toBe("Start");
		expect(timers(w.doc)).toEqual([]);
	});

	it.each<[string, (w: Setup) => void]>([
		["the day is rejected", (w) => w.note(PATH, `${RUNNING}\n\`\`\``)],
		[
			"sources disagree",
			(w) => {
				w.note(PATH, RUNNING);
				w.settings.journaling.source = "auto";
				for (const id of ["core", "navigator"] as const) {
					w.core.dailySources[id] = {
						id,
						unavailable: () => null,
						match: () => null,
						pathFor: () => `${id}.md`,
					};
				}
			},
		],
	])("say Start when %s, and the click explains", async (_name, arrange) => {
		const w = setup();
		arrange(w);
		const pane = w.open(PATH);
		w.flush();
		expect(label(pane)).toBe("Start");
		primary(pane).click();
		await settle();
		expect(notices).toHaveLength(1);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
	});
});

describe("the total of a task", () => {
	it("joins the tooltip once the task has an ended session", () => {
		const w = setup({ today: "- [ ] Task\n  - [x] 07:00–07:42 a\n  - [ ] 08:20 b" });
		const pane = w.open(PATH);
		w.flush();
		expect(label(pane)).toBe("Finish · 12 min (54 min total)");
		pane.type("- [ ] Task\n  - [ ] 08:20 b");
		w.flush();
		expect(label(pane)).toBe("Finish · 12 min");
	});
});

describe("clicking", () => {
	it("starts, finishes and logs, leaving the editor focused", async () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		primary(pane).click();
		await settle();
		w.flush();
		expect(pane.text()).toBe("- [ ] 08:32 ");
		expect(pane.cm.focus).toHaveBeenCalled();
		expect(label(pane)).toBe("Finish · 0 min");
		clock(9, 0);
		primary(pane).click();
		await settle();
		w.flush();
		expect(pane.text()).toBe("- [x] 08:32–09:00 ");
		clock(9, 30);
		secondary(pane).click();
		await settle();
		expect(pane.text()).toBe("- [x] 08:32–09:00 \n- [x] 09:00–09:30 ");
		expect(notices).toEqual([]);
	});

	it.each(["Enter", " "])("activates with the %j key, once while held", async (key) => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		primary(pane).fire("keydown", { key, repeat: true });
		await settle();
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		primary(pane).fire("keydown", { key, repeat: false });
		await settle();
		expect(pane.text()).toBe("- [ ] 08:32 ");
	});

	it("ignores the second click of a double click, even after the label changed", async () => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		primary(pane).fire("click", { detail: 1 });
		await settle();
		w.flush();
		primary(pane).fire("click", { detail: 2 });
		await settle();
		expect(pane.text()).toBe("- [x] 08:00–08:32 Reading");
		expect(notices).toEqual([]);
	});

	it("activates an inactive pane first", async () => {
		const w = setup();
		const first = w.open("Other.md");
		const today = w.open(PATH);
		first.activate();
		w.flush();
		primary(today).click();
		await settle();
		expect(w.activePane()).toBe(today);
		expect(today.text()).toBe("- [ ] 08:32 ");
		expect(today.cm.focus).toHaveBeenCalled();
	});

	it("opens today's note from another note and writes there", async () => {
		const w = setup();
		const pane = w.open("Other.md");
		w.flush();
		primary(pane).click();
		await settle();
		w.flush();
		expect(pane.file).toBe(PATH);
		expect(pane.text()).toBe("- [ ] 08:32 ");
		expect(label(pane)).toBe("Finish · 0 min");
		expect(notices).toEqual([]);
	});

	it("says once why today's note cannot be used", async () => {
		const w = setup({ today: null });
		w.settings.journaling.folder = "Nowhere";
		const pane = w.open("Other.md");
		w.flush();
		primary(pane).click();
		await settle();
		expect(notices).toEqual([expect.stringMatching(/does not exist/)]);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
	});

	it("writes nothing when the plugin unloads while the note is opening", async () => {
		const w = setup();
		const pane = w.open("Other.md");
		w.flush();
		let release!: () => void;
		pane.leaf.openFile.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					release = () => {
						pane.file = PATH;
						pane.load();
						resolve();
					};
				}),
		);
		primary(pane).click();
		await settle();
		w.unload();
		release();
		await settle();
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	it("is visibly disabled and inert in Hemingway mode, still showing the time", async () => {
		const w = setup({ today: RUNNING });
		w.settings.hemingwayMode.isHemingwayModeEnabled = true;
		const pane = w.open("Other.md");
		w.open(PATH);
		w.flush();
		expect(label(pane)).toBe("Finish · 32 min");
		expect(primary(pane).attributes.get("aria-disabled")).toBe("true");
		primary(pane).click();
		await settle();
		expect(pane.leaf.openFile).not.toHaveBeenCalled();
		w.settings.hemingwayMode.isHemingwayModeEnabled = false;
		w.controller.refresh();
		w.flush();
		expect(primary(pane).attributes.get("aria-disabled")).toBe("false");
	});

	it("disables both idle buttons in Hemingway mode", async () => {
		const w = setup();
		w.settings.hemingwayMode.isHemingwayModeEnabled = true;
		const pane = w.open(PATH);
		w.flush();
		for (const button of [primary(pane), secondary(pane)]) {
			expect(button.attributes.get("aria-disabled")).toBe("true");
			button.click();
		}
		await settle();
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(modals).toHaveLength(0);
		expect(notices).toEqual([]);
	});

	it("stops answering once the dock is gone", async () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		const button = primary(pane);
		w.controller.destroy();
		button.click();
		await settle();
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
	});
});

describe("dock appearance", () => {
	it("stays outside the actions that peek hides", () => {
		const w = setup();
		w.settings.toolbar.dockAlwaysVisible = false;
		const pane = w.open(PATH);
		w.flush();
		w.doc.run("timers");
		part(pane, "mode-picker")?.fire("focusin");
		part(pane, "mode-picker")?.fire("focusout", { relatedTarget: null });
		w.flush();
		expect(pane.dock()?.classes()).toContain(`${DOCK}-peek`);
		expect(part(pane, "guided")?.parent).toBe(pane.dock());
	});

	it("keeps the same icon-only button in a narrow pane", () => {
		const w = setup();
		const pane = w.open(PATH);
		pane.container.box = { ...pane.container.box, width: 320 };
		w.flush();
		expect(pane.dock()?.classes()).not.toContain(`${DOCK}-narrow`);
		expect(part(pane, "guided-text")).toBeUndefined();
		expect(visibleText(primary(pane))).toBe("");
		pane.container.box = { ...pane.container.box, width: 700 };
		w.controller.refresh();
		w.flush();
		expect(label(pane)).toBe("Start");
	});

	it("redraws in place: same elements, same focus, open menu, no live region", () => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		const button = primary(pane);
		part(pane, "mode-picker")?.click();
		const menu = w.doc.body.find(`${ROOT}-dropdown-item`);
		const focused = w.doc.activeElement;
		clock(8, 33);
		tick(w);
		expect(label(pane)).toBe("Finish · 33 min");
		expect(primary(pane)).toBe(button);
		expect(menu.length).toBeGreaterThan(0);
		expect(menu[0]?.isConnected).toBe(true);
		expect(w.doc.activeElement).toBe(focused);
		expect(w.doc.body.all().some((el) => el.attributes.has("aria-live"))).toBe(false);
		expect(pane.cm.focus).not.toHaveBeenCalled();
	});

	it("keeps the same primary button and focus across a minute tick", () => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		const button = primary(pane);
		const icon = part(pane, "guided-icon");
		button.focus();
		expect(w.doc.activeElement).toBe(button);
		clock(8, 33);
		tick(w);
		expect(label(pane)).toBe("Finish · 33 min");
		expect(primary(pane)).toBe(button);
		expect(part(pane, "guided-icon")).toBe(icon);
		expect(w.doc.activeElement).toBe(button);
		expect(visibleText(primary(pane))).toBe("");
	});
});

describe("reading the day", () => {
	it("rescans only for a new document, minute or tab size", () => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		const scans = () => vi.mocked(readJournalDay).mock.calls.length;
		expect(scans()).toBe(1);
		const redraw = () => {
			w.controller.changed(pane.view);
			w.flush();
		};
		pane.cm.state = pane.cm.state.update({ selection: { anchor: 0 } }).state;
		redraw();
		redraw();
		expect(scans()).toBe(1);
		clock(8, 32, 59);
		redraw();
		expect(scans()).toBe(1);
		clock(8, 33);
		redraw();
		expect(scans()).toBe(2);
		pane.type(`${RUNNING}!`);
		w.flush();
		expect(scans()).toBe(3);
		pane.cm.state = EditorState.create({
			doc: pane.cm.state.doc,
			extensions: [EditorState.tabSize.of(2)],
		});
		redraw();
		expect(scans()).toBe(4);
	});

	it("reads nothing for docks in other modes", () => {
		const w = setup({ today: RUNNING });
		w.open(PATH, { mode: "writing" });
		w.flush();
		expect(readJournalDay).not.toHaveBeenCalled();
	});
});

describe("JF-07 the minute timer", () => {
	it("waits until the next minute, redraws, and arms again without editing", () => {
		clock(8, 32, 20);
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.open(PATH);
		w.flush();
		expect(timers(w.doc)).toEqual([40_000]);
		w.controller.changed(pane.view);
		w.flush();
		expect(timers(w.doc)).toEqual([40_000]);
		clock(8, 33);
		tick(w);
		expect(label(pane)).toBe("Finish · 33 min");
		expect(timers(w.doc)).toEqual([60_000]);
		expect(pane.cm.dispatch).not.toHaveBeenCalled();
		expect(w.doc.intervals.size).toBe(0);
	});

	it("catches up from the clock after sleep, on the next tick or focus", () => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		clock(11, 2);
		tick(w);
		expect(label(pane)).toBe("Finish · 3 h 02 min");
		clock(12, 0);
		pane.activate();
		w.flush();
		expect(label(pane)).toBe("Finish · 4 h 00 min");
	});

	it("does not run without a running activity, and stops when it ends", () => {
		const w = setup();
		const pane = w.open(PATH);
		w.flush();
		expect(timers(w.doc)).toEqual([]);
		pane.type(RUNNING);
		w.flush();
		expect(timers(w.doc)).toHaveLength(1);
		pane.type("- [x] 08:00–08:30");
		w.flush();
		expect(timers(w.doc)).toEqual([]);
	});

	it("turns over at midnight: yesterday's activity is no longer today's", () => {
		clock(23, 59, 30);
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		expect(timers(w.doc)).toEqual([30_000]);
		clock(0, 0, 0, 2);
		tick(w);
		expect(label(pane)).toBe("Start");
		expect(timers(w.doc)).toEqual([]);
	});

	it.each<[string, (w: Setup, pane: Pane) => void]>([
		["the mode changes", (w, pane) => w.modes.set(pane.view, "writing")],
		["the dock is turned off", (w) => (w.settings.toolbar.dockEnabled = false)],
		[
			"every surface is turned off",
			(w) => {
				w.settings.toolbar.dockEnabled = false;
				w.settings.toolbar.selectionEnabled = false;
			},
		],
		["the plugin is deactivated", (w) => (w.settings.general.isPluginActivated = false)],
		["the pane shows reading view", (_w, pane) => (pane.preview = true)],
		["the editor is closed", (w, pane) => w.controller.detach(pane.view)],
		["the plugin unloads", (w) => w.controller.destroy()],
		[
			"the control is removed",
			(w) => w.controller.setGuidedControl({ view: () => null, run: () => {} }),
		],
	])("is cleared when %s", (_name, change) => {
		const w = setup({ today: RUNNING });
		const pane = w.open(PATH);
		w.flush();
		expect(timers(w.doc)).toHaveLength(1);
		change(w, pane);
		w.controller.refresh();
		w.flush();
		expect(timers(w.doc)).toEqual([]);
		expect(w.doc.timers.size).toBe(0);
	});

	it("runs one per window, on that window, and ends with it", () => {
		const docs = [new FakeDocument(), new FakeDocument()];
		const [main, popout] = docs as [FakeDocument, FakeDocument];
		const w = setup({ today: RUNNING, docs });
		const first = w.open(PATH);
		const second = w.open(PATH, { doc: popout });
		w.flush();
		expect(main.timers.size).toBe(1);
		expect(popout.timers.size).toBe(1);
		w.events.get("window-close")?.(null as never, { document: popout } as never);
		second.ready = false;
		expect(popout.timers.size).toBe(0);
		expect(main.timers.size).toBe(1);
		clock(8, 40);
		tick(w);
		expect(label(first)).toBe("Finish · 40 min");
		expect(popout.timers.size).toBe(0);
	});

	it("does not run in a window without a Journaling dock", () => {
		const docs = [new FakeDocument(), new FakeDocument()];
		const [main, popout] = docs as [FakeDocument, FakeDocument];
		const w = setup({ today: RUNNING, docs });
		w.open(PATH);
		w.open("Other.md", { doc: popout, mode: "writing" });
		w.flush();
		expect(main.timers.size).toBe(1);
		expect(popout.timers.size).toBe(0);
	});
});
