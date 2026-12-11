import { action, SingletonAction, type KeyDownEvent } from "@elgato/streamdeck";

import { matrix } from "../matrix/client";
import { toStatements } from "../matrix/script";

/**
 * Sends a predefined Matrix command or a free request script (one or more `;` separated statements).
 */
@action({ UUID: "com.lordfetznschaedl.vban-remote.send-command" })
export class SendCommand extends SingletonAction<SendCommandSettings> {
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

type SendCommandSettings = {
	command?: string;
	script?: string;
};
