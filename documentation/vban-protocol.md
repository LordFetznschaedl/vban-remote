# VBAN & Matrix request reference

Sources: *VBAN Protocol Specification* (rev. 13) and *VB-Audio Matrix User Manual* (x.0.2.9).

## VBAN-TEXT packet

UDP datagram = 28 byte header + UTF-8 text, max. 1436 bytes in total.

| Offset | Size | Field        | Value used by VBAN-Remote                                   |
|--------|------|--------------|-------------------------------------------------------------|
| 0      | 4    | magic        | `VBAN`                                                      |
| 4      | 1    | format_SR    | `0x52` = sub protocol TEXT (`0x40`) \| bps index 18 (256000 bps) |
| 5      | 1    | format_nbs   | `0`                                                         |
| 6      | 1    | format_nbc   | `0` (sub text channel)                                      |
| 7      | 1    | format_bit   | `0x10` = UTF-8                                              |
| 8      | 16   | stream name  | e.g. `Command1`, zero padded                                |
| 24     | 4    | frame        | uint32 LE, incremented per packet                           |
| 28     | n    | text         | request script                                              |

Implementation: [`src/vban/packet.ts`](../src/vban/packet.ts).
Several statements are sent in one packet, separated by new lines. Scripts larger than one packet
are split at statement boundaries.

## Replies

Statements with a question tag request the current value, e.g.

```
Point(ASIO64A.IN[1],ASIO64A.OUT[1]).dBGain = ?;
```

Matrix answers to the address/port the request was sent from. Observed with Matrix Coconut
2.0.2.6, the reply is **not** a VBAN-TEXT packet but a VBAN **SERVICE** packet:

| Field      | Value                                            |
|------------|--------------------------------------------------|
| format_SR  | `0x60` (sub protocol SERVICE)                    |
| format_nbs | `0x80` (service function: reply bit)             |
| format_nbc | `2` (service type, not listed in the VBAN spec)  |
| format_bit | `0`                                              |
| stream     | `Request Reply`                                  |
| payload    | UTF-8 text, e.g. `Point(ASIO64A.IN[1],ASIO64A.OUT[1]).dBGain = -6;` |

Several requests in one packet are answered in one reply, statements separated by `;`.
A statement Matrix cannot parse is answered with `<path> = Err;`; the plugin logs it as a warning.

The plugin sends from one UDP socket bound to an ephemeral local port and listens for replies on
that socket ([`src/vban/matrix-client.ts`](../src/vban/matrix-client.ts)). Replies are parsed as
`path = value;` assignments; paths are compared without whitespace and case-insensitive.

Observed slot replies (Matrix Coconut 2.0.2.6):

```
Slot(WIN1.OUT).RunningStatus = 1;                              // 0 when not running / no device
Slot(WIN1.OUT).Online = -;                                     // "-" = not applicable to this slot
Slot(WIN1.OUT).Device.WDM = "Lautsprecher (Game-Audeze Maxwell)";  // reply path has the driver type appended
Slot(WIN1.OUT).Info = "In:0, Out:2, MaxIn:0, MaxOut:8";
Slot(VAIO1).Online = 1;                                        // RunningStatus / Device = Err for VAIO
Slot(WIN1).RunningStatus =  Err;                               // WIN slots need .IN / .OUT
```

## Whitespace in selectors

The manual writes selectors with a space after the comma, but Matrix rejects them:

```
Point(VAIO1.IN[1], VAIO1.OUT[1]).Mute = ?;   ->  Point(VAIO1.IN[1], =  Err;
Point(VAIO1.IN[1],VAIO1.OUT[1]).Mute = ?;    ->  Point(VAIO1.IN[1],VAIO1.OUT[1]).Mute = 0;
```

The plugin therefore builds selectors without spaces and removes whitespace after `,` and `:`
(outside quoted strings) in custom scripts of the *Send Command* action.

## Matrix statements (selection)

`SUID` = slot unique identifier (e.g. `ASIO128`, `VAIO1`, `WIN1`, `VBAN1`), indices are 1-based.
The list below follows the manual's spelling; write selectors without spaces (see above).

```
Point(SUID.IN[i], SUID.OUT[j]).dBGain = -6.0;          // also = -inf
Point(SUID.IN[i1..i2], SUID.OUT[j1..j2]).dBGain = -6.0;
Point(SUID.IN[i], SUID.OUT[j]).Mute = 1;
Point(SUID.IN[i], SUID.OUT[j]).Phase = 1;
Point(SUID.IN[i], SUID.OUT[j]).Remove;
Output(SUID.OUT[j]).Name = "MyName";
Input(SUID.IN[i]).Name = "MyName";
Zone(SUID.IN[i], SUID.OUT[j]: SUID.IN[k], SUID.OUT[l]).Mute = 1;
Slot(SUID).Online = 1;
Slot(SUID).Master = 1;
Slot(SUID.OUT).Delay.Enable = 1;
Slot(SUID.OUT).Delay.ms = 20;
PresetPatch[i].Apply;   PresetPatch[i].Unapply;   PresetPatch[i].Recall;   PresetPatch[i].Select;
Command.Restart   Command.Show = 1 (show) / 0 (hide)   Command.Save   Command.Load   Command.SaveGrid   Command.LoadGrid
Command.Reset     Command.ResetGrid   Command.Shutdown   Undo   Redo
vban.Enable = 1;   vban.instream[i].on = 1;   vban.outstream[i].on = 1;   ...
```

Requests (`= ?`):

```
Point(...).dBGain = ?;   Point(...).Mute = ?;   Point(...).Phase = ?;
Input(SUID.IN[i]).Name = ?;   Output(SUID.OUT[j]).Name = ?;
Input(SUID.IN[i1..i2]).Level = ?;   Output(SUID.OUT[j1..j2]).Level = ?;   // dB, min -100
Slot(SUID).Online = ?;   Slot(SUID).Master = ?;   Slot(SUID).Device = ?;   Slot(SUID).Info = ?;
Slot(SUID).RunningStatus = ?;
Command.Version = ?;   Command.Load = ?;   Command.Engine = ?;   Command.Master = ?;
```

The Matrix LOG / CLI window accepts the same statements and is useful to try out syntax.
