// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LocalDate } from "@/capabilities/features/journaling/daily-path";
import {
	customSource,
	type DailySource,
	resolveDate,
	resolvePath,
	type SourceId,
} from "@/capabilities/features/journaling/resolve";

const DATE: LocalDate = { year: 2026, month: 12, day: 31 };
const OTHER_DATE: LocalDate = { year: 2027, month: 1, day: 1 };
const PATH = "Daily/2026-12-31.md";

const accessed = new Set<string>();
const unexpected: string[] = [];
const writes: string[] = [];

beforeEach(() => {
	accessed.clear();
	unexpected.length = 0;
	writes.length = 0;
});

afterEach(() => {
	expect(writes).toEqual([]);
	expect(unexpected).toEqual([]);
	expect([...accessed].every((name) => ["match", "pathFor", "unavailable"].includes(name))).toBe(
		true,
	);
});

function isoPath(date: LocalDate): string {
	const month = String(date.month).padStart(2, "0");
	const day = String(date.day).padStart(2, "0");
	return `Daily/${date.year}-${month}-${day}.md`;
}

function parseIso(path: string): LocalDate | null {
	const found = /^Daily\/(\d{4})-(\d{2})-(\d{2})\.md$/.exec(path);
	if (!found) {
		return null;
	}
	return { year: Number(found[1]), month: Number(found[2]), day: Number(found[3]) };
}

interface FakeOptions {
	id: SourceId;
	unavailable?: () => string | null;
	match?: (path: string) => LocalDate | null;
	pathFor?: (date: LocalDate) => string;
}

const tracker: ProxyHandler<DailySource> = {
	get(target, property, receiver) {
		if (typeof property === "string" && property !== "id") {
			if (!["match", "pathFor", "unavailable"].includes(property)) {
				unexpected.push(property);
			}
			accessed.add(property);
		}
		return Reflect.get(target, property, receiver);
	},
	set(_target, property) {
		writes.push(`set:${String(property)}`);
		return false;
	},
	defineProperty(_target, property) {
		writes.push(`defineProperty:${String(property)}`);
		return false;
	},
	deleteProperty(_target, property) {
		writes.push(`deleteProperty:${String(property)}`);
		return false;
	},
};

function fake(options: FakeOptions): DailySource {
	const target: DailySource = {
		id: options.id,
		unavailable: options.unavailable ?? (() => null),
		match: options.match ?? ((path) => parseIso(path)),
		pathFor: options.pathFor ?? ((date) => isoPath(date)),
	};
	return new Proxy(target, tracker);
}

function expectUnavailable(result: { status: string; reason?: string }): string {
	expect(result.status).toBe("unavailable");
	return result.reason ?? "";
}

describe("customSource", () => {
	it("round-trips a folder and pattern once compiled", () => {
		const source = customSource("Daily", "YYYY-MM-DD");

		expect(source.id).toBe("custom");
		expect(source.unavailable()).toBeNull();
		expect(source.match(PATH)).toEqual(DATE);
		expect(source.match("Daily/2026-12-31T0900.md")).toBeNull();
		expect(source.pathFor(DATE)).toBe(PATH);
	});

	it("reports a compile failure and throws from pathFor", () => {
		const source = customSource("Daily", "YYYY-MM-DD.md");

		const reason = source.unavailable();
		expect(typeof reason).toBe("string");
		expect((reason ?? "").length).toBeGreaterThan(0);
		expect(source.match(PATH)).toBeNull();
		expect(() => source.pathFor(DATE)).toThrow(reason ?? "");
	});
});

describe("resolvePath explicit choice", () => {
	it("uses only the chosen source", () => {
		const sources = [fake({ id: "custom" }), fake({ id: "core" })];

		const result = resolvePath("core", sources, PATH);

		expect(result).toEqual({ status: "match", date: DATE, path: PATH, sources: ["core"] });
	});

	it("returns none when the chosen source does not match", () => {
		const sources = [fake({ id: "navigator", match: () => null })];

		expect(resolvePath("navigator", sources, PATH)).toEqual({ status: "none" });
	});

	it("names every missing explicit source and never falls back", () => {
		const sources = [customSource("Daily", "YYYY-MM-DD")];

		for (const choice of ["custom", "core", "navigator"] as const) {
			const result = resolvePath(choice, choice === "custom" ? [] : sources, PATH);
			expect(expectUnavailable(result)).toContain(choice);
		}
	});

	it("refuses an unavailable explicit source while custom would match", () => {
		const sources = [
			fake({ id: "custom" }),
			fake({ id: "core", unavailable: () => "disabled by user" }),
		];

		const result = resolvePath("core", sources, PATH);

		const reason = expectUnavailable(result);
		expect(reason).toContain("core");
		expect(reason).toContain("disabled by user");
	});

	it("returns unavailable with the thrown message for an explicit source", () => {
		const sources = [
			fake({
				id: "custom",
				match: () => {
					throw new Error("custom exploded");
				},
			}),
		];

		const result = resolvePath("custom", sources, PATH);

		expect(expectUnavailable(result)).toContain("custom exploded");
	});
});

describe("resolvePath auto", () => {
	it("merges sources that agree on path and date in list order", () => {
		const sources = [fake({ id: "navigator" }), fake({ id: "core" }), fake({ id: "custom" })];

		const result = resolvePath("auto", sources, PATH);

		expect(result).toEqual({
			status: "match",
			date: DATE,
			path: PATH,
			sources: ["navigator", "core", "custom"],
		});
	});

	it("returns none for event paths and unmatched paths", () => {
		const source = customSource("Daily", "YYYY-MM-DD");
		const sources = [source, fake({ id: "core" })];

		expect(resolvePath("auto", sources, "Daily/2026-12-31T0900.md")).toEqual({ status: "none" });
		expect(resolvePath("auto", [source], "Daily/2026-02-29.md")).toEqual({ status: "none" });
		expect(resolvePath("auto", [source], "Other/2026-12-31.md")).toEqual({ status: "none" });
	});

	it("returns ambiguous when matching sources give different dates", () => {
		const sources = [
			fake({ id: "core", match: () => DATE }),
			fake({ id: "navigator", match: () => OTHER_DATE }),
		];

		const result = resolvePath("auto", sources, PATH);

		expect(result.status).toBe("ambiguous");
		if (result.status !== "ambiguous") {
			return;
		}
		expect(result.reason.length).toBeGreaterThan(0);
		expect(result.candidates).toEqual([
			{ source: "core", path: PATH },
			{ source: "navigator", path: PATH },
		]);
	});

	it("returns ambiguous when another available source maps the day elsewhere", () => {
		const sources = [
			fake({ id: "core" }),
			fake({ id: "navigator", match: () => null, pathFor: () => "Journal/2026-12-31.md" }),
		];

		const result = resolvePath("auto", sources, PATH);

		expect(result.status).toBe("ambiguous");
		if (result.status !== "ambiguous") {
			return;
		}
		expect(result.candidates).toEqual([
			{ source: "core", path: PATH },
			{ source: "navigator", path: "Journal/2026-12-31.md" },
		]);
	});

	it("includes another available source that agrees on the path", () => {
		const sources = [
			fake({ id: "core" }),
			fake({ id: "navigator", match: () => null, pathFor: () => PATH }),
		];

		const result = resolvePath("auto", sources, PATH);

		expect(result).toEqual({
			status: "match",
			date: DATE,
			path: PATH,
			sources: ["core", "navigator"],
		});
	});

	it("treats a throwing match source as unavailable and lets others continue", () => {
		const sources = [
			fake({
				id: "navigator",
				match: () => {
					throw new Error("navigator match failed");
				},
			}),
			fake({ id: "core" }),
		];

		const result = resolvePath("auto", sources, PATH);

		expect(result).toEqual({ status: "match", date: DATE, path: PATH, sources: ["core"] });
	});

	it("treats a throwing pathFor source as unavailable during the agreement check", () => {
		const sources = [
			fake({ id: "core" }),
			fake({
				id: "navigator",
				match: () => null,
				pathFor: () => {
					throw new Error("navigator path failed");
				},
			}),
		];

		const result = resolvePath("auto", sources, PATH);

		expect(result).toEqual({ status: "match", date: DATE, path: PATH, sources: ["core"] });
	});

	it("joins reasons when every source is unavailable", () => {
		const sources = [
			fake({ id: "custom", unavailable: () => "custom off" }),
			fake({ id: "core", unavailable: () => "core off" }),
		];

		const reason = expectUnavailable(resolvePath("auto", sources, PATH));

		expect(reason).toContain("custom off");
		expect(reason).toContain("core off");
	});

	it("returns unavailable and includes messages when all sources throw", () => {
		const sources = [
			fake({
				id: "core",
				match: () => {
					throw new Error("first boom");
				},
			}),
			fake({
				id: "navigator",
				match: () => {
					throw new Error("second boom");
				},
			}),
		];

		const reason = expectUnavailable(resolvePath("auto", sources, PATH));

		expect(reason).toContain("first boom");
		expect(reason).toContain("second boom");
	});

	it("returns none when one source survives and matches nothing", () => {
		const sources = [
			fake({
				id: "core",
				match: () => {
					throw new Error("boom");
				},
			}),
			fake({ id: "navigator", match: () => null }),
		];

		expect(resolvePath("auto", sources, PATH)).toEqual({ status: "none" });
	});

	it("returns unavailable for an empty source list", () => {
		expect(expectUnavailable(resolvePath("auto", [], PATH)).length).toBeGreaterThan(0);
	});

	it("does not cache availability between calls", () => {
		let gone: string | null = null;
		const sources = [fake({ id: "core", unavailable: () => gone })];

		expect(resolvePath("core", sources, PATH).status).toBe("match");
		gone = "source disappeared";
		const reason = expectUnavailable(resolvePath("core", sources, PATH));
		expect(reason).toContain("core");
		expect(reason).toContain("source disappeared");
	});

	it("treats unimian as an optional extra source in auto", () => {
		const agreeing = resolvePath("auto", [fake({ id: "core" }), fake({ id: "unimian" })], PATH);
		expect(agreeing).toEqual({
			status: "match",
			date: DATE,
			path: PATH,
			sources: ["core", "unimian"],
		});

		const optional = [
			fake({ id: "core" }),
			fake({ id: "unimian", unavailable: () => "not installed" }),
		];
		const fallback = resolvePath("auto", optional, PATH);
		expect(fallback).toEqual({ status: "match", date: DATE, path: PATH, sources: ["core"] });

		const conflicting = [
			fake({ id: "core" }),
			fake({ id: "unimian", match: () => null, pathFor: () => "Periodic/2026/2026-12-31.md" }),
		];
		expect(resolvePath("auto", conflicting, PATH).status).toBe("ambiguous");
	});
});

describe("resolveDate", () => {
	it("returns match when all available sources agree", () => {
		const sources = [fake({ id: "core" }), fake({ id: "navigator" })];

		const result = resolveDate("auto", sources, DATE);

		expect(result).toEqual({
			status: "match",
			date: DATE,
			path: PATH,
			sources: ["core", "navigator"],
		});
	});

	it("returns ambiguous with candidates when paths differ", () => {
		const sources = [
			fake({ id: "core" }),
			fake({ id: "navigator", pathFor: () => "Journal/2026-12-31.md" }),
		];

		const result = resolveDate("auto", sources, DATE);

		expect(result.status).toBe("ambiguous");
		if (result.status !== "ambiguous") {
			return;
		}
		expect(result.reason.length).toBeGreaterThan(0);
		expect(result.candidates).toEqual([
			{ source: "core", path: PATH },
			{ source: "navigator", path: "Journal/2026-12-31.md" },
		]);
	});

	it("returns unavailable for an invalid date without asking sources", () => {
		let called = false;
		const source = fake({
			id: "custom",
			pathFor: () => {
				called = true;
				return PATH;
			},
		});

		for (const choice of ["auto", "custom"] as const) {
			const result = resolveDate(choice, [source], { year: 2026, month: 2, day: 29 });
			expect(expectUnavailable(result).length).toBeGreaterThan(0);
		}
		expect(called).toBe(false);
	});

	it("does not fall back when explicit core is missing", () => {
		const sources = [customSource("Daily", "YYYY-MM-DD")];

		const same = resolveDate("core", sources, DATE);

		expect(expectUnavailable(same)).toContain("core");
		expect(expectUnavailable(resolveDate("navigator", sources, DATE))).toContain("navigator");
	});

	it("returns unavailable with the thrown message for explicit pathFor", () => {
		const sources = [
			fake({
				id: "custom",
				pathFor: () => {
					throw new Error("custom path exploded");
				},
			}),
		];

		const result = resolveDate("custom", sources, DATE);

		expect(expectUnavailable(result)).toContain("custom path exploded");
	});

	it("returns the explicit source destination", () => {
		const sources = [fake({ id: "custom" }), fake({ id: "core" })];

		expect(resolveDate("core", sources, DATE)).toEqual({
			status: "match",
			date: DATE,
			path: PATH,
			sources: ["core"],
		});
	});

	it("joins reasons when every auto source is unavailable", () => {
		const sources = [
			fake({ id: "custom", unavailable: () => "custom missing" }),
			fake({ id: "core", unavailable: () => "core missing" }),
		];

		const reason = expectUnavailable(resolveDate("auto", sources, DATE));

		expect(reason).toContain("custom missing");
		expect(reason).toContain("core missing");
	});

	it("ignores unavailable and throwing sources when another auto source survives", () => {
		const sources = [
			fake({ id: "core" }),
			fake({ id: "navigator", unavailable: () => "not ready" }),
			fake({
				id: "unimian",
				pathFor: () => {
					throw new Error("unimian path failed");
				},
			}),
		];

		const result = resolveDate("auto", sources, DATE);

		expect(result).toEqual({ status: "match", date: DATE, path: PATH, sources: ["core"] });
	});

	it("returns unavailable and includes messages when all auto sources throw", () => {
		const sources = [
			fake({
				id: "core",
				pathFor: () => {
					throw new Error("core path boom");
				},
			}),
			fake({
				id: "navigator",
				pathFor: () => {
					throw new Error("navigator path boom");
				},
			}),
		];

		const reason = expectUnavailable(resolveDate("auto", sources, DATE));

		expect(reason).toContain("core path boom");
		expect(reason).toContain("navigator path boom");
	});

	it("does not cache availability between calls", () => {
		let gone: string | null = null;
		const sources = [fake({ id: "core", unavailable: () => gone })];

		expect(resolveDate("auto", sources, DATE).status).toBe("match");
		gone = "core gone";
		const reason = expectUnavailable(resolveDate("auto", sources, DATE));
		expect(reason).toContain("core gone");
	});
});

describe("source usage", () => {
	it("only uses match, pathFor and unavailable on fake sources", () => {
		const sources = [
			fake({ id: "core" }),
			fake({ id: "navigator", unavailable: () => "off" }),
			fake({ id: "unimian" }),
		];

		resolvePath("auto", sources, PATH);
		resolveDate("custom", sources, DATE);
		resolveDate("auto", sources, DATE);

		expect(writes).toEqual([]);
		expect(unexpected).toEqual([]);
		expect([...accessed].sort()).toEqual(["match", "pathFor", "unavailable"]);
	});
});
