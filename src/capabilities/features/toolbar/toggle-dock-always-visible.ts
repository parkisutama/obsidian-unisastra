// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { FeatureToggle } from "@/capabilities/base/feature-toggle";

export default class ToggleDockAlwaysVisible extends FeatureToggle {
	readonly settingKey = "toolbar.dockAlwaysVisible" as const;
	protected settingTitle = "Always show dock actions";
	protected settingDesc =
		"When off, the actions hide while you type and return when you point at the dock or focus it. The mode picker always stays.";
}
