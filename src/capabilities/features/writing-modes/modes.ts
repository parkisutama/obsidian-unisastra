// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type { WritingMode } from "@/capabilities/settings";

/** One source for the mode commands and the dock's mode picker. */
export const WRITING_MODES: ReadonlyArray<{ mode: WritingMode; label: string }> = [
	{ mode: "idea", label: "Idea" },
	{ mode: "writing", label: "Writing" },
	{ mode: "editing", label: "Editing" },
	{ mode: "normal", label: "Normal" },
	{ mode: "journaling", label: "Journaling" },
	{ mode: "none", label: "Manual" },
];
