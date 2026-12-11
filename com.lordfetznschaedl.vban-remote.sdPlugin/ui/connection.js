// Shared "Connection" section of all property inspectors. Values are stored in the plugin's global settings.
(function () {
	const container = document.getElementById("connection");
	if (!container) return;
	container.innerHTML = `
		<sdpi-item label="Host">
			<sdpi-textfield setting="host" global placeholder="127.0.0.1" default="127.0.0.1"></sdpi-textfield>
		</sdpi-item>
		<sdpi-item label="Port">
			<sdpi-textfield setting="port" global placeholder="6980" default="6980" pattern="\\d{1,5}"></sdpi-textfield>
		</sdpi-item>
		<sdpi-item label="Stream Name">
			<sdpi-textfield setting="streamName" global placeholder="Command1" default="Command1" maxlength="16"></sdpi-textfield>
		</sdpi-item>
		<sdpi-item label="Poll (ms)">
			<sdpi-textfield setting="pollInterval" global placeholder="15000" default="15000" pattern="[0-9]*"></sdpi-textfield>
		</sdpi-item>
		<sdpi-item label="Test">
			<sdpi-button id="test-connection" value="Test connection"></sdpi-button>
		</sdpi-item>
		<div class="hint" id="test-result"></div>`;

	const client = window.SDPIComponents && window.SDPIComponents.streamDeckClient;
	const result = document.getElementById("test-result");
	document.getElementById("test-connection").addEventListener("click", () => {
		result.textContent = "Testing...";
		result.className = "hint";
		client.send("sendToPlugin", { event: "testConnection" });
	});
	client.sendToPropertyInspector.subscribe((ev) => {
		const payload = (ev && ev.payload) || ev;
		if (!payload || payload.event !== "testResult") return;
		result.textContent = payload.text;
		result.className = "hint " + (payload.ok ? "ok" : "error");
	});
})();
