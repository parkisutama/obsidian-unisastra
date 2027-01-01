// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { FeatureToggle } from "@/capabilities/base/feature-toggle";

export default class ToggleSelectionToolbar extends FeatureToggle {
	readonly settingKey = "toolbar.selectionEnabled" as const;
	protected settingTitle = "Selection toolbar";
	protected settingDesc = "Show formatting actions next to the text you select.";
}
