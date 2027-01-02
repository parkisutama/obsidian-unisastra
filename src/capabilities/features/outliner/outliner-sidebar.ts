// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { FeatureToggle } from "@/capabilities/base/feature-toggle";
import { OUTLINE_VIEW_TYPE } from "@/components/outline-view";

export default class OutlinerSidebar extends FeatureToggle {
	readonly settingKey = "outliner.isSidebarOutlineEnabled" as const;
	protected settingTitle = "Sidebar outline";
	protected settingDesc =
		"Show a sidebar panel with heading and list item hierarchy for quick navigation.";

	private enabled = false;

	override enable() {
		this.enabled = true;
		super.enable();
		this.tm.plugin.app.workspace.onLayoutReady(() => {
			if (this.enabled) {
				this.activateView();
			}
		});
	}

	override disable() {
		this.enabled = false;
		super.disable();
		this.tm.plugin.app.workspace.detachLeavesOfType(OUTLINE_VIEW_TYPE);
	}

	private activateView() {
		const workspace = this.tm.plugin.app.workspace;
		if (workspace.getLeavesOfType(OUTLINE_VIEW_TYPE).length === 0) {
			workspace
				.getRightLeaf(false)
				?.setViewState({ type: OUTLINE_VIEW_TYPE, active: true })
				.catch((error: unknown) => {
					console.error("Unisastra: opening the outline panel failed.", error);
				});
		}
	}
}
