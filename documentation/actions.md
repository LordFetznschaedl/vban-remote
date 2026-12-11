# Actions

## Routing points

**Point Mute** and **Point Gain** work on routing points of the Matrix grid, defined by:

| Setting     | Description                                                                                 |
|-------------|---------------------------------------------------------------------------------------------|
| Input Slot  | Slot unique identifier (SUID) of the input, e.g. `VAIO1`, `WIN1`, `ASIO128`, `VASIO8`, `VBAN1`. |
| Input Ch.   | Input channel, 1-based.                                                                     |
| Output Slot | SUID of the output.                                                                         |
| Output Ch.  | Output channel, 1-based.                                                                    |
| Linked Ch.  | Number of linked channels. With `2` (stereo) the points `IN[i]→OUT[j]` and `IN[i+1]→OUT[j+1]` are controlled together. |

SUIDs are case-insensitive. A trailing `.IN` / `.OUT` (e.g. `WIN1.IN`) is removed, the plugin
adds it itself: `Point(WIN1.IN[1],VAIO5.OUT[1])`.

The displayed state is taken from the **first** point. It is requested (`= ?`) when the key appears
or its settings change, and then every *Poll (ms)* (default 15 s, see
[setup](setup.md#2-configure-the-plugin)) while the key is visible. All visible keys are polled
together in one packet; nothing is polled when no Point Mute / Point Gain key is visible.
Changes made directly in Matrix (or via MIDI / other remotes) therefore show up within one poll
interval. Without replies from Matrix the key shows the last value it sent.

After a **Send Command** or **Preset Patch** key is pressed, the state of all visible keys
(including Device Status) is requested once more about 1 second later, so the result of e.g.
`Command.Restart` or a recalled preset shows up without waiting for the next poll.

### Point Mute (Keypad)

| Mode   | Behavior                                    |
|--------|---------------------------------------------|
| Toggle | Mutes when unmuted and vice versa.          |
| Mute   | Always sends `Mute = 1`.                    |
| Unmute | Always sends `Mute = 0`.                    |

State 0 (speaker) = point active, state 1 (speaker with ✕) = point muted.

### Point Gain (Keypad and Dial)

Keypad modes:

| Key Mode | Behavior                                                        |
|----------|-----------------------------------------------------------------|
| Set      | Sets the gain to *Gain A*.                                      |
| Toggle   | Switches between *Gain A* and *Gain B*.                         |
| Up       | Increases the gain by *Step*.                                   |
| Down     | Decreases the gain by *Step*.                                   |

Dial (Stream Deck +): rotate changes the gain by *Step* per tick, press or tap toggles mute.
The touch display shows the gain, mute state and a level bar.

The gain range is -60 dB … +12 dB. Values at or below -60 dB are sent as `-inf`.
*Show Value* displays the current gain as key title, *Dial Label* sets the title on the touch display.

## Preset Patch (Keypad)

Sends `PresetPatch[index].<Operation>;` with the operations `Apply`, `Unapply`, `Recall`, `Select`,
or *Toggle* (alternates `Apply` / `Unapply`, state 1 = applied; the state is tracked by the plugin).
Use the preset number as shown in Matrix.

## Device Status (Keypad)

Shows whether the audio device of a Matrix slot is available, e.g. a headset that was switched on
after Matrix started and is shown as unavailable in Matrix.

| Setting | Description                                                                                   |
|---------|-----------------------------------------------------------------------------------------------|
| Slot    | Slot ID. Windows device slots include the direction: `WIN1.IN` (recording), `WIN1.OUT` (playback). Other examples: `VAIO1`, `VASIO8`. |
| Title   | *Device name* (e.g. `Game-Audeze Maxwell`, taken from the text in parentheses of the Windows name), *Slot ID* or *None*. |

State 0 (heart) = device running, state 1 (broken heart) = unavailable; the title then shows `OFFLINE`,
or `?` when Matrix did not answer.

The plugin requests `Slot(<slot>).RunningStatus`, `Online` and `Device`. Windows / ASIO slots report
`RunningStatus` (1 = running, 0 = not running or no device), virtual slots (VAIO) report `Online`
instead. The status is refreshed with the poll interval; pressing the key refreshes it immediately.

## Send Command (Keypad)

Sends one of the predefined commands (`Command.Restart`, `Command.Show = 1`, `Command.Show = 0`, `Command.Save`,
`Command.SaveGrid`, `Undo`, `Redo`, `Command.ResetGrid`, `Command.Shutdown`) or a **custom script**.
A custom script may contain several statements separated by `;` or new lines, for example:

```
Point(VAIO1.IN[1],VAIO5.OUT[1]).dBGain = -6.0;
Point(VAIO1.IN[2],VAIO5.OUT[2]).dBGain = -6.0;
Output(VAIO5.OUT[1]).Name = "Stream L";
```

See [VBAN & Matrix request reference](vban-protocol.md) for the available statements.

The key image follows the selected command (Elgato Icons, files in `imgs/actions/command/`):

| Command              | Image (icon)               |
|----------------------|----------------------------|
| Custom script        | `key.svg` (terminal)       |
| `Command.Restart`    | `restart.svg` (refresh)    |
| `Command.Show = 1`   | `show.svg` (view)          |
| `Command.Show = 0`   | `hide.svg` (view-off)      |
| `Command.Save`       | `save.svg` (save)          |
| `Command.SaveGrid`   | `save-grid.svg` (photo-grid) |
| `Command.ResetGrid`  | `reset-grid.svg` (reset)   |
| `Undo`               | `undo.svg` (undo)          |
| `Redo`               | `redo.svg` (redo)          |
| `Command.Shutdown`   | `shutdown.svg` (power)     |

To add an image for another command, add the SVG to `imgs/actions/command/` and an entry to
`COMMAND_IMAGES` in `src/actions/send-command.ts`.
