// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { type App, Modal } from "obsidian";
import type { JournalTime } from "@/cm6/journal-entry";
import { formatTime } from "./action";
import { parseTime } from "./duration";

/** Resolves to the chosen start, or null when the writer cancels */
export type StartPrompt = (app: App, request: { now: JournalTime }) => Promise<JournalTime | null>;

const ID = "unisastra-start-time";

/** DOM only, styled like the duration popup. Obsidian closes it on Escape. */
export const openStartTimeModal: StartPrompt = (app, { now }) =>
	new Promise((resolve) => {
		const modal = new Modal(app);
		let chosen: JournalTime | null = null;
		modal.onClose = () => resolve(chosen);
		modal.setTitle("Set start time");

		const doc = modal.contentEl.ownerDocument;
		const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") => {
			const el = doc.createElement(tag);
			el.textContent = text;
			el.className = cls;
			return el;
		};

		const form = element("form", "", "unisastra-duration-form");
		const label = element("label", "Start");
		label.setAttribute("for", ID);
		const input = element("input");
		input.type = "text";
		input.setAttribute("id", ID);
		input.setAttribute("inputmode", "numeric");
		input.setAttribute("autocomplete", "off");
		// eslint-disable-next-line obsidianmd/ui/sentence-case -- a 24-hour format code, not prose
		input.setAttribute("placeholder", "HH:mm");
		const control = element("div", "", "unisastra-duration-control");
		control.append(input);
		const fields = element("div", "", "unisastra-duration-fields");
		fields.append(label, control);
		const message = element("p", "", "unisastra-duration-message");
		message.setAttribute("id", `${ID}-message`);
		message.setAttribute("role", "alert");
		const buttons = element("div", "", "modal-button-container");
		const cancel = element("button", "Cancel");
		cancel.type = "button";
		const save = element("button", "Save", "mod-cta");
		save.type = "submit";
		buttons.append(cancel, save);
		form.append(fields, message, buttons);
		// The form reports its own errors, inline.
		form.noValidate = true;

		const show = (error: string) => {
			message.textContent = error;
			if (error) {
				input.setAttribute("aria-invalid", "true");
				input.setAttribute("aria-describedby", `${ID}-message`);
			} else {
				input.removeAttribute("aria-invalid");
				input.removeAttribute("aria-describedby");
			}
		};
		const submit = () => {
			if (chosen) {
				return;
			}
			const start = parseTime(input.value);
			if (!start) {
				show("Enter a 24-hour time, like 09:35.");
			} else if (start.hour * 60 + start.minute >= now.hour * 60 + now.minute) {
				show(`Enter a time before ${formatTime(now)}.`);
			} else {
				chosen = start;
				modal.close();
			}
		};

		input.addEventListener("input", () => show(""));
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				if (!event.repeat) {
					submit();
				}
			}
		});
		// The Enter that ran the command, still held, must not press a button either.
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

		modal.contentEl.append(form);
		modal.open();
		input.focus();
	});
