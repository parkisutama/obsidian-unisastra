// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { FeatureToggle } from "@/capabilities/base/feature-toggle";

export default class ToggleDockDimWhileTyping extends FeatureToggle {
	readonly settingKey = "toolbar.dockDimWhileTyping" as const;
	protected settingTitle = "Dim dock while typing";
	protected settingDesc =
		"Fades the dock while you type. Move the pointer or focus the dock to bring it back.";
}
