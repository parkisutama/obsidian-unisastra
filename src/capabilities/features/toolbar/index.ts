// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import type UnisastraCore from "@/lib";
import EditTimerFilePrefix from "./edit-timer-file-prefix";
import EditTimerSessionPrefix from "./edit-timer-session-prefix";
import EditTimerUpdateInterval from "./edit-timer-update-interval";
import SelectDockStyle from "./select-dock-style";
import ToggleDock from "./toggle-dock";
import ToggleDockAlwaysVisible from "./toggle-dock-always-visible";
import ToggleDockDimWhileTyping from "./toggle-dock-dim-while-typing";
import ToggleSelectionToolbar from "./toggle-selection";
import ToggleSmartUrl from "./toggle-smart-url";
import ToggleTimerFileVisible from "./toggle-timer-file-visible";
import ToggleTimerSessionVisible from "./toggle-timer-session-visible";

export default function getToolbarFeatures(tm: UnisastraCore) {
	return Object.fromEntries(
		[
			new ToggleSelectionToolbar(tm),
			new ToggleDock(tm),
			new SelectDockStyle(tm),
			new ToggleDockAlwaysVisible(tm),
			new ToggleDockDimWhileTyping(tm),
			new ToggleSmartUrl(tm),
			new ToggleTimerSessionVisible(tm),
			new ToggleTimerFileVisible(tm),
			new EditTimerSessionPrefix(tm),
			new EditTimerFilePrefix(tm),
			new EditTimerUpdateInterval(tm),
		].map((feature) => [feature.getSettingKey(), feature]),
	);
}
