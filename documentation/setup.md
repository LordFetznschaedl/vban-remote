# Setup

## 1. Configure VB-Audio Matrix

VBAN-Remote sends VBAN-TEXT requests to the **incoming command stream** of VB-Audio Matrix.

1. Open the VBAN configuration dialog in Matrix (click the VBAN icon).
2. Switch the VBAN service **ON**.
3. Enable the incoming **VBAN-TEXT / Command** stream (default name `Command1`):
   - **Stream name** must match the *Stream Name* in the plugin (default `Command1`).
   - **IP address** must be the IP address of the computer running Stream Deck. Use `127.0.0.1` when Stream Deck and Matrix run on the same PC.
   - **Port** is the VBAN port of Matrix (default `6980`).
4. Allow VB-Audio Matrix in the Windows firewall if Stream Deck runs on another computer.

> Matrix only executes text requests from an enabled command stream whose name (and IP) match.
> If nothing happens when pressing a key, check this stream first.

## 2. Configure the plugin

Every action of VBAN-Remote shows a **Connection (all actions)** section in its property inspector.
These values are stored in the plugin's global settings and are shared by all actions.

| Setting     | Default     | Description                                                                         |
|-------------|-------------|-------------------------------------------------------------------------------------|
| Host        | `127.0.0.1` | Host name or IP of the PC running VB-Audio Matrix.                                  |
| Port        | `6980`      | UDP port Matrix listens on for VBAN.                                                |
| Stream Name | `Command1`  | Name of the incoming VBAN-TEXT stream in Matrix (max. 16 characters).               |
| Poll (ms)   | `15000`     | Interval used to request the current state of visible Point Mute / Point Gain keys. `0` disables polling, minimum otherwise 1000. |

Use **Test connection** to send `Command.Version = ?;`. A successful test shows the Matrix version,
which means requests are executed and replies reach the plugin.

## 3. Install / develop

```bash
npm install
npm run build                                   # builds com.lordfetznschaedl.vban-remote.sdPlugin/bin/plugin.js
npx streamdeck link com.lordfetznschaedl.vban-remote.sdPlugin   # once, registers the plugin with Stream Deck
npm run watch                                   # rebuild + restart the plugin on changes
```

Logs are written to `com.lordfetznschaedl.vban-remote.sdPlugin/logs`. Set the log level in
`src/plugin.ts` to `"debug"` to log every VBAN-TEXT packet sent and received.

Requirements: Stream Deck 7.1 or later, Node.js 24 (bundled with Stream Deck), `@elgato/streamdeck` v3.

## 4. Release

```bash
npm run build
npx streamdeck validate com.lordfetznschaedl.vban-remote.sdPlugin
npx streamdeck pack -f com.lordfetznschaedl.vban-remote.sdPlugin   # creates com.lordfetznschaedl.vban-remote.streamDeckPlugin
```

- Use the project's CLI (`npx streamdeck`, 1.6 or later); older global CLIs don't package DRM-ready plugins.
- The manifest uses `"SDKVersion": 3`, which enables DRM protection when the package is uploaded to Maker Console.
  With DRM the manifest must not be read at runtime and shipped files must not be modified.
- Remove `Nodejs.Debug` from the manifest before packing (only `"enabled"`, `"break"` or Node.js arguments are valid).
  Add `"Debug": "enabled"` locally to attach the VS Code debugger (`.vscode/launch.json`).
