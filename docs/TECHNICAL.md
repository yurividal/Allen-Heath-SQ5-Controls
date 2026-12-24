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
- **Setup**: Connection, Audio (PAFL, Talkback, SigGen), Surface (Strip Assign, Soft Controls, Surface Prefs).
- **Utility**: protocol monitor (TX/RX frames, unmapped frames flagged, raw send).

Settings (last target) are saved to `~/.config/sqsurface/state.json` (Linux) or `%APPDATA%\SQ5\state.json` (Windows).

## Protocol coverage

| Function | Status |
| :--- | :--- |
| Fader, mute, pan (inputs, mixes, LR, FX returns 1-4) | Read + write. Hardware-confirmed upstream. |
| Sends to Mix 1-12 and FX 1-4 | Level and On/Off: read + write (On/Off confirmed on an SQ-5). Pre/Post is not mapped. LR assign: read; write by analogy, unverified. |
| Preamp gain, 48V | Read + write, following the input patch (local and stage box sockets; stage box command confirmed on an SQ-5). |
| Pad | Write; no read-back offset known, shows `--` until changed. |
| Trim, polarity, HPF (on/freq/slope), gate (all 6), delay | Read + write. |
| PEQ on, band gain and frequency | Read + write. |
| PEQ width and type | Read + write. Width is a step 1..25 (1.5 to 1/9 octave); type codes differ for LF and HF. Read off an SQ-5. |
| Compressor | On, ratio, threshold, make-up, attack, release, soft knee, Peak/RMS, side chain filter, parallel path: read + write (read off an SQ-5; writes use the same registers the desk reports). Side chain source is not mapped. |
| Insert on, PAFL | Write only (`--` until changed). |
| Mute groups 1-8 | Read + write. |
| DCA 1-8 fader, mute, name | Read (fader confirmed against a real SQ-5; mute byte inferred). Write addressing unconfirmed (`--dca-base`). |
| Scenes: list, select, recall, store, delete, rename | Yes. Recall = select, then GO. Console-side store, rename and delete are followed for all 300 scenes; store, delete and rename from the app are limited to scenes 1-256 until confirmed above that. |
| Talkback, PAFL and signal generator setup | Read + write, incl. the per-mix assigns. Talk on/off is inferred from the desk's talk-key events. Talkback 48V write is by analogy with the channel preamp. |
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
sqsurface/web/          core.js (state/link), surface.js (panel), screen.js (touchscreen frame + Processing), pages_*.js (one module per screen key, laid out after the SQ Reference Guide V1.6; controls without protocol backing carry the red "not yet implemented" star), style.css,
                        main.js (entry), touch.js (touch views), legacy.js -> app.legacy.js (bundle for old browsers), manifest.json
tools/                  build_web.sh (rebuild app.legacy.js after any web change), make_icons.sh
packaging/windows/      PyInstaller spec, Inno Setup script, build.ps1
android/                Android app: WebView + the same Python package run with Chaquopy
```

To add a parameter: one line in `params.py` (`_params()`), then reference its key in the UI.
To find an unknown function: Utility > protocol monitor, operate the control on the desk, read the
`(unmapped)` frame.

## Captured from the desk

Read-only captures on an SQ-5 (fw 1.6.0) while the console was operated. Offsets are relative to the
336-byte channel block (`884 + addr*336`) unless stated. Frames are `f7 b0 cat reg ch mod lo hi`.

PEQ, compressor, scene notices, group membership and Setup > Audio below are in the code. Side chain
source, cue list, global filter and safes are not yet.

**PEQ** (cat 0x11, bands are 6 bytes from +124: gain u16, freq u16, width u8, shape u8)
- Width: +128 / +134 / +140 / +146, reg = band base + 2. Steps 1..25:
  1.5, 1.4, 1.3, 1.2, 1.1, 1.0, 0.95, 0.9, 0.85, 0.8, 3/4, 0.7, 2/3, 0.6, 0.55, 0.5, 0.45, 0.4, 1/3,
  0.3, 1/4, 0.2, 1/6, 0.13, 1/9 octave.
- Shape: LF +129 (reg 0x0f): 0 bell, 6 shelf, 11 HPF. HF +147 (reg 0x19): 0 bell, 7 shelf, 10 LPF.

**Compressor** (cat 0x13)
- Attack: reg 0x11, +244 u16. 30 us = 8801, 300 ms = 32633, logarithmic
  (`ms = 0.03 * 10000 ** ((w - 8801) / 23832)`; 20450 = 2.71 ms checked).
- Release: reg 0x12, +246 u16. 50 ms = 27996, 2 s = 37541, logarithmic (32913 = 334 ms checked).
- Soft knee: reg 0x13, +272. Peak/RMS: reg 0x0d, +301 (0 peak, 1 RMS).
- Side chain: source reg 0x2a (value = source channel addr, own addr = self keyed; +36..38 holds
  `addr 00 0d`, zero when self keyed). Filter freq reg 0x2b, +292 u16 (EQ frequency scale, 20 Hz to
  5 kHz). Filter type reg 0x2c, +294: 11 HPF, 8 BPF, 10 LPF. Filter in reg 0x2d, +295.
- Parallel path: on reg 0x2e, +300. Dry reg 0x2f, +298 u16. Wet reg 0x30, +296 u16 (fader scale).

**Scenes**
- Console store / rename: sub 0x08 frame `02 02 19 <id lo> <flags | id hi> 00 00` + 97376 bytes of
  scene content (flags 0x20 store, 0x60 rename; id repeated as u16 at body +4, name at body +20).
- Delete notice: `f7 02 02 1a <id lo> <0x20 | id hi> 00 00`.
- Cue list: state blob 90704, 4 bytes per slot (`<scene id u16> 1b 00`, `ff ff ff ff` empty); notice
  sub 0x08 `02 02 29 <id> ...`.
- Global filter "Patch": `f7 59 03 0d 00 00 00 <on>`; blob 84604..85112 (8-byte records, bits 0x04 and
  0x10 of bytes 0 and 4) and 85984 (0x3f).
- Channel safe: `f7 65 03 0c <addr> 00 <on> 00`; bit 2 of the flag byte at +332.

**Setup > Audio** (desk-wide; "inline" = value in the ch/mod bytes: `f7 b0 cat reg lo hi 00 00`)
- Talkback (b0 0x43): trim cat 0x15 reg 0x21 inline, blob 83072 u16 (-24..+24 dB). HPF freq reg 0x20
  inline, 83074 u16 (20 Hz..2 kHz, EQ scale). HPF in reg 0x1f inline, 83076. Momentary + Latch
  cat 0x0b reg 0x11 inline, 83077. Talk key cat 0x0b reg 0x10 (down / up).
- Talkback preamp = socket 58 of the preamp table: gain `f7 43 0c 0c 3a 01 lo hi` (80260), pad reg
  0x0e (80263). So the table entry is gain u16, 48V +2, pad +3.
- PAFL (b0 0x42, cat 0x15, inline): flag byte 83088: additive reg 0x0e bit 1, sel follow PAFL 0x0f
  bit 2, LR to PAFL 0x10 bit 3, PAFL follow mix 0x11 bit 6, output AFL 0x12 bit 5, input AFL 0x13
  bit 4, input override mix 0x14 bit 7. Listen level reg 0x18, 83080 u16 (fader scale). PFL trim reg
  0x19, 83082 u16 (-24..0 dB). Delay cat 0x14 reg 0x0e, 83086 u16 (96 per ms, max 682 ms).
- Input to PAFL source: `f7 42 07 12 6a 00 <n> 00`, +328 of block 0x6a (36828): 0 post preamp,
  2 post PEQ, 4 post compressor, 3 post delay/AMM (3 confirmed, the rest by tap order).
- Reg 0x17 / 83089 bit 0 toggled with "Ext In to PAFL" but with inverted sense: not in the code.
- Signal generator (b0 0x44, cat 0x15, value word): type reg 0x1b, 83071 (0 sine, 1 white, 2 pink,
  3 band-pass). Freq reg 0x1c, 83066 u16 (EQ scale). Level reg 0x1d, 83068 u16 (-72..+18 dB). Mute
  reg 0x1e, 83070. Assign to a mix: `f7 44 0b 0e <addr> 00 <on> 00`, +330 of the mix's block.

**Surface preferences** (b0 0x60, cat 0x24, inline; in the code except PEQ Band Follow Screen)
- Switches, each confirmed one at a time: Processing Screens Follow Surface reg 0x13 (84594 bit 2),
  Confirm Scene Operations reg 0x14 (84594 bit 3), Preamp On Surface reg 0x16 (84594 bit 6),
  Safe I/O Patching reg 0x18 (84595 bit 0), FX Screen Follow Sel reg 0x19 (84595 bit 1).
  PEQ Band Follow Screen is 84594 bit 7 and sends no live frame, so its command is unknown.
- Delay units reg 0x1a, 84595 bits 2-3 (0 ms, 1 metres, 2 feet, 3 samples).
- Brightness u16 (0..0xffff): touchscreen reg 0x0c 84584, LEDs 0x0d 84586, strip LCDs 0x0e 84588,
  light bar brightness 0x0f 84590, light bar balance 0x10 84592 (order as the dials were turned).

**Strip assign** (in the code)
- `f7 48 09 21 <slot> <layer> <type> <id>`: slot and layer 0-based, type 1 = channel address,
  2 = DCA number (0-based), `00 00` = empty. Stored in the layer table (104 + layer*97 + 1 + slot*3).

**Input ganging** (read side in the code; the client's write command is not known)
- Gang of an input channel: +308 of its block (0-based, 0xff = none).
- Linked attributes: u16 at 90084 + gang*4. Bit 0 Trim, 1 Filter, 2 Gate, 3 PEQ, 5 Compressor,
  6 Delay, 7 Fader, 8 Mute, 9 Pan, 10 Routing, 11 Direct Out.
- Desk notice, sub 0x08, 27 bytes: `70 2f 0c <gang> 00 00 00 <mask u32> <count> <12 member addrs,
  ff = empty> 00 00 00`. Linking an attribute copies the source member's settings onto the others.

**Routing** (in the code)
- Send pre / post: `f7 3a 07 0f <ch> <dest> <1 pre | 0 post> 00`, dest as for send levels (0x10.. mixes,
  0x23.. FX). Bit 0 of the send's flag byte (send record +4; bit 1 is send on).
- DCA assign: `f7 3a 07 1d <ch> <dca 0-7> <on> 00`, mask at +316 of the channel block.
  Mute group assign: `f7 3a 07 1b <ch> <group 0-7> <on> 00`, mask at +320.

**Soft keys** (in the code)
- Table: 8 bytes per key from 83100: `[option, 0, function, sub option, 0 x4]`.
- Assign: `f7 52 20 0c <key 0-based> <function> <sub option> <option>`. The app sends the same frame
  (assumed to be accepted from a client; not yet tried on a real desk).
- Functions: 00 Unassigned, 01 Channel Mute, 02 Mute Group, 03 DCA Mute, 04 Tap Tempo, 05 Recall Scene,
  06 Scene Store Current, 07 Scene Recall Go, 08 Scene Next, 09 Scene Previous, 0a Channel PAFL,
  0b DCA PAFL, 0c PAFL Clear, 0d SQ Drive Stereo Play, 0e SQ Drive Stereo Rec., 0f SQ Drive Multitrack,
  10 MMC, 11 DAW Control, 12 Talk, 13 Mix Select, 14 Global Tap Tempo, 15 AMM In/Out,
  16 AMM Channel On/Off, 17 MIDI note On/Off, 18 MIDI Program change, 19 DCA Spill On/Off, 1a Select.
- Option decoded for: Mute Group and DCA Mute (number, 0-based), Mix Select (mix address, 0x58 = Aux 1).
  Seen but not decoded: the SQ Drive functions default to option 1, Tap Tempo to sub option 3.

**PAFL state** (in the code)
- The desk sends `f7 08 15 0c <ch> 00 00 00` on every PAFL press, on or off alike, and reports nothing
  about PAFL at connect or in the state blob. The lit PAFL keys are in the UDP meter stream instead:
  frame type 0x09, bit (32 + strip address), LSB first. Confirmed on inputs 0x1b and 0x28; other strip
  types are assumed to use the same rule. Needs the meter stream (UDP allowed through the firewall).

**Insert** (In switch in the code)
- In / out: `f7 38 10 0c <ch> 00 <v> 00`, where v is "bypass": 0 = In, 1 = out. State at +49 of the
  channel block (1 = out). The desk refuses In until send and return are assigned.
- Assigning FX unit 8 to Ip28 sent `f7 10 0b 0d 1b 05 07 2b` and `f7 10 0b 0d 07 18 1b 21`; unassign sent
  `f7 0b 10 0e 1b 05 07 2b`. Blob: +28 (3 bytes) and +40 (3 bytes) of the block. Not decoded, not in the code.

**Graphic EQ** (in the code)
- In: `f7 38 12 0c <mix> 00 <on> 00`, state at +241 of the mix block.
- Band gain: `f7 38 12 0e <mix> <band 0-27> <gain u16>`, dB scale (0x8000 = 0, +/-12 dB), stored at
  +176 + 2 x band. Bands 31 Hz to 16 kHz in third octaves. Captured on Aux4 (bands 0, 15, 27).

**RTA settings** (dials, Max/Off/Peak and LF Damping in the code)
- All `f7 38 34 <reg> 01 <mod> <value u16>`. Average reg 0x13 (0x0090 slow .. 0x8000 fast, blob 90688),
  Max / Peak rate reg 0x14 (0x0190 .. 0x3333, blob 90686), Trim reg 0x16 (dB scale, -30..+30, blob 90690).
- Max / Off / Peak reg 0x1a (0, 1, 2; 90684 bits 5-6) and LF Damping reg 0x18 (90684 bit 2) carry the
  channel selected on the desk in the mod byte; the desk announces that channel on every Sel press
  with `f7 34 34 0c 01 <ch> 01 00`.
- Source: `f7 34 34 0c 01 <ch> <1 selected | 2 fixed> 00`, stored at 90694, fixed channel address at
  90695. The desk fixes the channel selected at that moment; while fixed, Sel presses send no such frame.
- A Sel key on the desk also sends `f7 08 09 0c <strip> 00 01 <ch>` (`... 00 00` when deselected).
- No message seen for RTA On (90684 bit 0) and Follow This Device (90684 bit 3).

**Mix Ext In** (in the code)
- Same mechanism as an input's source: `f7 38 0b 0d <socket 0-based> <1 local | 2 SLink | 3 USB> <mix> 20`,
  stored at +24 (socket) and +26 (type) of the mix block. Unassign: `f7 38 0b 0c 00 00 <mix> 20`.
- Trim (cat 0x0c reg 0x0f, +324), polarity (reg 0x10, +332 bit 0) and delay (cat 0x14) use the input
  registers with the mix address. Captured on Aux4.

**FX engines** (rack contents, preset names, tap tempo display and the ADT Doubler in the code)
- Section 0d at 87400. Per unit, 154 bytes from 87404: `02`, type code, preset name (20 bytes), then
  66 parameters as u16. Type codes seen: 0x02 SMR Reverb, 0x09 ADT Doubler, 0x23 Stereo Tap Delay, 0 empty.
- Parameter: `f7 40 17 0c <unit 0-7> <parameter> <value u16>`. Values are raw, 0x8000-based.
- ADT Doubler: 3 Thickness, 5 Delay Separation, 7 Autopan Speed (0x8010..0x8140), 8 Autopan Depth
  (0x8000 off .. 0x9400), 4 Wide, 6 Quad Track (0x8000 / 0x8010). Labelled by the order they were moved.
- SMR Reverb (front panel): 0 LF Cut (0x29aa Off .. 0x7797 = 400 Hz), 1 HF Cut and 4 HF Decay
  (0xa162 = 2 kHz .. 0xdd2e = 20 kHz), all on the channel frequency scale `Hz = 10^((w + 9218) / 15308)`;
  2 Predelay `ms = (w - 0x8000) / 16` (0..170); 3 Decay Time `s = 10^((w - 35747.5) / 5957.5)`
  (0x745e = 0.10 .. 0xa2e9 = 10.00); 5 HF Slope `(w - 0x8000) / 16` (1.0..10.0). The scales reproduce
  the six values the desk displayed.
- SMR Expert pages (Page steps through five): Reflections 6 Diffusion (0..20), 7 Size (1..10), 8 Shape
  (1..20), 9 Ref Detail (0..20); Echoes 10 Echo 1 and 12 Echo 2 (20..170 ms), 11 and 13 their levels;
  Decay Texture 14 Body Diffusion, 15 Tail Diffusion (0..20), 16 Mod Depth, 17 Mod Speed (1..20);
  Decay Spectrum 18 LF Decay and 20 Colour (-10..5), 19 LF XOver (20 Hz..1 kHz), 21 Colour Freq
  (500 Hz..15 kHz); Reflection/Decay Level 22 Ref Level, 23 Decay Level. Plain numbers and ms are
  `(w - 0x8000) / 16` (the desk shows whole numbers rounded down), levels `dB = (w - 0x8000) / 256`
  with 0x5800 = Off, frequencies on the channel scale. Expert and Page send nothing: they are views.
  The reverb model ("Classic") is not decoded.
- Stereo Tap Delay: 0 L and 1 R time in plain ms (5..2700, no 0x8000 offset); 2 Scatter, 9 Link
  (0x8010 = on); 3 Feedback, 4 Width (0x8010..0x8140); 5 input high-pass (0x29cb = 20 Hz .. 0xc562 = 8 kHz),
  6 input low-pass (0x7797 = 400 Hz .. 0xdd2e = 20 kHz), 7 feedback filter frequency (0x8f63 = 1 kHz ..
  0xdd2e), 8 its slope (0x8010..0x80a0); 10 tap source (0x8000 Local, 0x8010 Global); 13 display
  (0x8000 ms, 0x8010 BPM); 11 L and 12 R note division, 13 steps 0x8000..0x80c0 in 0x10, from the low
  end: 1/16r, 1/16, 1/8r, 1/16., 1/8, 1/4r, 1/8., 1/4, 1/2r, 1/4., 1/2, 1r, 1/2. (as read off the dial). Switching to Global makes the desk push the global tempo into 0 and 1.
- Global Tap Tempo: `f7 40 15 22 <ms lo> <ms hi> 00 00`, stored at 89868 (u16 ms). A tap-synced delay then
  gets `f7 17 17 0c <unit> 00|01 <ms>`. Writing it works (863 set and read back, the delay followed); the
  desk's limits were not captured, so the app accepts 50..2000 ms.

**Other**
- Talkback assign to a mix: +331 of the mix's block (0/1). Written with cat 0x0b reg 0x0f, value 0x0100.
- DCA membership +316, mute group membership +320 (bit 0 = group 1): in the code since 1.1.4.
