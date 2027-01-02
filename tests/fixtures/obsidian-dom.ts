// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

// The helpers Obsidian adds to built-in prototypes, for tests that run with a DOM.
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
	addClasses: {
		value(this: HTMLElement, values: string[]) {
			this.classList.add(...values);
		},
	},
	setCssProps: {
		value(this: HTMLElement, props: Record<string, string>) {
			for (const [name, value] of Object.entries(props)) {
				this.style.setProperty(name, value);
			}
		},
	},
	setAttrs: {
		value(this: HTMLElement, attrs: Record<string, string>) {
			for (const [name, value] of Object.entries(attrs)) {
				this.setAttribute(name, value);
			}
		},
	},
	getCssPropertyValue: {
		value(this: HTMLElement, name: string) {
			return getComputedStyle(this).getPropertyValue(name);
		},
	},
	removeClass: {
		value(this: HTMLElement, value: string) {
			this.classList.remove(value);
		},
	},
});

Object.defineProperty(String.prototype, "contains", { value: String.prototype.includes });
Object.defineProperty(Array.prototype, "contains", { value: Array.prototype.includes });

export {};
