# SQ5

A virtual **Allen & Heath SQ-5** mixing desk in your browser. It looks and works like the real
surface, stays in sync with the desk over the network, and has a **practice mode** that needs no
hardware.

![SQ5 surface](docs/screenshot-processing.png)

| Routing | Meters |
| :---: | :---: |
| ![Routing](docs/screenshot-routing.png) | ![Meters](docs/screenshot-meters.png) |

Screenshots are from practice mode.

## What it does

- Faders, mutes, pans, sends, preamp gain and 48V, HPF, gate, EQ, compressor, mute groups, DCAs, scenes.
- Mirrors the desk: channel names, colours, layers A-F, soft keys and patching are read from the mixer.
- Works with local and stage box inputs.
- Practice mode: a simulated desk to learn on or try things safely.
- Runs on a PC and can be opened from any tablet or phone on the same network, including old iPads.

## Tested with

- **Allen & Heath SQ-5**, firmware **1.6.0**, with a stage box on SLink.

SQ-6 and SQ-7 use the same protocol but are **untested**. Other firmware versions may not work.

## Install on Windows

1. Download `SQ5-Setup-x.y.z.exe` from [Releases](../../releases/latest) and run it.
2. The installer offers **Start SQ5 when I sign in to Windows** and a firewall rule so tablets can connect.
3. SQ5 runs in the system tray. Double-click the tray icon to open it; right-click for options
   (tablet address, start with Windows, quit).

The installer is not code-signed, so Windows SmartScreen may warn: choose *More info > Run anyway*.

## Connect to your desk

Open **Setup > Connection** on the SQ5 screen, type the mixer's IP address (or press **Find**) and
connect. Choose **Dummy** instead to practise without a desk.

## Use it on an iPad or tablet

1. On the PC, right-click the tray icon. It shows the address, for example `http://192.168.1.20:8051/`.
2. Open that address in Safari on the iPad (same network as the PC).
3. Tap **Share > Add to Home Screen**. You get an **SQ5** icon that opens full screen.

On a PC, Chrome and Edge offer **Install SQ5** in the address bar when opened at `http://localhost:8051/`.

## Run from source (Linux, macOS, Windows)

```sh
pip install .
python -m sqsurface --dummy               # practice mode
python -m sqsurface --host 192.168.1.50   # real desk
```

Then open <http://127.0.0.1:8051/>. Add `--listen 0.0.0.0` to allow tablets. Needs Python 3.11+.
For the tray icon: `pip install ".[tray]"` then `python -m sqsurface.tray`.

## Build the Windows installer yourself

Install Python 3.11+ and [Inno Setup 6](https://jrsoftware.org/isdl.php), then:

```powershell
powershell -ExecutionPolicy Bypass -File packaging\windows\build.ps1
```

The installer lands in `dist\`. GitHub builds it automatically for every `v*` tag.

## Good to know

- **Every control acts on the live desk immediately.** Try it off-air first.
- There is **no password**. Anyone on your network who can reach the PC can move your faders. Use a trusted network only.
- Level meters only move in practice mode; the desk's meter data is not decoded yet.
- Not everything is covered. See [docs/TECHNICAL.md](docs/TECHNICAL.md) for the full list, the network ports and protocol notes.

## Credits and disclaimer

Unofficial. Not affiliated with or endorsed by Allen & Heath. "Allen & Heath" and "SQ" are
trademarks of their owner. The control protocol was reverse-engineered by the community; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). It may stop working after a firmware update.

Licensed under the [GPL-3.0](LICENSE).
