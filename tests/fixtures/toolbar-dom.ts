// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

// Just enough DOM for the toolbar surfaces; the suite runs without a browser environment.
type Listener = (event: FakeEvent) => void;
export interface FakeEvent {
	[key: string]: unknown;
	preventDefault: () => void;
	stopPropagation: () => void;
	target: unknown;
}

class Listeners {
	private readonly byType = new Map<string, Set<Listener>>();
	addEventListener(type: string, listener: Listener) {
		const set = this.byType.get(type) ?? new Set();
		this.byType.set(type, set.add(listener));
	}
	removeEventListener(type: string, listener: Listener) {
		this.byType.get(type)?.delete(listener);
	}
	emit(type: string, event: FakeEvent) {
		for (const listener of [...(this.byType.get(type) ?? [])]) {
			listener(event);
		}
	}
	count() {
		return [...this.byType.values()].reduce((sum, set) => sum + set.size, 0);
	}
}

export class FakeElement extends Listeners {
	children: FakeElement[] = [];
	parent: FakeElement | null = null;
	className = "";
	textContent = "";
	title = "";
	tabIndex = -1;
	hidden = false;
	offsetWidth = 100;
	offsetHeight = 30;
	box = { top: 0, left: 0, right: 100, bottom: 30, width: 100, height: 30 };
	readonly attributes = new Map<string, string>();
	readonly style: Record<string, unknown> = {
		setProperty: (key: string, value: string) => {
			this.style[key] = value;
		},
	};
	readonly classList = {
		add: (...names: string[]) => {
			this.className = [...new Set([...this.classes(), ...names])].join(" ");
		},
		remove: (...names: string[]) => {
			this.className = this.classes()
				.filter((name) => !names.includes(name))
				.join(" ");
		},
		toggle: (name: string, on: boolean) =>
			on ? this.classList.add(name) : this.classList.remove(name),
		contains: (name: string) => this.classes().includes(name),
	};
	constructor(readonly ownerDocument: FakeDocument) {
		super();
	}
	classes() {
		return this.className.split(" ").filter(Boolean);
	}
	get childNodes() {
		return this.children;
	}
	get isConnected(): boolean {
		return this === this.ownerDocument.body || (this.parent?.isConnected ?? false);
	}
	setAttribute(key: string, value: string) {
		this.attributes.set(key, value);
	}
	getAttribute(key: string) {
		return this.attributes.get(key) ?? null;
	}
	insertBefore(child: FakeElement, next: FakeElement) {
		child.remove();
		child.parent = this;
		this.children.splice(this.children.indexOf(next), 0, child);
	}
	removeAttribute(key: string) {
		this.attributes.delete(key);
	}
	selected = false;
	select() {
		this.selected = true;
	}
	appendChild(child: FakeElement) {
		child.remove();
		child.parent = this;
		this.children.push(child);
	}
	append(...children: FakeElement[]) {
		for (const child of children) {
			this.appendChild(child);
		}
	}
	replaceChildren(...children: FakeElement[]) {
		for (const child of [...this.children]) {
			child.remove();
		}
		this.append(...children);
	}
	remove() {
		if (this.parent) {
			this.parent.children = this.parent.children.filter((child) => child !== this);
			this.parent = null;
		}
	}
	cloneNode() {
		return new FakeElement(this.ownerDocument);
	}
	contains(other: FakeElement | null): boolean {
		return other !== null && (other === this || this.contains(other.parent));
	}
	getBoundingClientRect() {
		return this.box;
	}
	/** Dispatch with bubbling. */
	fire(type: string, init: Record<string, unknown> = {}) {
		let stopped = false;
		const event: FakeEvent = {
			target: this,
			preventDefault: () => {},
			stopPropagation: () => {
				stopped = true;
			},
			...init,
		};
		for (let node: FakeElement | null = this; node && !stopped; node = node.parent) {
			node.emit(type, event);
		}
		if (!stopped) {
			this.ownerDocument.emit(type, event);
		}
	}
	click() {
		this.fire("click");
	}
	focus() {
		const previous = this.ownerDocument.activeElement;
		if (previous === this) {
			return;
		}
		this.ownerDocument.activeElement = this;
		previous?.fire("focusout", { relatedTarget: this });
		this.fire("focusin", { relatedTarget: previous });
	}
	all(): FakeElement[] {
		return this.children.flatMap((child) => [child, ...child.all()]);
	}
	find(cls: string): FakeElement[] {
		return this.all().filter((node) => node.classes().includes(cls));
	}
	labelled(label: string): FakeElement | undefined {
		return this.all().find((node) => node.attributes.get("aria-label") === label);
	}
}

export class FakeDocument extends Listeners {
	readonly body: FakeElement;
	activeElement: FakeElement | null = null;
	private sequence = 0;
	readonly frames = new Map<number, () => void>();
	readonly timers = new Map<number, () => void>();
	readonly intervals = new Set<number>();
	/** Milliseconds asked for by each timeout still pending. */
	readonly delays = new Map<number, number>();
	readonly defaultView = {
		innerWidth: 1000,
		innerHeight: 800,
		navigator: { clipboard: { readText: () => Promise.resolve("https://example.com") } },
		requestAnimationFrame: (run: () => void) => this.add(this.frames, run),
		cancelAnimationFrame: (id: number) => this.frames.delete(id),
		setTimeout: (run: () => void, ms = 0) => {
			const id = this.add(this.timers, run);
			this.delays.set(id, ms);
			return id;
		},
		clearTimeout: (id: number) => {
			this.delays.delete(id);
			return this.timers.delete(id);
		},
		setInterval: () => {
			this.intervals.add(++this.sequence);
			return this.sequence;
		},
		clearInterval: (id: number) => this.intervals.delete(id),
	};
	constructor() {
		super();
		this.body = new FakeElement(this);
	}
	private add(queue: Map<number, () => void>, run: () => void) {
		queue.set(++this.sequence, run);
		return this.sequence;
	}
	createElement() {
		return new FakeElement(this);
	}
	createTextNode(text: string) {
		const node = new FakeElement(this);
		node.textContent = text;
		return node;
	}
	querySelector() {
		return null;
	}
	run(queue: "frames" | "timers") {
		const pending = [...this[queue].values()];
		this[queue].clear();
		if (queue === "timers") this.delays.clear();
		for (const run of pending) {
			run();
		}
	}
}
