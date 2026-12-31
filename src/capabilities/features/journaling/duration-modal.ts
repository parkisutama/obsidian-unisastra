// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { type App, Modal } from "obsidian";
import type { JournalTime } from "@/cm6/journal-entry";
import { formatTime } from "./action";
import { createDurationForm, type DurationRequest } from "./duration";

/** DOM only; every decision is made by the duration form. Obsidian closes it on Escape. */
export function openDurationModal(
	app: App,
	{ start, initialEnd }: DurationRequest,
): Promise<JournalTime | null> {
	return new Promise((resolve) => {
		const modal = new Modal(app);
		const state = createDurationForm(start, initialEnd);
		let chosen: JournalTime | null = null;
		modal.onClose = () => resolve(chosen);
		modal.setTitle("Set entry duration");

		const doc = modal.contentEl.ownerDocument;
		const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") => {
			const el = doc.createElement(tag);
			el.textContent = text;
			return el;
		};
		const form = element("form");
		const label = element("label", "End time");
		const input = element("input");
		input.type = "time";
		input.required = true;
		input.value = state.value;
		label.append(input);
		const message = element("p");
		message.setAttribute("role", "alert");
		const buttons = element("div");
		buttons.className = "modal-button-container";
		const save = element("button", "Save");
		save.type = "submit";
		save.className = "mod-cta";
		const cancel = element("button", "Cancel");
		cancel.type = "button";
		buttons.append(save, cancel);
		form.append(label, message, buttons);
		// The form reports its own errors, inline.
		form.noValidate = true;

		const submit = () => {
			const outcome = state.submit();
			if (outcome.kind === "save") {
				chosen = outcome.end;
				modal.close();
			} else if (outcome.kind !== "ignore") {
				message.textContent = outcome.message;
				save.textContent = outcome.kind === "confirm" ? "Save as next day" : "Save";
			}
		};
		input.addEventListener("input", () => {
			state.setValue(input.value);
			message.textContent = "";
			save.textContent = "Save";
		});
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				if (!event.repeat) {
					submit();
				}
			}
		});
		// A held key must not confirm the next day by itself, on the buttons either.
		form.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && event.repeat) {
				event.preventDefault();
			}
		});
		form.addEventListener("submit", (event) => {
			event.preventDefault();
			submit();
		});
		cancel.addEventListener("click", () => modal.close());

		modal.contentEl.append(element("p", `Starts at ${formatTime(start)}.`), form);
		modal.open();
		input.focus();
	});
}
