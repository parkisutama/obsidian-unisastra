// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

export interface LocalDate {
	year: number;
	month: number;
	day: number;
}

export interface DailyPattern {
	format(date: LocalDate): string;
	match(path: string): LocalDate | null;
}

export type DailyPatternResult =
	| { ok: true; pattern: DailyPattern }
	| { ok: false; reason: string };

type TokenKind = "year" | "month2" | "month1" | "day2" | "day1";

type Part = { kind: "token"; token: TokenKind } | { kind: "literal"; text: string };

const FORBIDDEN_CHARACTERS = [":", "*", "?", '"', "<", ">", "|", "#", "^"];
const TOKEN_PLACEHOLDER = "\u0001";
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isAsciiLetter(character: string): boolean {
	const code = character.charCodeAt(0);
	return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiDigit(character: string): boolean {
	const code = character.charCodeAt(0);
	return code >= 48 && code <= 57;
}

function isLeapYear(year: number): boolean {
	return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function isValidDate(date: LocalDate): boolean {
	const { year, month, day } = date;
	if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
		return false;
	}
	if (year < 1 || year > 9999) {
		return false;
	}
	if (month < 1 || month > 12) {
		return false;
	}
	const maximumDay = month === 2 && isLeapYear(year) ? 29 : MONTH_DAYS[month - 1];
	return day >= 1 && day <= maximumDay;
}

function unsafeCharacters(value: string, label: string): string | null {
	if (value.length >= 2 && isAsciiLetter(value.charAt(0)) && value.charAt(1) === ":") {
		return `${label} cannot use a drive letter`;
	}
	for (let index = 0; index < value.length; index++) {
		const character = value.charAt(index);
		if (character === "\u0000") {
			return `${label} cannot contain NUL`;
		}
		if (character === "\\") {
			return `${label} cannot contain backslashes`;
		}
		if (FORBIDDEN_CHARACTERS.includes(character)) {
			return `${label} contains forbidden character "${character}"`;
		}
	}
	return null;
}

function normalizeFolder(
	folder: string,
): { ok: true; folder: string } | { ok: false; reason: string } {
	if (folder === "/") {
		return { ok: true, folder: "" };
	}
	if (folder.startsWith("/")) {
		return { ok: false, reason: "folder must be relative to the vault root" };
	}
	let normalized = folder;
	if (normalized.endsWith("/")) {
		normalized = normalized.slice(0, -1);
	}
	if (normalized === "") {
		return { ok: true, folder: "" };
	}
	const unsafe = unsafeCharacters(normalized, "folder");
	if (unsafe !== null) {
		return { ok: false, reason: unsafe };
	}
	for (const segment of normalized.split("/")) {
		if (segment === "") {
			return { ok: false, reason: "folder contains an empty segment" };
		}
		if (segment === "." || segment === "..") {
			return { ok: false, reason: "folder contains a traversal segment" };
		}
		if (segment.trim() !== segment) {
			return { ok: false, reason: "folder segments cannot have leading or trailing spaces" };
		}
	}
	return { ok: true, folder: normalized };
}

function appendLiteral(parts: Part[], text: string): void {
	if (text === "") {
		return;
	}
	const previous = parts[parts.length - 1];
	if (previous !== undefined && previous.kind === "literal") {
		previous.text += text;
		return;
	}
	parts.push({ kind: "literal", text });
}

function tokenForRun(run: string): TokenKind | null {
	if (run === "YYYY") {
		return "year";
	}
	if (run === "MM") {
		return "month2";
	}
	if (run === "M") {
		return "month1";
	}
	if (run === "DD") {
		return "day2";
	}
	if (run === "D") {
		return "day1";
	}
	return null;
}

function parsePattern(
	pattern: string,
): { ok: true; parts: Part[] } | { ok: false; reason: string } {
	if (pattern === "") {
		return { ok: false, reason: "pattern cannot be empty" };
	}
	const unsafe = unsafeCharacters(pattern, "pattern");
	if (unsafe !== null) {
		return { ok: false, reason: unsafe };
	}
	const parts: Part[] = [];
	let index = 0;
	while (index < pattern.length) {
		const character = pattern.charAt(index);
		if (character === "[") {
			const close = pattern.indexOf("]", index + 1);
			if (close === -1) {
				return { ok: false, reason: "pattern has an unclosed bracket" };
			}
			appendLiteral(parts, pattern.slice(index + 1, close));
			index = close + 1;
			continue;
		}
		if (character === "]") {
			return { ok: false, reason: "pattern has an unmatched closing bracket" };
		}
		if (isAsciiLetter(character)) {
			let end = index + 1;
			while (end < pattern.length && pattern.charAt(end) === character) {
				end++;
			}
			const run = pattern.slice(index, end);
			const token = tokenForRun(run);
			if (token === null) {
				return { ok: false, reason: `unsupported pattern token "${run}"` };
			}
			parts.push({ kind: "token", token });
			index = end;
			continue;
		}
		appendLiteral(parts, character);
		index++;
	}
	return { ok: true, parts };
}

function validateParts(parts: Part[]): string | null {
	let hasYear = false;
	let hasMonth = false;
	let hasDay = false;
	for (const part of parts) {
		if (part.kind !== "token") {
			continue;
		}
		if (part.token === "year") {
			hasYear = true;
		} else if (part.token === "month1" || part.token === "month2") {
			hasMonth = true;
		} else {
			hasDay = true;
		}
	}
	if (!hasYear || !hasMonth || !hasDay) {
		return "pattern must include year, month and day tokens";
	}
	for (let index = 0; index < parts.length; index++) {
		const part = parts[index];
		if (part.kind === "token") {
			if (part.token === "month1" || part.token === "day1") {
				const previous = parts[index - 1];
				const next = parts[index + 1];
				if (previous?.kind === "token" || next?.kind === "token") {
					return "single-letter M or D tokens cannot touch another token";
				}
			}
			continue;
		}
		const previous = parts[index - 1];
		const next = parts[index + 1];
		if (previous?.kind === "token" && isAsciiDigit(part.text.charAt(0))) {
			return "literal digits cannot touch a token";
		}
		if (next?.kind === "token" && isAsciiDigit(part.text.charAt(part.text.length - 1))) {
			return "literal digits cannot touch a token";
		}
	}
	return null;
}

function patternSkeleton(parts: Part[]): string {
	let skeleton = "";
	for (const part of parts) {
		skeleton += part.kind === "token" ? TOKEN_PLACEHOLDER : part.text;
	}
	return skeleton;
}

function validateSkeleton(skeleton: string): string | null {
	if (skeleton === "") {
		return "pattern cannot be empty";
	}
	if (skeleton.toLowerCase().endsWith(".md")) {
		return 'pattern must not end in ".md"';
	}
	for (const segment of skeleton.split("/")) {
		if (segment === "") {
			return "pattern contains an empty segment";
		}
		if (segment === "." || segment === "..") {
			return "pattern contains a traversal segment";
		}
		if (segment.trim() !== segment) {
			return "pattern segments cannot have leading or trailing spaces";
		}
	}
	return null;
}

const TOKENS: Record<TokenKind, { field: keyof LocalDate; width: number; source: string }> = {
	year: { field: "year", width: 4, source: "(\\d{4})" },
	month2: { field: "month", width: 2, source: "(\\d{2})" },
	month1: { field: "month", width: 1, source: "(\\d{1,2})" },
	day2: { field: "day", width: 2, source: "(\\d{2})" },
	day1: { field: "day", width: 1, source: "(\\d{1,2})" },
};

function createPattern(folder: string, parts: readonly Part[]): DailyPattern {
	const prefix = folder === "" ? "" : `${folder}/`;
	const tokens = parts.flatMap((part) => (part.kind === "token" ? [TOKENS[part.token]] : []));
	const escapeRegExp = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
	const body = parts.map((part) =>
		part.kind === "token" ? TOKENS[part.token].source : escapeRegExp(part.text),
	);
	const matcher = new RegExp(`^${escapeRegExp(prefix)}${body.join("")}\\.md$`);

	const format = (date: LocalDate) => {
		const name = parts.map((part) => {
			if (part.kind === "literal") {
				return part.text;
			}
			const { field, width } = TOKENS[part.token];
			return String(date[field]).padStart(width, "0");
		});
		return `${prefix}${name.join("")}.md`;
	};
	return {
		format,
		match(path) {
			const found = matcher.exec(path);
			if (!found) {
				return null;
			}
			const date: LocalDate = { year: 0, month: 0, day: 0 };
			tokens.forEach(({ field }, index) => {
				date[field] = Number(found[index + 1]);
			});
			// Formatting back rejects repeated tokens that disagree and stray leading zeros.
			return isValidDate(date) && format(date) === path ? date : null;
		},
	};
}

export function compileDailyPattern(folder: string, pattern: string): DailyPatternResult {
	const normalized = normalizeFolder(folder);
	if (!normalized.ok) {
		return { ok: false, reason: normalized.reason };
	}
	const parsed = parsePattern(pattern);
	if (!parsed.ok) {
		return { ok: false, reason: parsed.reason };
	}
	const partsError = validateParts(parsed.parts);
	if (partsError !== null) {
		return { ok: false, reason: partsError };
	}
	const skeletonError = validateSkeleton(patternSkeleton(parsed.parts));
	if (skeletonError !== null) {
		return { ok: false, reason: skeletonError };
	}
	return {
		ok: true,
		pattern: createPattern(normalized.folder, parsed.parts),
	};
}
