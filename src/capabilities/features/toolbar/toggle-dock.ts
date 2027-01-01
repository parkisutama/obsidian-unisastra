// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { FeatureToggle } from "@/capabilities/base/feature-toggle";

export default class ToggleDock extends FeatureToggle {
	readonly settingKey = "toolbar.dockEnabled" as const;
	protected settingTitle = "Dock";
	protected settingDesc =
		"Keep a mode picker and the actions for that mode at the bottom of each editor. Works with or without the selection toolbar.";
}
