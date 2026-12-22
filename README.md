# SQ5

A virtual **Allen & Heath SQ-5** mixing desk in your browser. It looks and works like the real
surface, stays in sync with the desk over the network, and has a **practice mode** that needs no
hardware.

![SQ5 surface](docs/screenshot-processing.png)

| Routing | Meters |
| :---: | :---: |
| ![Routing](docs/screenshot-routing.png) | ![Meters](docs/screenshot-meters.png) |

On a phone or tablet the faders get their own larger view; swipe sideways for more channels:

![Phone view](docs/screenshot-phone-faders.png)

Screenshots are from practice mode.

## What it does

- Faders, mutes, pans, sends, preamp gain and 48V, HPF, gate, EQ, compressor, mute groups, DCAs, scenes.
- Mirrors the desk: channel names, colours, layers A-F, soft keys and patching are read from the mixer.
- Works with local and stage box inputs.
- Practice mode: a simulated desk to learn on or try things safely.
- Runs on a PC and can be opened from any tablet or phone on the same network, including old iPads.
- Android app that talks to the desk directly, no PC needed.
- Touch layout for phones and tablets: bigger faders, swipe sideways through the channels.

## Tested with

- **Allen & Heath SQ-5**, firmware **1.6.0**, with a stage box on SLink.

SQ-6 and SQ-7 use the same protocol but are **untested**. Other firmware versions may not work.

## Install on Windows

1. Download `SQ5-Setup-x.y.z.exe` from [Releases](../../releases/latest) and run it.
2. The installer offers **Start SQ5 when I sign in to Windows** and a firewall rule so tablets can connect.
3. SQ5 runs in the system tray. Double-click the tray icon to open it; right-click for options
   (tablet address, start with Windows, quit).

The installer is not code-signed, so Windows SmartScreen may warn: choose *More info > Run anyway*.

## Install on Android

1. Download `SQ5-x.y.z.apk` from [Releases](../../releases/latest) on the phone and open it.
   Android will ask you to allow installing from that source.
2. Join the same Wi-Fi as the mixer and open SQ5. No PC is needed.

Needs Android 7 or newer on a 64-bit phone or tablet. The app runs in landscape.

## Touch layout

On touch screens a rail on the left edge switches between three views:

| View | Shows |
| :--- | :--- |
| **Faders** | The fader bank, drawn larger. Swipe sideways for more channels; the master stays on the right. |
| **Top** | The upper half of the desk: screen, processing, EQ and soft keys. Swipe sideways. |
| **Full** | The whole desk at once. |

The rail also has the layer keys **A-F** and the **mix** button (sends on faders).
Drag a fader up or down to move it. A sideways swipe never moves a fader.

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

## Build the Android app yourself

Needs JDK 17, the Android SDK, Gradle 9.6+ and Python 3.13 on the build machine:

```sh
cd android
gradle assembleRelease    # app/build/outputs/apk/release/app-release.apk
```

GitHub builds the APK on every push. By default it is signed with a throwaway key, so a new build
will not install over an older one (uninstall first). To fix that, create a key once and add it as
repository secrets `SQ5_KEYSTORE_B64` (the keystore file, base64), `SQ5_KEYSTORE_PASSWORD`,
`SQ5_KEY_ALIAS` and `SQ5_KEY_PASSWORD`:

```sh
keytool -genkeypair -v -keystore sq5.jks -alias sq5 -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 sq5.jks
```

## Good to know

- **Every control acts on the live desk immediately.** Try it off-air first.
- There is **no password**. Anyone on your network who can reach the PC can move your faders. Use a trusted network only.
- Level meters work for input channels, the 12 mixes and LR. Stereo inputs and FX returns have no meters yet.
- Meters arrive from the desk as UDP. If they stay dark on a PC, its firewall is blocking them: allow incoming UDP from the mixer's address.
- Not everything is covered: see [What is still missing](#what-is-still-missing). Network ports and protocol notes are in [docs/TECHNICAL.md](docs/TECHNICAL.md).

## What is still missing

Every screen of the desk is drawn in the app. Controls that do not work yet carry a small red `*`
(hover or long-press: "Not yet implemented"). The app only changes what has been captured from a real
desk. These are the gaps:

| Area | Missing | Status |
| :--- | :--- | :--- |
| Scenes | Store, rename and delete **from the app** above scene 256 (works on scenes 1-256) | Built, switched off until confirmed on a desk |
| Scenes | Cue List | Located on the desk, no page yet |
| Scenes | Global Filters | Only the "Patch" filter located |
| Scenes | Safes | Located on the desk, no page yet |
| Processing | Compressor side chain source (keying from another channel) | Located on the desk, not in the app |
| Processing | Pad and Insert: can be switched, but their state is not read from the desk | Needs capture |
| Processing | Insert assignment, Ext In on mixes | Needs capture |
| Processing | Graphic EQ on mixes | Needs capture |
| Routing | Pre/Post on sends, DCA and mute group assign: built from desk captures, changing them from the app is untried on a desk | Needs confirmation |
| Routing | All Pre / All Post, Pre/Post for groups, mixes and matrix sources, pan of sends to stereo mixes | Needs capture |
| Routing | Assign to main LR: the switch is there but unconfirmed on a desk | Needs confirmation |
| Routing | Direct Out | Needs capture |
| FX | Effect type, presets and effect parameters; FX engines 5-8 | Needs capture |
| Meters | Stereo inputs, FX sends and returns, groups, USB, RTA | Needs capture |
| Setup | Talkback, PAFL, Signal Generator, Surface Prefs, Strip Assign and soft key assignment: built from desk captures, changing them from the app is untried on a desk | Needs confirmation |
| Setup | Talkback source select; PAFL external input | Needs capture |
| Setup | PAFL lights: read from the meter stream, confirmed on input channels only (mixes, groups, FX and LR assumed) | Needs confirmation |
| Setup | Digital I/O, I/O Port, Mixer Config, Network Setup and Users pages: drawn only | Needs capture |
| Setup | Surface preferences: "PEQ Band Follow Screen" (the desk sends no message for it) | Unknown command |
| Setup | Ganging: shown from the desk, cannot be changed | Needs a capture of another app doing it |
| Setup | Footswitch | Needs capture |
| Setup | Soft keys: assigning Channel Mute / PAFL, Select, DCA PAFL / Spill, AMM, Recall Scene, Tap Tempo, MIDI, MMC, DAW and SQ Drive functions (shown, not assignable) | Needs capture of their options |
| Setup | Mono/stereo and bus configuration, mixer role, network, user permissions | Not planned: do these on the desk |
| Utility | Shows, libraries, USB transfer, firmware update, fader calibration | Not planned: do these on the desk |
| Other | SQ-Drive recording and playback, automatic mic mixing (AMM), MIDI | Not started |
| Hardware | SQ-6, SQ-7 and other firmware versions | Untested |

"Needs capture" means the desk's messages for that feature have not been recorded yet.

## Credits and disclaimer

Unofficial. Not affiliated with or endorsed by Allen & Heath. "Allen & Heath" and "SQ" are
trademarks of their owner. The control protocol was reverse-engineered by the community; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). It may stop working after a firmware update.

Licensed under the [GPL-3.0](LICENSE).
