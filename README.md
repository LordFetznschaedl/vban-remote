# VBAN-Remote

Elgato Stream Deck plugin to control [VB-Audio Matrix](https://vb-audio.com/Matrix/) over the network using the VBAN protocol (VBAN-TEXT).

## Features

- **Point Mute**: mute / unmute routing points (mono, stereo or multichannel), with live state.
- **Point Gain**: set, toggle or step the gain of routing points; Stream Deck + dials adjust gain and toggle mute.
- **Preset Patch**: apply / unapply / recall / select Matrix preset patches.
- **Device Status**: shows whether the audio device of a slot (e.g. a headset on `WIN1.OUT`) is available.
- **Send Command**: predefined Matrix commands or free request scripts.
- Configurable host, port (default `6980`), VBAN stream name and poll interval (default 15 s).

## Documentation

- [Setup](documentation/setup.md): Matrix VBAN configuration, plugin connection settings, build & development
- [Actions](documentation/actions.md): all actions and their settings
- [VBAN & Matrix request reference](documentation/vban-protocol.md): packet format and Matrix request syntax
- [Third-party notices](com.lordfetznschaedl.vban-remote.sdPlugin/THIRD_PARTY_NOTICES.md): licenses of bundled third-party material (Elgato Icons, Lucide)

## Project structure

```
src/
  plugin.ts               entry point, global settings, connection test
  actions/                Stream Deck actions
  matrix/                 Matrix script helpers, shared client instance
  vban/                   VBAN-TEXT packet encoding and UDP client
com.lordfetznschaedl.vban-remote.sdPlugin/
  manifest.json, imgs/, ui/ (property inspectors), bin/ (build output)
assets/icons/             SVG sources of the plugin category icon and marketplace image
assets/marketplace/       Marketplace thumbnail and gallery images (HTML sources, render.sh -> 1920x960 PNG)
documentation/
```
