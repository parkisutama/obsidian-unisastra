// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { type App, Modal } from "obsidian";
import type { JournalTime } from "@/cm6/journal-entry";
import { formatTime } from "./action";
import {
	createDurationForm,
	type DurationField,
	type DurationOutcome,
	type DurationRequest,
} from "./duration";

const QUICK_MINUTES = [15, 30, 45, 60];
const ID = "unisastra-duration";

/** DOM only; every decision is made by the duration form. Obsidian closes it on Escape. */
export function openDurationModal(
	app: App,
	{ start, initialEnd, now }: DurationRequest,
): Promise<JournalTime | null> {
	return new Promise((resolve) => {
		const modal = new Modal(app);
		const state = createDurationForm(start, initialEnd, now);
		let chosen: JournalTime | null = null;
		modal.onClose = () => resolve(chosen);
		modal.setTitle("Set entry duration");

		const doc = modal.contentEl.ownerDocument;
		const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") => {
			const el = doc.createElement(tag);
			el.textContent = text;
			el.className = cls;
			return el;
		};
		const button = (text: string, type: "button" | "submit" = "button") => {
			const el = element("button", text);
			el.type = type;
			return el;
		};
		const field = (name: DurationField, text: string) => {
			const label = element("label", text);
			label.setAttribute("for", `${ID}-${name}`);
			label.setAttribute("id", `${ID}-${name}-label`);
			const input = element("input");
			input.type = "text";
			input.setAttribute("id", `${ID}-${name}`);
			input.setAttribute("inputmode", "numeric");
			input.setAttribute("autocomplete", "off");
			const control = element("div", "", `${ID}-control`);
			control.append(input);
			return { label, input, control };
		};

		const form = element("form", "", `${ID}-form`);
		const end = field("end", "End");
		// eslint-disable-next-line obsidianmd/ui/sentence-case -- a 24-hour format code, not prose
		end.input.setAttribute("placeholder", "HH:mm");
		const nextDay = element("span", "next day", `${ID}-note`);
		nextDay.setAttribute("id", `${ID}-next-day`);
		end.control.append(nextDay);
		const duration = field("duration", "Duration");
		const unit = element("span", "min", `${ID}-note`);
		unit.setAttribute("id", `${ID}-unit`);
		duration.input.setAttribute("aria-labelledby", `${ID}-duration-label ${ID}-unit`);
		duration.control.append(unit);
		const fields = element("div", "", `${ID}-fields`);
		fields.append(
			element("span", "Start"),
			element("span", formatTime(start)),
			end.label,
			end.control,
			duration.label,
			duration.control,
		);

		const quick = element("div", "", `${ID}-quick`);
		const message = element("p", "", `${ID}-message`);
		message.setAttribute("id", `${ID}-message`);
		message.setAttribute("role", "alert");
		const buttons = element("div", "", "modal-button-container");
		const cancel = button("Cancel");
		const save = button("Save", "submit");
		save.className = "mod-cta";
		buttons.append(cancel, save);
		form.append(fields, quick, message, buttons);
		// The form reports its own errors, inline.
		form.noValidate = true;

		let invalid: DurationField | null = null;
		/** The field being typed in keeps its text; the others follow the form. */
		const render = (typing?: HTMLInputElement) => {
			for (const [input, text] of [
				[end.input, state.value],
				[duration.input, state.duration],
			] as const) {
				if (input !== typing) {
					input.value = text;
				}
			}
			nextDay.hidden = !state.nextDay;
			for (const [name, { input }] of [
				["end", end],
				["duration", duration],
			] as const) {
				const describedBy = [
					name === "end" && state.nextDay ? `${ID}-next-day` : "",
					name === invalid ? `${ID}-message` : "",
				]
					.filter(Boolean)
					.join(" ");
				if (describedBy) {
					input.setAttribute("aria-describedby", describedBy);
				} else {
					input.removeAttribute("aria-describedby");
				}
				if (name === invalid) {
					input.setAttribute("aria-invalid", "true");
				} else {
					input.removeAttribute("aria-invalid");
				}
			}
		};
		const show = (outcome: Exclude<DurationOutcome, { kind: "save" | "ignore" }> | null) => {
			invalid = outcome?.kind === "error" ? outcome.field : null;
			message.textContent = outcome?.message ?? "";
			save.textContent = outcome?.kind === "confirm" ? "Save as next day" : "Save";
		};
		const submit = () => {
			const outcome = state.submit();
			if (outcome.kind === "save") {
				chosen = outcome.end;
				modal.close();
			} else if (outcome.kind !== "ignore") {
				show(outcome);
				render();
			}
		};

		for (const [name, input, set] of [
			["end", end.input, state.setValue],
			["duration", duration.input, state.setDuration],
		] as const) {
			input.addEventListener("input", () => {
				set(input.value);
				show(null);
				render(input);
			});
			input.addEventListener("blur", () => {
				const error = state.blur(name);
				// A valid field leaves the message alone, so a pending confirmation stays.
				if (error) {
					show(error);
				}
				render();
			});
			input.addEventListener("keydown", (event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					if (!event.repeat) {
						submit();
					}
				}
			});
		}

		const choice = (text: string, choose: () => ReturnType<typeof state.chooseNow>) => {
			const el = button(text);
			el.addEventListener("click", () => {
				show(choose());
				render();
			});
			quick.append(el);
		};
		for (const length of QUICK_MINUTES) {
			choice(`${length} min`, () => state.choose(length));
		}
		choice("Now", state.chooseNow);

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

		modal.contentEl.append(form);
		render();
		modal.open();
		end.input.focus();
		end.input.select();
	});
}
