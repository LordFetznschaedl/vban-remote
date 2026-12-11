import {
	SingletonAction,
	type DialAction,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type WillAppearEvent,
	type WillDisappearEvent
} from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { matrix } from "../matrix/client";
import { normalizeKey, pointRefFromSettings, pointSelectors, type PointRef, type PointSettings } from "../matrix/script";

type Instance<T extends JsonObject> = {
	action: DialAction<T> | KeyAction<T>;
	settings: T;
	ref: PointRef | undefined;
	unsubscribe: () => void;
};

/**
 * Base class for actions bound to one or more routing points of the Matrix grid.
 *
 * Keeps track of visible instances, requests their state when they appear (or their settings
 * change), registers them for polling and redraws them whenever a new value is known.
 */
export abstract class PointAction<T extends PointSettings & JsonObject> extends SingletonAction<T> {
	protected readonly instances = new Map<string, Instance<T>>();

	constructor() {
		super();
		matrix.on("value", (assignment) => {
			for (const instance of this.instances.values()) {
				if (instance.ref && this.watchedPaths(instance.ref).some((p) => normalizeKey(p) === assignment.key)) {
					void this.render(instance.action, instance.settings, instance.ref);
				}
			}
		});
	}

	/**
	 * Parameter properties (e.g. `Mute`, `dBGain`) whose state is displayed by the action.
	 */
	protected abstract readonly properties: string[];

	/**
	 * Draws the action from the cached Matrix state.
	 */
	protected abstract render(action: DialAction<T> | KeyAction<T>, settings: T, ref: PointRef | undefined): Promise<void>;

	/**
	 * Paths of the first point that are requested / polled to display the state.
	 */
	protected watchedPaths(ref: PointRef): string[] {
		const [first] = pointSelectors(ref);
		return this.properties.map((p) => `${first}.${p}`);
	}

	override onWillAppear(ev: WillAppearEvent<T>): Promise<void> {
		// Only keys and dials are declared in the manifest.
		if (ev.action.isNeoInfobar()) {
			return Promise.resolve();
		}
		this.track(ev.action, ev.payload.settings);
		return this.render(ev.action, ev.payload.settings, this.instances.get(ev.action.id)?.ref);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): Promise<void> {
		if (ev.action.isNeoInfobar()) {
			return Promise.resolve();
		}
		this.track(ev.action, ev.payload.settings);
		return this.render(ev.action, ev.payload.settings, this.instances.get(ev.action.id)?.ref);
	}

	override onWillDisappear(ev: WillDisappearEvent<T>): void {
		this.instances.get(ev.action.id)?.unsubscribe();
		this.instances.delete(ev.action.id);
	}

	/**
	 * Returns the tracked instance of an action, with up-to-date settings.
	 */
	protected instance(action: DialAction<T> | KeyAction<T>, settings: T): Instance<T> {
		return this.instances.get(action.id) ?? this.track(action, settings);
	}

	private track(action: DialAction<T> | KeyAction<T>, settings: T): Instance<T> {
		this.instances.get(action.id)?.unsubscribe();
		const ref = pointRefFromSettings(settings);
		const instance: Instance<T> = {
			action,
			settings,
			ref,
			unsubscribe: ref ? matrix.subscribe(this.watchedPaths(ref)) : () => {}
		};
		this.instances.set(action.id, instance);
		return instance;
	}
}
