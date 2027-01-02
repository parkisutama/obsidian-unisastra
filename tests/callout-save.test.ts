// @vitest-environment happy-dom
// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { Component } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import type { CalloutEntrySettings } from "@/capabilities/features/callouts/settings";
import { saveAndRerender } from "@/components/callout-manager";
import { renderCalloutStyleEditor } from "@/components/callout-style-editor";
import type UnisastraCore from "@/lib";
import "./fixtures/obsidian-dom";

const notices = vi.hoisted(() => [] as string[]);
vi.mock("obsidian", () => {
	class Control {
		inputEl = document.createElement("input");
		selectEl = document.createElement("select");
		addOption(value: string) {
			this.selectEl.append(Object.assign(document.createElement("option"), { value }));
			return this;
		}
		setPlaceholder() {
			return this;
		}
		setIcon() {
			return this;
		}
		setTooltip() {
			return this;
		}
		onClick() {
			return this;
		}
		setValue(value: string) {
			this.inputEl.value = value;
			this.selectEl.value = value;
			return this;
		}
		onChange(changed: (value: string) => void) {
			this.inputEl.addEventListener("input", () => changed(this.inputEl.value));
			return this;
		}
	}
	type Build = (control: Control) => unknown;
	class Setting {
		constructor(private readonly container: HTMLElement) {}
		setName() {
			return this;
		}
		setDesc() {
			return this;
		}
		private add(build: Build) {
			const control = new Control();
			build(control);
			this.container.append(control.inputEl);
			return this;
		}
		addDropdown = this.add;
		addText = this.add;
		addColorPicker = this.add;
		addExtraButton = this.add;
	}
	class Base {}
	return {
		Component: Base,
		FuzzySuggestModal: Base,
		getIcon: () => null,
		MarkdownRenderer: { render: () => Promise.resolve() },
		Modal: Base,
		Notice: class {
			constructor(message: string) {
				notices.push(message);
			}
		},
		Setting,
		SettingGroup: Base,
		setIcon: () => undefined,
	};
});

beforeEach(() => {
	notices.length = 0;
	vi.spyOn(console, "error").mockImplementation(() => undefined);
});

it("keeps the draft after a failed style save and saves it on retry", async () => {
	const entry = {
		id: "note",
		label: "Note",
		enabled: true,
		order: 0,
		source: "builtin",
		styling: { mode: "inherit" },
	} as CalloutEntrySettings;
	const saved: unknown[] = [];
	const saveSettings = vi
		.fn(() => {
			saved.push(structuredClone(entry.styling));
			return Promise.resolve();
		})
		.mockRejectedValueOnce(new Error("disk full"));
	const component = {
		addChild: <T>(child: T) => child,
		register: () => undefined,
		removeChild: () => undefined,
	} as unknown as Component;
	const container = document.body.appendChild(document.createElement("div"));
	const editor = renderCalloutStyleEditor(
		container,
		entry,
		{ plugin: { app: {} }, saveSettings } as unknown as UnisastraCore,
		component,
		document.createElement("div"),
	);
	const status = container.querySelector(".unisastra-callout-style-status");
	const color = container.querySelector<HTMLInputElement>('[aria-label="Color for Note"]');
	if (!(status && color)) throw new Error("style editor did not render");
	color.value = "#123456";
	color.dispatchEvent(new Event("input"));

	expect(await editor.save()).toBe(false);
	expect(entry.styling).toEqual({ mode: "inherit" });
	expect(color.value).toBe("#123456");
	expect(status.textContent).toBe("Unable to save style. Try again.");

	expect(await editor.save()).toBe(true);
	expect(saved).toEqual([{ mode: "override", color: "#123456", icon: null }]);
	expect(status.textContent).toBe("Style saved.");
});

it("says so when a callout change could not be saved", async () => {
	const rerender = vi.fn();
	const saveSettings = vi.fn(() => Promise.reject(new Error("disk full")));
	saveAndRerender({ saveSettings } as unknown as UnisastraCore, rerender);
	await vi.waitFor(() => expect(rerender).toHaveBeenCalledOnce());
	expect(notices).toEqual(["Could not save callout settings. Try again."]);
});
