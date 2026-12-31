// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2025-2026 Parkis Utama

import { ViewPlugin } from "@codemirror/view";
import type { ToolbarController } from "@/capabilities/features/toolbar/controller";

export function createToolbarSelectionExtension(controller: ToolbarController) {
	return ViewPlugin.define((view) => {
		controller.attach(view);
		return {
			update: (update) => {
				// Toolbar and journal actions also change the document; neither is typing.
				const typed = update.transactions.some(
					(tr) =>
						tr.docChanged && !tr.isUserEvent("input.toolbar") && !tr.isUserEvent("input.journal"),
				);
				if (typed) {
					controller.notifyTyping(view);
				}
				if (
					update.selectionSet ||
					update.docChanged ||
					update.focusChanged ||
					update.viewportChanged
				) {
					controller.changed(view);
				}
			},
			destroy: () => controller.detach(view),
		};
	});
}
