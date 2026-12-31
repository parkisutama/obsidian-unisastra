// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

/**
 * Commands approved for Obsidian's mobile toolbar (TB-03). New commands do not join by
 * themselves: add an ID here only after checking it on a device.
 */
export const MOBILE_COMMAND_IDS: ReadonlySet<string> = new Set([
	"set-writing-mode-idea",
	"set-writing-mode-writing",
	"set-writing-mode-editing",
	"set-writing-mode-normal",
	"set-writing-mode-none",
	"floaty-bold",
	"floaty-italic",
	"floaty-strikethrough",
	"floaty-inline-code",
	"floaty-highlight",
	"floaty-insert-link",
	"floaty-heading-1",
	"floaty-heading-2",
	"floaty-heading-3",
	"floaty-heading-4",
	"floaty-heading-plain",
	"floaty-callout-note",
	"floaty-callout-tip",
	"floaty-callout-warning",
	"floaty-callout-important",
	"floaty-callout-caution",
	"set-writing-mode-journaling",
	"new-journal-entry",
	"set-journal-duration",
	"open-journal-today",
	"start-journal-activity",
	"finish-journal-activity",
	"log-finished-activity",
]);
