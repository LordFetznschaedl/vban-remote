import { action, SingletonAction, type KeyDownEvent, type WillAppearEvent } from "@elgato/streamdeck";

import { matrix } from "../matrix/client";

/**
 * Applies, unapplies, recalls or selects a Matrix preset patch.
 *
 * In toggle mode the action alternates between Apply and Unapply; state 1 means applied.
 */
@action({ UUID: "com.lordfetznschaedl.vban-remote.preset-patch" })
export class PresetPatch extends SingletonAction<PresetPatchSettings> {
	override async onWillAppear(ev: WillAppearEvent<PresetPatchSettings>): Promise<void> {
		if (ev.action.isKey() && (ev.payload.settings.operation ?? "Apply") === "Toggle") {
			await ev.action.setState(ev.payload.settings.applied ? 1 : 0);
		}
	}

	override async onKeyDown(ev: KeyDownEvent<PresetPatchSettings>): Promise<void> {
		const { settings } = ev.payload;
		const index = Number.parseInt(String(settings.index ?? ""), 10);
		if (!Number.isInteger(index) || index < 0) {
			await ev.action.showAlert();
			return;
		}

		const operation = settings.operation ?? "Apply";
		// A preset changes routing points shown by other keys.
		matrix.refreshSoon();
		if (operation === "Toggle") {
			const applied = !settings.applied;
			matrix.send(`PresetPatch[${index}].${applied ? "Apply" : "Unapply"};`);
			await ev.action.setSettings({ ...settings, applied });
			await ev.action.setState(applied ? 1 : 0);
		} else {
			matrix.send(`PresetPatch[${index}].${operation};`);
			await ev.action.showOk();
		}
	}
}

type PresetPatchSettings = {
	index?: number | string;
	operation?: "Apply" | "Unapply" | "Recall" | "Select" | "Toggle";
	applied?: boolean;
};
