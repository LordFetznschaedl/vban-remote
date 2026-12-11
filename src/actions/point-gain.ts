import {
	action,
	type DialAction,
	type DialDownEvent,
	type DialRotateEvent,
	type KeyAction,
	type KeyDownEvent,
	type TouchTapEvent
} from "@elgato/streamdeck";

import { matrix } from "../matrix/client";
import {
	clampGain,
	displayGain,
	formatGain,
	MAX_GAIN_DB,
	MIN_GAIN_DB,
	parseBool,
	parseGain,
	pointSelectors,
	type PointRef,
	type PointSettings
} from "../matrix/script";
import { PointAction } from "./point-action";

/**
 * Controls the gain of one or more routing points.
 *
 * Keypad: set a gain, toggle between two gains, or step the gain up / down.
 * Encoder: rotate to change the gain, press or tap to toggle mute.
 */
@action({ UUID: "com.lordfetznschaedl.vban-remote.point-gain" })
export class PointGain extends PointAction<PointGainSettings> {
	protected readonly properties = ["dBGain", "Mute"];

	override async onKeyDown(ev: KeyDownEvent<PointGainSettings>): Promise<void> {
		const { settings } = ev.payload;
		const { ref } = this.instance(ev.action, settings);
		if (!ref) {
			await ev.action.showAlert();
			return;
		}

		const gainA = toNumber(settings.gain, 0);
		const gainB = toNumber(settings.gainB, MIN_GAIN_DB);
		const step = Math.abs(toNumber(settings.step, 1));
		const current = currentGain(ref);

		let target: number;
		switch (settings.keyMode ?? "set") {
			case "toggle":
				target = current !== undefined && Math.abs(normalize(current) - normalize(gainA)) < 0.05 ? gainB : gainA;
				break;
			case "up":
				target = stepGain(current, step);
				break;
			case "down":
				target = stepGain(current, -step);
				break;
			default:
				target = gainA;
		}

		this.setGain(ref, target);
		await this.render(ev.action, settings, ref);
	}

	override async onDialRotate(ev: DialRotateEvent<PointGainSettings>): Promise<void> {
		const { settings } = ev.payload;
		const { ref } = this.instance(ev.action, settings);
		if (!ref) {
			await ev.action.showAlert();
			return;
		}
		const step = Math.abs(toNumber(settings.step, 1)) || 1;
		this.setGain(ref, stepGain(currentGain(ref), ev.payload.ticks * step));
		await this.render(ev.action, settings, ref);
	}

	override onDialDown(ev: DialDownEvent<PointGainSettings>): Promise<void> {
		return this.toggleMute(ev.action, ev.payload.settings);
	}

	override onTouchTap(ev: TouchTapEvent<PointGainSettings>): Promise<void> {
		return this.toggleMute(ev.action, ev.payload.settings);
	}

	protected override async render(action: DialAction<PointGainSettings> | KeyAction<PointGainSettings>, settings: PointGainSettings, ref: PointRef | undefined): Promise<void> {
		const gain = ref ? currentGain(ref) : undefined;
		const muted = ref ? currentMute(ref) : undefined;
		const value = gain === undefined ? "?" : `${displayGain(gain)} dB`;

		if (action.isDial()) {
			const span = MAX_GAIN_DB - MIN_GAIN_DB;
			const indicator = gain === undefined || !Number.isFinite(gain) ? 0 : Math.round(((clampGain(gain) - MIN_GAIN_DB) / span) * 100);
			await action.setFeedback({
				title: settings.label || (ref ? `${ref.inSlot}.${ref.inChannel} > ${ref.outSlot}.${ref.outChannel}` : "Not configured"),
				value: muted ? `MUTED (${value})` : value,
				indicator: { value: indicator, opacity: muted ? 0.4 : 1 }
			});
		} else if (action.isKey() && settings.showValue !== false) {
			await action.setTitle(muted ? `${value}\nMUTED` : value);
		}
	}

	private async toggleMute(action: DialAction<PointGainSettings> | KeyAction<PointGainSettings>, settings: PointGainSettings): Promise<void> {
		const { ref } = this.instance(action, settings);
		if (!ref) {
			await action.showAlert();
			return;
		}
		const value = currentMute(ref) ? "0" : "1";
		const selectors = pointSelectors(ref);
		matrix.send(selectors.map((p) => `${p}.Mute = ${value};`));
		selectors.forEach((p) => matrix.set(`${p}.Mute`, value));
		await this.render(action, settings, ref);
	}

	private setGain(ref: PointRef, db: number): void {
		const value = formatGain(db);
		const selectors = pointSelectors(ref);
		matrix.send(selectors.map((p) => `${p}.dBGain = ${value};`));
		selectors.forEach((p) => matrix.set(`${p}.dBGain`, value));
	}
}

function currentGain(ref: PointRef): number | undefined {
	const [first] = pointSelectors(ref);
	return parseGain(matrix.get(`${first}.dBGain`));
}

function currentMute(ref: PointRef): boolean | undefined {
	const [first] = pointSelectors(ref);
	return parseBool(matrix.get(`${first}.Mute`));
}

/** Maps -inf and anything below the minimum to the minimum, for comparisons and steps. */
function normalize(db: number): number {
	return Number.isFinite(db) ? clampGain(db) : MIN_GAIN_DB;
}

function stepGain(current: number | undefined, delta: number): number {
	return clampGain(normalize(current ?? 0) + delta);
}

function toNumber(value: unknown, fallback: number): number {
	if (typeof value === "string" && value.trim().toLowerCase() === "-inf") {
		return MIN_GAIN_DB;
	}
	const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
	return Number.isFinite(n) ? n : fallback;
}

type PointGainSettings = PointSettings & {
	keyMode?: "set" | "toggle" | "up" | "down";
	gain?: number | string;
	gainB?: number | string;
	step?: number | string;
	label?: string;
	showValue?: boolean;
};
