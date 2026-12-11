import {
	action,
	SingletonAction,
	type DialAction,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type WillAppearEvent,
	type WillDisappearEvent
} from "@elgato/streamdeck";

import { matrix } from "../matrix/client";
import { normalizeKey, parseBool } from "../matrix/script";

/** Slot properties requested to determine the status. */
const PROPERTIES = ["RunningStatus", "Online", "Device"];

type Instance = {
	action: DialAction<DeviceStatusSettings> | KeyAction<DeviceStatusSettings>;
	settings: DeviceStatusSettings;
	slot: string | undefined;
	unsubscribe: () => void;
};

/**
 * Shows whether the device of a Matrix slot is available (e.g. a headset that was switched on
 * after Matrix started is shown as unavailable).
 *
 * State 0 = device running / available, state 1 = unavailable or unknown.
 * Pressing the key requests the status immediately.
 */
@action({ UUID: "com.lordfetznschaedl.vban-remote.device-status" })
export class DeviceStatus extends SingletonAction<DeviceStatusSettings> {
	readonly #instances = new Map<string, Instance>();

	constructor() {
		super();
		matrix.on("value", (assignment) => {
			for (const instance of this.#instances.values()) {
				if (instance.slot && assignment.key.startsWith(normalizeKey(`Slot(${instance.slot}).`))) {
					void this.#render(instance);
				}
			}
		});
	}

	override onWillAppear(ev: WillAppearEvent<DeviceStatusSettings>): Promise<void> {
		// Only keys are declared in the manifest.
		if (ev.action.isNeoInfobar()) {
			return Promise.resolve();
		}
		return this.#render(this.#track(ev.action, ev.payload.settings));
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<DeviceStatusSettings>): Promise<void> {
		if (ev.action.isNeoInfobar()) {
			return Promise.resolve();
		}
		return this.#render(this.#track(ev.action, ev.payload.settings));
	}

	override onWillDisappear(ev: WillDisappearEvent<DeviceStatusSettings>): void {
		this.#instances.get(ev.action.id)?.unsubscribe();
		this.#instances.delete(ev.action.id);
	}

	override async onKeyDown(ev: KeyDownEvent<DeviceStatusSettings>): Promise<void> {
		const slot = normalizeStatusSlot(ev.payload.settings.slot);
		if (!slot) {
			await ev.action.showAlert();
			return;
		}
		matrix.request(PROPERTIES.map((p) => `Slot(${slot}).${p}`));
	}

	#track(action: Instance["action"], settings: DeviceStatusSettings): Instance {
		this.#instances.get(action.id)?.unsubscribe();
		const slot = normalizeStatusSlot(settings.slot);
		const instance: Instance = {
			action,
			settings,
			slot,
			unsubscribe: slot ? matrix.subscribe(PROPERTIES.map((p) => `Slot(${slot}).${p}`)) : () => {}
		};
		this.#instances.set(action.id, instance);
		return instance;
	}

	async #render({ action, settings, slot }: Instance): Promise<void> {
		if (!action.isKey()) {
			return;
		}
		if (!slot) {
			await action.setState(1);
			await action.setTitle("No slot");
			return;
		}

		// WIN / ASIO slots report RunningStatus, virtual slots (VAIO, VASIO, VBAN) report Online.
		const available = parseBool(matrix.get(`Slot(${slot}).RunningStatus`)) ?? parseBool(matrix.get(`Slot(${slot}).Online`));
		await action.setState(available ? 0 : 1);

		const title = settings.title ?? "device";
		if (title === "none") {
			await action.setTitle("");
			return;
		}
		const label = title === "slot" ? slot : shortDeviceName(matrix.getByPrefix(`Slot(${slot}).Device`)) || slot;
		const status = available === undefined ? "?" : available ? "" : "OFFLINE";
		await action.setTitle(status ? `${label}\n${status}` : label);
	}
}

/**
 * Upper-cases a slot ID. Unlike routing points, `.IN` / `.OUT` is kept: WIN slots are addressed
 * as `Slot(WIN1.IN)` / `Slot(WIN1.OUT)`.
 */
function normalizeStatusSlot(slot: string | undefined): string | undefined {
	const s = (slot ?? "").trim().toUpperCase();
	return s || undefined;
}

/**
 * Shortens a Windows device name for the key, e.g. `Lautsprecher (Game-Audeze Maxwell)` -> `Game-Audeze Maxwell`.
 */
function shortDeviceName(name: string | undefined): string {
	if (!name) {
		return "";
	}
	const inner = /\(([^()]+)\)\s*$/.exec(name);
	return (inner ? inner[1] : name).trim();
}

type DeviceStatusSettings = {
	slot?: string;
	title?: "device" | "slot" | "none";
};
