# SQ5: technical notes

Browser replica of an Allen & Heath **SQ-5** control surface. A small Python bridge speaks the
reverse-engineered **SQ-MixPad protocol** (TCP 51326) to the desk and a WebSocket to the browser.
Includes a **dummy desk** for practice without hardware.

> Unofficial. The protocol is reverse-engineered and may break on firmware updates. Every control
> acts on the live desk immediately. Try it off-air first. See `../THIRD_PARTY_NOTICES.md`.

## Run

```sh
python3 -m sqsurface --dummy              # practice against the simulated desk
python3 -m sqsurface --host 192.168.1.50  # real desk
python3 -m sqsurface                      # last used target; choose in Setup > Connection
```

Open <http://127.0.0.1:8051/>. Needs Python >= 3.11 and `aiohttp` (`pip install aiohttp`, or
`pip install -e .` for the `sqsurface` command).

| Option | Meaning |
| :--- | :--- |
| `--listen ADDR` | Web UI bind address. Default `127.0.0.1`. There is no authentication: use `0.0.0.0` only on a trusted LAN (e.g. to open the surface on a tablet). |
| `--port N` | Web UI port, default 8051. |
| `--dca-base N` | Wire id of DCA 1. Default `0x00`; try `0x37` if DCAs do not respond (the two references disagree). |
| `-v` | Debug logging. |

## Network

| Flow | Port | Notes |
| :--- | :--- | :--- |
| bridge -> desk | TCP 51326 | MixPad protocol. Keepalive every 1 s; the desk answers each with a ~97 kB state blob (~100 kB/s). |
| desk -> bridge | UDP, ephemeral | Meter stream to the port announced in the handshake, about 150 datagrams/s (6 frame types at 25 Hz). Unsolicited inbound UDP: a host firewall must allow it from the desk. |
| bridge -> broadcast | UDP 51320 | `SQ Find` discovery (Setup > Connection > Find). Same L2 segment only. |
| browser -> bridge | TCP 8051 | HTTP + WebSocket. Cross-origin WebSocket requests are refused. |

The desk does not ask for a password on 51326, so none is sent.

## Using the surface

- **Rotaries**: drag up/down or scroll. Shift = fine. **Faders**: drag or scroll.
- **Sel** selects the channel the processing rotaries, EQ block and screen act on.
- **Mix keys / FX keys**: sends on faders for that mix. Press again (or LR) to return.
- **CH to All Mix**: the mix master strips (layer E by default) become the selected channel's sends.
- **Copy / Paste / Reset**: click to arm (lights yellow), then press an **In** key (one block) or a
  **Sel** key (whole channel: HPF, gate, PEQ, comp, delay, trim, polarity).
- **Screen tiles**: click a value to give it to the touchscreen rotary (turns yellow), or drag it.
- **Setup**: Connection, Strip Assign (layers), Soft Keys, Talkback.
- **Utility**: protocol monitor (TX/RX frames, unmapped frames flagged, raw send).

Settings (last target, talkback) are saved to `~/.config/sqsurface/state.json` (Linux) or `%APPDATA%\SQ5\state.json` (Windows).

## Protocol coverage

| Function | Status |
| :--- | :--- |
| Fader, mute, pan (inputs, mixes, LR, FX returns 1-4) | Read + write. Hardware-confirmed upstream. |
| Sends to Mix 1-12 and FX 1-4 | Level and On/Off: read + write (On/Off confirmed on an SQ-5). Pre/Post is not mapped. LR assign: read; write by analogy, unverified. |
| Preamp gain, 48V | Read + write, following the input patch (local and stage box sockets; stage box command confirmed on an SQ-5). |
| Pad | Write; no read-back offset known, shows `--` until changed. |
| Trim, polarity, HPF (on/freq/slope), gate (all 6), delay | Read + write. |
| PEQ on, band gain and frequency | Read + write. |
| PEQ width and type | Write only (`--` until changed). Width scale is unverified (`wire / 8`). |
| Compressor on, ratio | Read + write. Threshold and make-up: write only (`--` until changed). |
| Insert on, PAFL | Write only (`--` until changed). |
| Mute groups 1-8 | Read + write. |
| DCA 1-8 fader, mute, name | Read (fader confirmed against a real SQ-5; mute byte inferred). Write addressing unconfirmed (`--dca-base`). |
| Scenes: list, select, recall, store, delete, rename | Yes. Recall = select, then GO. |
| Talkback on + setup | Send-only setup; on/off state is inferred from the desk's talk-key events. |
| Channel / mix / DCA name and LCD colour | Read + write (names 6 chars on write). |
| **Surface layers A-F (strip assign)** | **Read live from the desk.** Not writable: change it on the console. |
| Input / output patch | Read live from the desk (input source per channel; output table with slots 1-12 taken as the local XLR outputs, higher slots unmapped). Write is send-only. |
| Meters | Inputs 1-48 (level, gate and compressor gain reduction), Aux 1-12, LR, matrix 1-3 (post fader). Decoded on an SQ-5; see `Engine._on_meter`. Stereo inputs, FX returns and groups are not decoded. |
| SoftKey assignment | Read live from the desk. Decoded functions: Mute Group, Global Tap Tempo (display only), Unassigned; codes inferred from the factory layout. Other functions show their raw code. |
| Groups, FX send masters, FX returns 5-8, matrix strips | Shown on layers with fader/mute read; their parameter writes are unverified. |
| Pre Fade, Assign, Library, GEQ / Fader Flip, FX engines, send on/off and pre/post, DCA / mute-group membership, comp attack/release/knee, matrix, FX returns 5-8, stereo inputs beyond 3 strips, shows, SQ-Drive, AMM, tap tempo | Not in the protocol map. Keys are drawn but disabled. |

After a **scene recall** the desk does not broadcast changes: values are re-read from the next
state blob, and write-only values go back to `--`.

Values marked `--` on a real desk have defaults filled in by the dummy desk, so practice mode
shows more than a real connection will on first connect.

## Not taken from A&H documentation

Layout, legends, ranges and screen names follow the SQ-5 panel drawing (AP11089) and the SQ
Reference Guide V1.6. These parts are this app's own choices because the documents do not specify them:

- fader dB-to-travel curve (linear between the printed marks);
- the colour palette offered when you set a colour from the app;
- per-segment colours of the main meter; key LED colours for strip Mute / Sel / PAFL (taken from the SoftKey colour table).

## Layout of the code

```
sqsurface/protocol.py   framing + value codecs
sqsurface/params.py     strip registry and parameter table (frame bytes, blob offsets, ranges)
sqsurface/client.py     asyncio TCP/UDP transport, handshake, keepalive, discovery
sqsurface/engine.py     state, echo/blob guards, scenes, talkback, patching, reconnect
sqsurface/dummy.py      simulated desk speaking the same protocol
sqsurface/server.py     aiohttp HTTP + WebSocket hub, persistence
sqsurface/tray.py       system tray launcher (Windows build)
sqsurface/web/          core.js (state/link), surface.js (panel), screen.js (touchscreen), style.css,
                        main.js (entry), touch.js (touch views), legacy.js -> app.legacy.js (bundle for old browsers), manifest.json
tools/                  build_web.sh (rebuild app.legacy.js after any web change), make_icons.sh
packaging/windows/      PyInstaller spec, Inno Setup script, build.ps1
android/                Android app: WebView + the same Python package run with Chaquopy
```

To add a parameter: one line in `params.py` (`_params()`), then reference its key in the UI.
To find an unknown function: Utility > protocol monitor, operate the control on the desk, read the
`(unmapped)` frame.
