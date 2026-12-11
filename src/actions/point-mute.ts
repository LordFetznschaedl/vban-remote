import { action, type DialAction, type KeyAction, type KeyDownEvent } from "@elgato/streamdeck";

import { matrix } from "../matrix/client";
import { parseBool, pointSelectors, type PointRef, type PointSettings } from "../matrix/script";
import { PointAction } from "./point-action";

/**
 * Mutes / unmutes one or more routing points.
 *
 * State 0 = point active (unmuted), state 1 = point muted.
 */
@action({ UUID: "com.lordfetznschaedl.vban-remote.point-mute" })
export class PointMute extends PointAction<PointMuteSettings> {
	protected readonly properties = ["Mute"];

	override async onKeyDown(ev: KeyDownEvent<PointMuteSettings>): Promise<void> {
		const { ref } = this.instance(ev.action, ev.payload.settings);
		if (!ref) {
			await ev.action.showAlert();
			return;
		}

		const mode = ev.payload.settings.mode ?? "toggle";
		const current = currentMute(ref) ?? ev.payload.state === 1;
		const mute = mode === "mute" ? true : mode === "unmute" ? false : !current;

		const value = mute ? "1" : "0";
		const selectors = pointSelectors(ref);
		matrix.send(selectors.map((p) => `${p}.Mute = ${value};`));
		selectors.forEach((p) => matrix.set(`${p}.Mute`, value));
		await this.render(ev.action, ev.payload.settings, ref);
	}

	protected override async render(action: DialAction<PointMuteSettings> | KeyAction<PointMuteSettings>, _settings: PointMuteSettings, ref: PointRef | undefined): Promise<void> {
		if (!action.isKey()) {
			return;
		}
		const muted = ref ? currentMute(ref) : undefined;
		if (muted !== undefined) {
			await action.setState(muted ? 1 : 0);
		}
	}
}

function currentMute(ref: PointRef): boolean | undefined {
	const [first] = pointSelectors(ref);
	return parseBool(matrix.get(`${first}.Mute`));
}

type PointMuteSettings = PointSettings & {
	mode?: "toggle" | "mute" | "unmute";
};
