import streamDeck from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { DeviceStatus } from "./actions/device-status";
import { PointGain } from "./actions/point-gain";
import { PointMute } from "./actions/point-mute";
import { PresetPatch } from "./actions/preset-patch";
import { SendCommand } from "./actions/send-command";
import { matrix } from "./matrix/client";

streamDeck.logger.setLevel("info");

// Connection settings (host, port, stream name, poll interval) are stored in the global settings,
// they can be edited from the property inspector of every action.
streamDeck.settings.onDidReceiveGlobalSettings((ev) => matrix.configure(ev.settings));

// "Test connection" button of the property inspector.
streamDeck.ui.onSendToPlugin<{ event?: string }>(async (ev) => {
	if (ev.payload?.event !== "testConnection") {
		return;
	}
	const { host, port, streamName } = matrix.settings;
	const version = await matrix.probe();
	const message: JsonObject = version
		? { event: "testResult", ok: true, text: `Connected: ${version}` }
		: { event: "testResult", ok: false, text: `No reply from ${host}:${port} (stream "${streamName}")` };
	await streamDeck.ui.sendToPropertyInspector(message);
});

streamDeck.actions.registerAction(new PointMute());
streamDeck.actions.registerAction(new PointGain());
streamDeck.actions.registerAction(new PresetPatch());
streamDeck.actions.registerAction(new SendCommand());
streamDeck.actions.registerAction(new DeviceStatus());

await streamDeck.connect();
matrix.configure(await streamDeck.settings.getGlobalSettings());
