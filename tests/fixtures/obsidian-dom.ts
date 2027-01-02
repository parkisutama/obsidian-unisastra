// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

// The element helpers Obsidian adds to HTMLElement, for tests that run with a DOM.
interface ElementOptions {
	attr?: Record<string, string>;
	cls?: string;
	text?: string;
}
function create(this: HTMLElement, tag: string, options: ElementOptions = {}) {
	const element = this.ownerDocument.createElement(tag);
	element.className = options.cls ?? "";
	element.textContent = options.text ?? "";
	for (const [name, value] of Object.entries(options.attr ?? {})) {
		element.setAttribute(name, value);
	}
	this.appendChild(element);
	return element;
}
Object.defineProperties(HTMLElement.prototype, {
	createEl: { value: create },
	createDiv: {
		value(this: HTMLElement, options: ElementOptions = {}) {
			return create.call(this, "div", options);
		},
	},
	empty: {
		value(this: HTMLElement) {
			this.replaceChildren();
		},
	},
	setText: {
		value(this: HTMLElement, value: string) {
			this.textContent = value;
		},
	},
	addClass: {
		value(this: HTMLElement, value: string) {
			this.classList.add(value);
		},
	},
	removeClass: {
		value(this: HTMLElement, value: string) {
			this.classList.remove(value);
		},
	},
});

export {};
