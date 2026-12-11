import {
	action,
	SingletonAction,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type WillAppearEvent,
} from "@elgato/streamdeck";

import { matrix } from "../matrix/client";
import { toStatements } from "../matrix/script";

/**
 * Key images for the predefined commands (files in `imgs/actions/command/`).
 * Commands without an entry (e.g. a custom script) use the default image from the manifest.
 */
const COMMAND_IMAGES: Record<string, string> = {
	"Command.Restart": "restart",
	"Command.Show = 1": "show",
	"Command.Show = 0": "hide",
	"Command.Save": "save",
	"Command.SaveGrid": "save-grid",
	Undo: "undo",
	Redo: "redo",
	"Command.ResetGrid": "reset-grid",
	"Command.Shutdown": "shutdown",
};

/**
 * Sends a predefined Matrix command or a free request script (one or more `;` separated statements).
 */
@action({ UUID: "com.lordfetznschaedl.vban-remote.send-command" })
export class SendCommand extends SingletonAction<SendCommandSettings> {
	override async onWillAppear(ev: WillAppearEvent<SendCommandSettings>): Promise<void> {
		if (ev.action.isKey()) {
			await updateImage(ev.action, ev.payload.settings);
		}
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SendCommandSettings>): Promise<void> {
		if (ev.action.isKey()) {
			await updateImage(ev.action, ev.payload.settings);
		}
	}

	override async onKeyDown(ev: KeyDownEvent<SendCommandSettings>): Promise<void> {
		const { script = "" } = ev.payload.settings;
		let { command = "custom" } = ev.payload.settings;
		// Matrix only shows its window with an explicit value; upgrade settings saved by older versions.
		if (command === "Command.Show") {
			command = "Command.Show = 1";
			await ev.action.setSettings({ ...ev.payload.settings, command });
		}
		const statements = toStatements(command === "custom" ? script : command);
		if (statements.length === 0) {
			await ev.action.showAlert();
			return;
		}
		matrix.send(statements);
		// Commands like Command.Restart or a preset change the state shown by other keys.
		matrix.refreshSoon();
		await ev.action.showOk();
	}
}

/**
 * Shows the image of the selected command, or the default image for custom scripts.
 */
async function updateImage(action: KeyAction<SendCommandSettings>, settings: SendCommandSettings): Promise<void> {
	// Settings saved by older versions used "Command.Show" for showing the window.
	const command = settings.command === "Command.Show" ? "Command.Show = 1" : settings.command;
	const image = command ? COMMAND_IMAGES[command] : undefined;
	await action.setImage(image ? `imgs/actions/command/${image}.svg` : undefined);
}

type SendCommandSettings = {
	command?: string;
	script?: string;
};
