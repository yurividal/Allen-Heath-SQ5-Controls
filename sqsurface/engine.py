"""Mixer state engine: turns desk frames into (strip, key, value) state and UI requests into frames.

State conventions
  values[strip][key] : engineering value (dB, Hz, ms, bool, enum code) or None = unknown
  level off          : protocol.LEVEL_OFF (-100.0)
  scenes             : 1-based numbers in the API, 0-based ids on the wire
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import time
from collections import deque
from collections.abc import Callable
from typing import Any

from . import params as pm
from . import protocol as p
from .client import SQClient, Version, discover
from .dummy import DummyDesk
from .params import Param, Registry, Strip

log = logging.getLogger("sqsurface.engine")

Msg = dict[str, Any]

RECONNECT_S = 3.0
LOCAL_GUARD_S = 0.4  # ignore desk echoes of a parameter this long after a local set
BLOB_GUARD_S = 1.5  # ignore blob values this long after a live (DSP or local) update
SCENE_COUNT = 300
WIDE_SCENE_WRITES = False  # store / rename / delete above scene 256: see Engine._scene_write_ok
TALK_LATCH_S = 0.5  # talk key: shorter press latches, longer press is momentary (desk behaviour)
METER_HZ = 15
METER_INPUTS, METER_BUSES, METER_PAFL = 0x06, 0x07, 0x09  # UDP meter frame types (see Engine._on_meter)
PAFL_BIT0 = 32  # type 0x09: the PAFL key of a strip is bit (32 + strip address)
METER_BUS_ORDER = [f"mix{n}" for n in range(1, 13)] + ["lr"] + [f"mtx{n}" for n in range(1, 4)]

PATCH_IN_SOURCES = {"local": 0x01, "slink": 0x02, "usb": 0x03, "ioport": 0x04}
PATCH_OUT_DESTS = {"local": 0x1A, "me": 0x1B, "slink": 0x1C, "usb": 0x1D, "ioport": 0x1E}


class Engine:
    def __init__(self, reg: Registry, emit: Callable[[Msg], None]) -> None:
        self.reg = reg
        self._emit = emit
        self.values: dict[str, dict[str, Any]] = {}
        self.names: dict[str, str] = {}
        self.scenes: list[str | None] = [None] * SCENE_COUNT
        self.scene_current: int | None = None
        self.scene_selected: int | None = None
        self.talk: bool | None = None
        # Read from the desk: surface layers (6 x 32 strip ids) and LCD colours ('#rrggbb' | None).
        self.layers: list[list[str | None]] | None = None
        self.colors: dict[str, str | None] = {}
        self.groups: dict[str, list[int]] = {}  # strip id -> [DCA membership bits, mute group bits]
        self.fx: Msg | None = None  # {"units": 8 x {type, code, preset, p: raw parameters}, "tap": ms}
        self.gangs: Msg | None = None  # {"members": 8 lists of strip ids, "attrs": 8 bit masks}
        self.softkeys: list[Msg] | None = None
        self.patch: Msg | None = None
        # (source type, socket) per input strip, following the desk's input patch (None: no preamp).
        self._pre_idx: dict[str, tuple[int, int] | None] = {}
        self._reread_until = 0.0
        self.conn: Msg = {"status": "off", "mode": "off", "host": "", "error": "", "fw": "", "meters": False}

        self.client: SQClient | None = None
        self.dummy: DummyDesk | None = None
        self._run_task: asyncio.Task[None] | None = None
        self._meter_task: asyncio.Task[None] | None = None

        self._t_local: dict[tuple[str, str], float] = {}
        self._t_live: dict[tuple[str, str], float] = {}
        self._blob_raw: dict[tuple[str, str], int] = {}
        self._last_blob: bytes | None = None
        self._pending_go: tuple[int, asyncio.TimerHandle] | None = None
        self._talk_key: tuple[float, bool] | None = None
        self._blob_plan: list[tuple[Strip, Param, int, str]] = self._build_blob_plan()

        self.monitor_on = False
        self.monitor: deque[str] = deque(maxlen=400)
        self.meter_packets = 0
        self._meter_v: dict[str, float] = {}
        self._fx_guard = 0.0
        self._desk_sel: int | None = None  # address of the channel selected on the desk, once seen
        self._pafl_strips = [s for s in self.reg.strips if self.reg.param(s, "pafl") is not None]
        self._meter_gr: dict[str, list[float]] = {}
        self._meter_sent = 0.0
        self._reset_state()

    # ── snapshot / reset ────────────────────────────────────────────────────

    def _reset_state(self) -> None:
        self.values = {s.id: {prm.key: None for prm in self.reg.params_for(s)} for s in self.reg.strips}
        self.names = {s.id: s.label for s in self.reg.strips}
        self.scenes = [None] * SCENE_COUNT
        self.scene_current = self.scene_selected = None
        self.talk = None
        self.layers = None
        self.colors = {}
        self.groups = {}
        self.gangs = None
        self.fx = None
        self.softkeys = None
        self.patch = None
        self._pre_idx = {}
        self._t_local.clear()
        self._t_live.clear()
        self._blob_raw.clear()
        self._last_blob = None

    def snapshot(self) -> Msg:
        return {
            "t": "snap",
            "values": self.values,
            "names": self.names,
            "scenes": self.scenes,
            "sceneCurrent": self.scene_current,
            "sceneSelected": self.scene_selected,
            "talk": self.talk,
            "layers": self.layers,
            "colors": self.colors,
            "groups": self.groups,
            "gangs": self.gangs,
            "fx": self.fx,
            "softkeys": self.softkeys,
            "patch": self.patch,
            "conn": self.conn,
        }

    def _set_conn(self, **kw: Any) -> None:
        self.conn = {**self.conn, **kw}
        self._emit({"t": "conn", "conn": self.conn})

    # ── connection management ───────────────────────────────────────────────

    async def set_target(self, mode: str, host: str = "") -> None:
        """mode: 'off' | 'dummy' | 'desk'."""
        await self._stop()
        self._reset_state()
        self._set_conn(status="off", mode=mode, host=host, error="", fw="", meters=False)
        self._emit(self.snapshot())
        if mode == "dummy":
            self.dummy = DummyDesk(self.reg)
            port = await self.dummy.start()
            self._run_task = asyncio.create_task(self._run("127.0.0.1", port))
            self._meter_task = asyncio.create_task(self._dummy_meters())
        elif mode == "desk" and host:
            self._run_task = asyncio.create_task(self._run(host, p.SQ_TCP_PORT))

    async def _stop(self) -> None:
        for task in (self._run_task, self._meter_task):
            if task is not None:
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError, Exception):
                    await task
        self._run_task = self._meter_task = None
        if self._pending_go:
            self._pending_go[1].cancel()
            self._pending_go = None
        if self.dummy is not None:
            await self.dummy.stop()
            self.dummy = None
        self.client = None

    async def shutdown(self) -> None:
        await self._stop()

    async def _run(self, host: str, port: int) -> None:
        while True:
            client = SQClient(host, port, on_dsp=self._on_dsp, on_frame=self._on_frame, on_meter=self._on_meter)
            self.client = client
            self._set_conn(status="connecting", error="")
            try:
                await client.run(self._on_ready)
                err = "connection closed"
            except asyncio.CancelledError:
                raise
            except (OSError, TimeoutError, ConnectionError) as e:
                err = str(e) or type(e).__name__
            log.warning("desk %s:%d: %s; retry in %.0fs", host, port, err, RECONNECT_S)
            self.client = None
            self._last_blob = None
            self._set_conn(status="offline", error=err)
            await asyncio.sleep(RECONNECT_S)

    def _on_ready(self, v: Version) -> None:
        log.info("connected: model byte 0x%02x, firmware %d.%d", v.model, v.fw_major, v.fw_minor)
        self._blob_raw.clear()
        self._set_conn(status="online", error="", fw=f"{v.fw_major}.{v.fw_minor}", meters=self.dummy is not None)

    async def discover(self) -> list[str]:
        try:
            return await discover()
        except OSError as e:
            log.warning("discovery failed: %s", e)
            return []

    # ── low-level send ──────────────────────────────────────────────────────

    def _send(self, data: bytes) -> bool:
        ok = self.client.send(data) if self.client is not None else False
        if self.monitor_on:
            self._mon("TX" if ok else "TX(dropped, offline)", data)
        return ok

    def _mon(self, tag: str, data: bytes, note: str = "") -> None:
        shown = data if len(data) <= 32 else data[:32]
        line = f"{time.strftime('%H:%M:%S')} {tag:3} {shown.hex(' ')}{' ...' if len(data) > 32 else ''} {note}".rstrip()
        self.monitor.append(line)
        self._emit({"t": "mon", "line": line})

    def send_raw(self, hex_bytes: str) -> bool:
        """Debug: send arbitrary bytes (protocol monitor page)."""
        try:
            data = bytes.fromhex(hex_bytes)
        except ValueError:
            return False
        return bool(data) and self._send(data)

    # ── parameter set (UI -> desk) ──────────────────────────────────────────

    def _store(self, strip: Strip, key: str, value: Any) -> bool:
        vals = self.values[strip.id]
        if vals.get(key) == value:
            return False
        vals[key] = value
        self._emit({"t": "p", "s": strip.id, "k": key, "v": value})
        return True

    def set_param(self, strip_id: str, key: str, value: Any) -> None:
        strip = self.reg.by_id.get(strip_id)
        if strip is None:
            return
        prm = self.reg.param(strip, key)
        if prm is None or isinstance(value, str) or value is None:
            return
        addr = strip.addr
        if prm.blob is not None and prm.blob.region == "pre" or prm.key == "pad":
            # Preamp controls address the socket the channel is patched to, not the channel.
            src = self._pre_idx.get(strip.id, (prm.mod, strip.addr))
            if src is None or src[1] > 0xFF:
                self._emit({"t": "p", "s": strip.id, "k": key, "v": self.values[strip.id].get(key)})
                return  # no preamp on this source (e.g. USB): put the control back
            frame = p.Dsp(prm.b0, prm.cat, prm.reg, src[1], src[0], prm.codec.to_wire(value))
        elif prm.anymod:
            # The desk sends these with the channel selected on it; without one, leave the control alone.
            if self._desk_sel is None:
                self._emit({"t": "p", "s": strip.id, "k": key, "v": self.values[strip.id].get(key)})
                return
            frame = p.Dsp(prm.b0, prm.cat, prm.reg, prm.ch, self._desk_sel, prm.codec.to_wire(value))
        else:
            frame = prm.frame(addr, value)
        # Store what the desk will actually hold (clamped + quantised to wire resolution).
        applied = prm.codec.from_wire(prm.codec.to_wire(value))
        sk = (strip.id, key)
        now = time.monotonic()
        self._t_local[sk] = self._t_live[sk] = now
        self._blob_raw.pop(sk, None)  # force a desk-truth re-read once the guard expires
        self._reread_until = now + BLOB_GUARD_S + 2.5
        self._store(strip, key, applied)
        self._send(frame.encode())

    # ── desk -> state ───────────────────────────────────────────────────────

    def _on_preamp_dsp(self, d: p.Dsp) -> None:
        """Preamp frames carry a socket; apply them to every channel patched to that socket."""
        prm = self.reg.by_wire(d.cat, d.reg, 0x01)  # the table lists preamp params under mod 1
        if prm is None:
            if self.monitor_on:
                self._mon("RX", d.encode(), "(unmapped)")
            return
        now = time.monotonic()
        for sid, src in self._pre_idx.items():
            if src != (d.mod, d.ch):
                continue
            sk = (sid, prm.key)
            if self.monitor_on:
                self._mon("RX", d.encode(), f"{sid} {prm.key}")
            if now - self._t_local.get(sk, -1e9) < LOCAL_GUARD_S:
                continue
            self._t_live[sk] = now
            self._blob_raw.pop(sk, None)
            self._store(self.reg.by_id[sid], prm.key, prm.codec.from_wire(d.val))

    def _on_dsp(self, d: p.Dsp) -> None:
        if d.cat == 0x02:
            self._on_scene_dsp(d)
            return
        if d.cat == 0x0B and d.reg == 0x10:
            self._on_talk_key(d.ch != 0)
            return
        if d.cat == 0x34 and d.reg == 0x0C and d.val == 1:
            self._desk_sel = d.mod  # RTA follows the selected channel: sent on every Sel press
        elif d.cat == 0x17 and d.reg == 0x0C:
            self._fx_live(d.ch, d.mod, d.val)  # an FX parameter moved on the desk
            return
        elif d.cat == 0x09 and d.reg == 0x0C and d.val & 0xFF == 1:
            self._desk_sel = d.val >> 8  # a Sel key on the desk: [strip][0][1][channel]
        hit = self.reg.resolve_sys(d)  # first: the talkback preamp shares the preamp registers
        if hit is None and d.cat == 0x0C:
            self._on_preamp_dsp(d)
            return
        hit = hit or self.reg.resolve(d)
        if hit is None:
            if self.monitor_on:
                self._mon("RX", d.encode(), "(unmapped)")
            return
        strip, prm = hit
        if self.monitor_on:
            self._mon("RX", d.encode(), f"{strip.id} {prm.key}")
        if prm.key == "pafl" and self.dummy is None:
            return  # a real desk sends this on every press with no on/off: the meter stream has the state
        sk = (strip.id, prm.key)
        now = time.monotonic()
        if now - self._t_local.get(sk, -1e9) < LOCAL_GUARD_S:
            return  # late echo of an older step of our own move
        self._t_live[sk] = now
        self._blob_raw.pop(sk, None)
        self._store(strip, prm.key, prm.codec.from_wire(prm.wire_value(d)))

    def _on_frame(self, f: p.Frame) -> None:
        if f.sub == p.Sub.PARAM_DATA:
            if len(f.payload) == p.PARAM_BLOB_LEN:
                # Also re-read for a while after a local change: if the desk ignored it, its state
                # is byte-identical and the value shown here would otherwise stay wrong.
                if f.payload != self._last_blob or time.monotonic() < self._reread_until:
                    self._last_blob = f.payload
                    self._parse_blob(f.payload)
            elif self._last_blob is None:
                log.warning("ParamData blob is %d bytes, expected %d: initial state not read", len(f.payload), p.PARAM_BLOB_LEN)
                self._last_blob = b""
        elif f.sub == p.Sub.CHANNEL_INFO and len(f.payload) >= 14:
            self._on_channel_info(f.payload)

    def _on_meter(self, data: bytes) -> None:
        """UDP meter stream. Each datagram is one header frame: 7f [type] [len u32LE] then u16LE words,
        level = (word - 0x8000) / 256 dB on the desk's meter scale (0 = nominal, +18 = clip).

        Decoded on an SQ-5 (fw 1.6.0) by playing a known source and comparing with its routing:
          type 0x06  48 inputs x 11 words: [0] input level, [8] gate gain, [9] compressor gain
                     (both <= 0 dB while reducing); the other level points are not identified.
          type 0x07  9-word records, two (L, R) per bus: Aux 1-12, then LR, then matrix 1-3;
                     [6] is the level after the master fader and mute.
          type 0x09  bit field of the lit PAFL keys: bit (32 + strip address), LSB first. Seen for
                     input addresses 0x1b and 0x28; other strip types are assumed to follow.
        Types 0x16, 0x17 and 0x18 are not decoded (stereo inputs and FX returns are among them).
        """
        self.meter_packets += 1
        if self.monitor_on and self.meter_packets % 500 == 1:
            self._mon("UDP", data[:32], f"(meter packet #{self.meter_packets}, {len(data)} bytes)")
        if len(data) < 6 or data[0] != p.MARKER:
            return
        kind, body = data[1], memoryview(data)[6:]

        def db(word: int) -> float:
            return (int.from_bytes(body[word * 2 : word * 2 + 2], "little") - 0x8000) / 256

        if kind == METER_PAFL:
            # The only place the desk reports PAFL: its live "PAFL pressed" message carries no on/off.
            now = time.monotonic()
            for strip in self._pafl_strips:
                bit = PAFL_BIT0 + strip.addr
                if bit // 8 < len(body) and now - self._t_local.get((strip.id, "pafl"), -1e9) >= LOCAL_GUARD_S:
                    self._store(strip, "pafl", bool(body[bit // 8] >> (bit % 8) & 1))
            return
        if kind == METER_INPUTS and len(body) >= 48 * 11 * 2:
            for ch in range(48):
                sid, w = f"ip{ch + 1}", ch * 11
                vals = self.values.get(sid, {})
                self._meter_v[sid] = round(max(-80.0, db(w)), 1)
                # The desk reports a gate gain even with the gate switched out, so check the switch.
                self._meter_gr[sid] = [round(max(0.0, -db(w + 8)), 1) if vals.get("gate.on") else 0.0, round(max(0.0, -db(w + 9)), 1) if vals.get("comp.on") else 0.0]
        elif kind == METER_BUSES and len(body) >= 32 * 9 * 2:
            for n, sid in enumerate(METER_BUS_ORDER):
                self._meter_v[sid] = round(max(-80.0, db(n * 18 + 6), db(n * 18 + 15)), 1)  # louder of L and R
        else:
            return
        now = time.monotonic()
        if now - self._meter_sent >= 1 / METER_HZ:
            self._meter_sent = now
            if not self.conn["meters"]:
                self._set_conn(meters=True)
            self._emit({"t": "m", "v": self._meter_v, "gr": self._meter_gr})

    def _build_blob_plan(self) -> list[tuple[Strip, Param, int, str]]:
        plan: list[tuple[Strip, Param, int, str]] = []
        for s in self.reg.strips:
            for prm in self.reg.params_for(s):
                if prm.blob is None:
                    continue
                # Preamp entries move with the input patch: their offset is worked out per blob.
                plan.append((s, prm, -1 if prm.blob.region == "pre" else prm.blob_offset(s), prm.blob.fmt))
        return plan

    def _parse_blob(self, blob: bytes) -> None:
        now = time.monotonic()
        raw_cache = self._blob_raw
        pre_base = pm.REGION_BASE["pre"][0]
        for s in self.reg.strips:
            if s.kind in ("ip", "st"):
                self._pre_idx[s.id] = pm.preamp_socket(blob, s.addr)
        for strip, prm, off, fmt in self._blob_plan:
            if off < 0:
                src = self._pre_idx.get(strip.id)
                idx = pm.PRE_BASE[src[0]] + src[1] if src else 0
                if src is None or pre_base + idx * 4 + 4 > pm.OUT_PATCH_MARK:
                    if raw_cache.get((strip.id, prm.key)) != -1:  # e.g. a USB source: no preamp
                        raw_cache[(strip.id, prm.key)] = -1
                        self._store(strip, prm.key, None)
                    continue
                off = pre_base + idx * 4 + prm.blob.off
            if fmt == "u16":
                raw = blob[off] | (blob[off + 1] << 8)
            elif fmt == "u8":
                raw = blob[off]
            else:  # bitN / bitsN:W
                shift, mask = pm.blob_field(fmt)
                raw = (blob[off] >> shift) & mask
            sk = (strip.id, prm.key)
            if raw_cache.get(sk) == raw:
                continue
            if now - self._t_live.get(sk, -1e9) < BLOB_GUARD_S:
                continue  # a fresher live value exists; re-evaluate on the next blob
            raw_cache[sk] = raw
            self._store(strip, prm.key, prm.codec.from_wire(raw))
        self._parse_idents(blob)
        self._parse_gangs(blob)
        self._parse_fx(blob)
        self._parse_layers(blob)
        self._parse_softkeys(blob)
        self._parse_patch(blob)

    def _parse_softkeys(self, blob: bytes) -> None:
        """SoftKey assignments (Setup > Surface > Surface Controls on the desk)."""
        if blob[pm.SOFT_MARK : pm.SOFT_MARK + 4] != b"\x0a\xa5\xa5\xa5":
            return
        keys: list[Msg] = []
        for i in range(pm.SOFT_KEYS):
            o = pm.SOFT_BASE + i * 8
            opt, fn, sub = blob[o], blob[o + 2], blob[o + 3]
            # "type" is what the app's own soft key does when pressed; "fn" = shown, not operable.
            key: Msg = {"type": "fn", "code": fn, "arg": opt, "sub": sub, "label": pm.SOFT_NAMES.get(fn, f"Code {fn}")}
            if fn == pm.SOFT_FN_MG and opt < 8:
                key.update(type="mg", n=opt + 1, s=f"mg{opt + 1}")
            elif fn == pm.SOFT_FN_DCA_MUTE and opt < 8:
                key.update(type="mute", s=f"dca{opt + 1}")
            elif fn == pm.SOFT_FN_MIX:
                mix = next((s for s in self.reg.strips if s.addr == opt and s.kind == "mix"), None)
                if mix is not None:
                    key.update(type="mix", s=mix.id)
            elif fn == pm.SOFT_FN_TALK:
                key["type"] = "talk"
            elif fn == pm.SOFT_FN_TAP:
                key["type"] = "tap"
            elif fn == pm.SOFT_FN_NONE:
                key["type"] = "none"
            keys.append(key)
        if keys != self.softkeys:
            self.softkeys = keys
            self._emit({"t": "softkeys", "v": keys})

    def _parse_patch(self, blob: bytes) -> None:
        """Input sources per channel and the output patch table (read-only view)."""
        if blob[pm.OUT_PATCH_MARK : pm.OUT_PATCH_MARK + 4] != b"\x07\xa5\xa5\xa5":
            return
        ins: dict[str, str] = {}
        for s in self.reg.strips:
            if s.kind != "ip" and s.kind not in pm.MIXES:  # input source, or the Mix Ext In of a mix
                continue
            o = 884 + s.addr * 336
            sock, kind = blob[o + pm.CH_SRC_OFF] | (blob[o + pm.CH_SRC_OFF + 1] << 8), blob[o + pm.CH_SRC_TYPE]
            ins[s.id] = f"{pm.SRC_NAMES[kind]} {sock + 1}" if kind in pm.SRC_NAMES else "Unassigned" if kind == 0 else f"?{kind}:{sock}"
        raw = [(blob[o] | (blob[o + 1] << 8), blob[o + 2]) for o in range(pm.OUT_PATCH_BASE, pm.OUT_PATCH_BASE + pm.OUT_PATCH_SLOTS * 4, 4)]
        stereo = {src for src, kind in raw if kind == 0x10}  # channels that also feed an R slot
        outs: list[Msg] = []
        for i, (src, kind) in enumerate(raw):
            if kind in (0x0F, 0x10):
                strip = self.reg.channel_at(src)
                side = ("R" if kind == 0x10 else "L") if src in stereo else ""
                outs.append({"i": i, "s": strip.id if strip else None, "lr": side, "txt": "" if strip else f"ch {src:#04x}"})
            elif kind == 1:
                outs.append({"i": i, "s": None, "lr": "", "txt": f"Local In {src + 1}"})
            elif kind:
                outs.append({"i": i, "s": None, "lr": "", "txt": f"?{kind:#04x}:{src}"})
        patch: Msg = {"in": ins, "out": outs}
        if patch != self.patch:
            self.patch = patch
            self._emit({"t": "patch", "v": patch})

    def _parse_idents(self, blob: bytes) -> None:
        """Names and LCD colours of every strip."""
        for s in self.reg.strips:
            if s.kind in ("dca", "mg"):
                base = pm.REGION_BASE[s.kind][0] + (s.index - 1) * 24
                name_at, rgb_at, flag_at = base + pm.GRP_NAME_OFF[s.kind], base, base + pm.GRP_COLOR_FLAG
            else:
                base = 884 + s.addr * 336
                name_at, rgb_at, flag_at = base, base + pm.CH_COLOR_OFF, base + pm.CH_COLOR_FLAG
            # An empty name means "not named on the desk": show the default label.
            name = blob[name_at : name_at + 8].split(b"\0", 1)[0].decode("ascii", "replace").strip() or s.label
            if self.names.get(s.id) != name:
                self.names[s.id] = name
                self._emit({"t": "name", "s": s.id, "v": name})
            color = f"#{blob[rgb_at : rgb_at + 3].hex()}" if blob[flag_at] else None
            if s.id not in self.colors or self.colors[s.id] != color:
                self.colors[s.id] = color
                self._emit({"t": "color", "s": s.id, "v": color})
            if s.kind not in ("dca", "mg"):
                # Group membership, one bit per group (bit 0 = group 1). Read off a real SQ-5.
                grp = [blob[base + pm.CH_DCA_MASK], blob[base + pm.CH_MG_MASK]]
                if self.groups.get(s.id) != grp:
                    self.groups[s.id] = grp
                    self._emit({"t": "grp", "s": s.id, "v": grp})

    def _parse_fx(self, blob: bytes) -> None:
        """FX rack: the effect type, preset name and raw parameters of each engine, and the tap tempo."""
        if blob[pm.FX_MARK : pm.FX_MARK + 4] != b"\x0d\xa5\xa5\xa5":
            return
        if time.monotonic() < self._fx_guard:
            return  # a parameter was just moved here: let the desk settle before re-reading
        units: list[Msg] = []
        for u in range(pm.FX_UNITS):
            o = pm.FX_BASE + u * pm.FX_STRIDE
            code = blob[o + 1]
            name = bytes(blob[o + 2 : o + 2 + pm.FX_NAME_LEN]).split(b"\0", 1)[0].decode("latin-1", "replace")
            vals = [blob[o + 22 + i * 2] | (blob[o + 23 + i * 2] << 8) for i in range(pm.FX_PARAMS)]
            units.append({"type": pm.FX_TYPES.get(code, "other"), "code": code, "preset": name, "p": vals})
        fx: Msg = {"units": units, "tap": blob[pm.FX_TAP] | (blob[pm.FX_TAP + 1] << 8)}
        if fx != self.fx:
            self.fx = fx
            self._emit({"t": "fx", "v": fx})

    def fx_param(self, unit: int, param: int, raw: int) -> None:
        """Set one parameter of an FX engine to a raw value (as captured: f7 40 17 0c unit param value)."""
        if self.fx is None or not (0 <= unit < pm.FX_UNITS and 0 <= param < pm.FX_PARAMS):
            return
        raw = max(0, min(0xFFFF, int(raw)))
        if self._send(p.raw_dsp(0x40, 0x17, 0x0C, unit, param, raw & 0xFF, raw >> 8)):
            self._fx_live(unit, param, raw)
            self._fx_guard = time.monotonic() + BLOB_GUARD_S
            self._reread_until = time.monotonic() + BLOB_GUARD_S + 2.5

    def fx_tap(self, ms: int) -> None:
        """Global Tap Tempo in ms (f7 40 15 22 lo hi 00 00, as the desk sends when it is dialled).

        The desk's own limits were not captured, so only 50..2000 ms is accepted here.
        """
        ms = int(ms)
        if self.fx is not None and 50 <= ms <= 2000 and self._send(p.raw_dsp(0x40, 0x15, 0x22, ms & 0xFF, ms >> 8, 0, 0)):
            self._reread_until = time.monotonic() + BLOB_GUARD_S + 2.5

    def _fx_live(self, unit: int, param: int, raw: int) -> None:
        if self.fx is None or not (0 <= unit < pm.FX_UNITS and 0 <= param < pm.FX_PARAMS):
            return
        if self.fx["units"][unit]["p"][param] != raw:
            self.fx["units"][unit]["p"][param] = raw
            self._emit({"t": "fxp", "u": unit, "i": param, "v": raw})

    def _parse_gangs(self, blob: bytes) -> None:
        """Input ganging (Setup > Ganging on the desk): members per gang and the linked attributes."""
        members: list[list[str]] = [[] for _ in range(pm.GANG_COUNT)]
        for s in self.reg.strips:
            if s.kind in ("ip", "st"):
                g = blob[884 + s.addr * 336 + pm.CH_GANG]
                if g < pm.GANG_COUNT:
                    members[g].append(s.id)
        attrs = [int.from_bytes(blob[o : o + 2], "little") for o in range(pm.GANG_ATTR_BASE, pm.GANG_ATTR_BASE + pm.GANG_COUNT * pm.GANG_ATTR_STRIDE, pm.GANG_ATTR_STRIDE)]
        gangs = {"members": members, "attrs": attrs}
        if gangs != self.gangs:
            self.gangs = gangs
            self._emit({"t": "gangs", "v": gangs})

    def _parse_layers(self, blob: bytes) -> None:
        """Surface strip layout (Setup > Surface > Strip Assign on the desk)."""
        layers: list[list[str | None]] = []
        for n in range(pm.LAYER_COUNT):
            o = pm.LAYER_BASE + n * pm.LAYER_STRIDE
            if blob[o] != 0xFF:
                return  # not the layout this parser knows: keep the app's own layers
            row: list[str | None] = []
            for i in range(pm.LAYER_SLOTS):
                kind, ident = blob[o + 1 + i * 3], blob[o + 2 + i * 3]
                strip = self.reg.channel_at(ident) if kind == 1 else self.reg.by_id.get(f"dca{ident + 1}") if kind == 2 else None
                row.append(strip.id if strip else f"?{kind}:{ident:02x}" if kind else None)
            layers.append(row)
        if layers != self.layers:
            self.layers = layers
            self._emit({"t": "layers", "v": layers})

    @staticmethod
    def _parse_scene_list(pl: bytes) -> list[str | None] | None:
        """Decode a scene list frame, or None when the frame is not one."""
        if len(pl) != 7 + SCENE_COUNT * 18 or pl[2] != 0x21:
            return None
        scenes: list[str | None] = []
        for i in range(SCENE_COUNT):
            off = 7 + i * 18
            if pl[off] == 0:
                scenes.append(None)
                continue
            # The desk leaves stale bytes after the terminator, so only the part before it counts.
            raw = bytes(pl[off + 1 : off + 17]).split(b"\0", 1)[0]
            if not all(0x20 <= c < 0x7F for c in raw):
                return None
            scenes.append(raw.decode("ascii").rstrip())
        return scenes

    def _on_channel_info(self, pl: bytes) -> None:
        # Scene list: header 02 02 21 00 00 00 00, then 300 records [flag][name:16][pad].
        # This frame type also carries other binary frames whose first bytes vary, so a frame is
        # only taken as the scene list when the type byte, the exact length and every stored name
        # check out. Anything else that starts 02 02 is logged and left alone.
        # Scene content: 02 02 19 <id lo> <flags | id hi> 00 00, then the whole scene in ParamData
        # layout. The desk sends it after a store (flags 0x20) or a rename (0x60) on the console.
        # The scene id is repeated as u16 at +4 of the body and the name sits at +20.
        if pl[0] == 0x02 and pl[1] == 0x02 and pl[2] == 0x19 and len(pl) == 7 + p.PARAM_BLOB_LEN:
            sid = pl[3] | ((pl[4] & 0x0F) << 8)
            raw = bytes(pl[27:43]).split(b"\0", 1)[0]
            if sid < SCENE_COUNT and sid == pl[11] | (pl[12] << 8) and all(0x20 <= c < 0x7F for c in raw):
                self.scenes[sid] = raw.decode("ascii").rstrip()
                self._emit({"t": "scene", "n": sid + 1, "name": self.scenes[sid]})
            return
        if pl[0] == 0x02 and pl[1] == 0x02:
            scenes = self._parse_scene_list(pl)
            if scenes is None:
                if len(pl) > 200:
                    log.warning("ignored 02 02 frame, not a scene list: len %d, head %s", len(pl), bytes(pl[:48]).hex(" "))
                return
            self.scenes = scenes
            self._emit({"t": "scenes", "scenes": self.scenes})
            return
        # Scene rename record: 00 02 18 <id> 40 00 00 <name:16>
        if len(pl) >= 23 and pl[0] == 0x00 and pl[1] == 0x02 and pl[2] == 0x18 and pl[4] & 0xF0 == 0x40:
            sid = pl[3] | ((pl[4] & 0x0F) << 8)
            raw = pl[7:23].split(b"\0", 1)[0]
            name = raw.decode("ascii", "replace").rstrip()
            # A real name, not a status frame that happens to match.
            if name and sid < SCENE_COUNT and all(0x20 <= c < 0x7F for c in raw):
                self.scenes[sid] = name
                self._emit({"t": "scene", "n": sid + 1, "name": name})
            return
        # Channel name / colour records (18 18 <type> 00 <addr> ...), same layout MixPad sends.
        if pl[0] == 0x18 and pl[1] == 0x18:
            strip = self.reg.channel_at(pl[4])
            if strip is None:
                return
            if pl[2] in (0x0C, 0x07):
                name = pl[7:14].split(b"\0", 1)[0].decode("ascii", "replace")
                if name:
                    self.names[strip.id] = name
                    self._emit({"t": "name", "s": strip.id, "v": name})
            elif pl[2] == 0x0D and len(pl) >= 12:
                rgb = f"#{pl[7]:02x}{pl[8]:02x}{pl[9]:02x}" if pl[11] else None
                self.colors[strip.id] = rgb
                self._emit({"t": "color", "s": strip.id, "v": rgb})

    # ── scenes ──────────────────────────────────────────────────────────────

    def _on_scene_dsp(self, d: p.Dsp) -> None:
        if self.monitor_on:
            self._mon("RX", d.encode(), "scene")
        num = (d.ch | (d.mod << 8)) + 1
        if d.reg == 0x1C and d.val == 0xFFFF:  # scene recalled
            self.scene_current = num
            # A recall changes parameters without broadcasting them: re-read from the next blobs.
            self._blob_raw.clear()
            self._t_live.clear()
            self._t_local.clear()
            self._last_blob = None
            for s in self.reg.strips:
                for prm in self.reg.params_for(s):
                    if prm.blob is None:
                        self._store(s, prm.key, None)  # no read-back path: unknown until touched
            self._emit({"t": "sceneState", "current": num, "selected": self.scene_selected})
        elif d.reg == 0x1B and d.val == 0xFFFF:  # cursor moved
            self.scene_selected = num
            if self._pending_go and self._pending_go[0] == num - 1:
                self._send_go()
            self._emit({"t": "sceneState", "current": self.scene_current, "selected": num})
        elif d.reg == 0x1A:  # deleted: f7 02 02 1a <id lo> <0x20 | id hi> 00 00
            sid = d.ch | ((d.mod & 0x0F) << 8)
            if sid < SCENE_COUNT:
                self.scenes[sid] = None
                self._emit({"t": "scene", "n": sid + 1, "name": None})

    @staticmethod
    def _sid(n: int) -> int:
        return max(1, min(SCENE_COUNT, int(n))) - 1

    def scene_select(self, n: int) -> None:
        sid = self._sid(n)
        self._send(p.raw_dsp(0x02, 0x02, 0x1B, sid & 0xFF, sid >> 8, 0xFF, 0xFF))

    def scene_recall(self, n: int) -> None:
        """Select, wait for the desk's echo (250 ms fallback), then send plain GO.

        0x13 is the desk's GO key: it recalls the scene under the desk cursor (SQ6 fw 1.6).
        """
        sid = self._sid(n)
        if self._pending_go:
            self._pending_go[1].cancel()
        handle = asyncio.get_running_loop().call_later(0.25, self._send_go)
        self._pending_go = (sid, handle)
        self.scene_select(n)

    def _send_go(self) -> None:
        if not self._pending_go:
            return
        self._pending_go[1].cancel()
        self._pending_go = None
        self._send(p.raw_dsp(0x00, 0x02, 0x13, 0x00, 0x00, 0x00, 0x00))

    def _scene_write_ok(self, sid: int, what: str) -> bool:
        """The desk's own store / rename / delete notices put the high part of the scene id in the
        low nibble of the flag byte (scene 297 = id 0x128 -> 28 21). The commands are built the
        same way, but that is by analogy: until one write above scene 256 has been confirmed on a
        real desk, refuse it rather than risk landing on another scene (297 -> 41)."""
        if sid <= 0xFF or WIDE_SCENE_WRITES:
            return True
        log.warning("scene %s refused for scene %d: only scenes 1-256 are supported", what, sid + 1)
        self._emit({"t": "toast", "text": f"Scene {what} from the app works for scenes 1-256 only. Use the desk for scene {sid + 1}."})
        return False

    def scene_store(self, n: int) -> None:
        sid = self._sid(n)
        if not self._scene_write_ok(sid, "store"):
            return
        self._send(p.raw_dsp(0x00, 0x02, 0x1B, sid & 0xFF, sid >> 8, 0xFF, 0xFF))
        frame = p.raw_dsp(0x00, 0x02, 0x0C, sid & 0xFF, 0x20 | (sid >> 8), 0x00, 0x00)
        asyncio.get_running_loop().call_later(0.2, self._send, frame)
        if self.scenes[sid] is None:
            self.scenes[sid] = ""
            self._emit({"t": "scene", "n": sid + 1, "name": ""})
        asyncio.get_running_loop().call_later(0.6, self._send, bytes(SCENE_LIST_REQ))

    def scene_delete(self, n: int) -> None:
        sid = self._sid(n)
        if not self._scene_write_ok(sid, "delete"):
            return
        self._send(p.raw_dsp(0x00, 0x02, 0x17, sid & 0xFF, 0x20 | (sid >> 8), 0x00, 0x00))
        self.scenes[sid] = None
        self._emit({"t": "scene", "n": sid + 1, "name": None})

    def scene_rename(self, n: int, name: str) -> None:
        sid = self._sid(n)
        if not self._scene_write_ok(sid, "rename"):
            return
        clean = name.encode("ascii", "ignore")[:16]
        payload = bytes((0x00, 0x02, 0x18, sid & 0xFF, 0x40 | (sid >> 8), 0x00, 0x00)) + clean.ljust(17, b"\0")
        self._send(p.encode_frame(p.Sub.CHANNEL_INFO, payload))
        self.scenes[sid] = clean.decode()
        self._emit({"t": "scene", "n": sid + 1, "name": self.scenes[sid]})

    # ── talkback ────────────────────────────────────────────────────────────

    def _set_talk(self, on: bool) -> None:
        if self.talk != on:
            self.talk = on
            self._emit({"t": "talk", "v": on})

    def _on_talk_key(self, down: bool) -> None:
        """The desk only reports its talk KEY going down/up, so infer the state like the desk does."""
        now = time.monotonic()
        if down:
            self._talk_key = (now, self.talk is True)
            self._set_talk(True)
        elif self._talk_key:
            at, was_on = self._talk_key
            self._talk_key = None
            self._set_talk((now - at) < TALK_LATCH_S and not was_on)

    def talk_set(self, on: bool) -> None:
        self._talk_key = None
        self._set_talk(on)
        self._send(p.Dsp(0x08, 0x0B, 0x10, 0x00, 0x00, 1 if on else 0).encode())

    # ── names, colours, patching ────────────────────────────────────────────

    def set_name(self, strip_id: str, name: str) -> None:
        strip = self.reg.by_id.get(strip_id)
        if strip is None or strip.kind in ("dca", "mg"):
            return
        clean = name.encode("ascii", "ignore")[:6]  # the MixPad record holds 6 characters
        base = bytearray(14)
        base[0] = base[1] = 0x18
        base[4] = strip.addr
        base[7 : 7 + len(clean)] = clean
        for rec_type in (0x0C, 0x07):
            base[2] = rec_type
            self._send(p.encode_frame(p.Sub.CHANNEL_INFO, bytes(base)))
        self.names[strip.id] = clean.decode() or strip.label
        self._emit({"t": "name", "s": strip.id, "v": self.names[strip.id]})

    def set_color(self, strip_id: str, rgb: str | None) -> None:
        """rgb = '#rrggbb' or None for off. Colours cannot be read back from the desk."""
        strip = self.reg.by_id.get(strip_id)
        if strip is None or strip.kind in ("dca", "mg"):
            return
        rec = bytearray(15)
        rec[0] = rec[1] = 0x18
        rec[2] = 0x0D
        rec[4] = strip.addr
        if rgb:
            try:
                rec[7:10] = bytes.fromhex(rgb.lstrip("#"))[:3]
            except ValueError:
                return
            rec[11] = 0x01
        self._send(p.encode_frame(p.Sub.CHANNEL_INFO, bytes(rec)))
        self.colors[strip.id] = rgb or None
        self._emit({"t": "color", "s": strip.id, "v": rgb or None})

    def strip_assign(self, layer: int, slot: int, strip_id: str | None) -> None:
        """Put a channel or DCA on a fader strip, or clear the strip (Setup > Surface > Strip Assign).

        Captured from an SQ-5 while strips were dragged on the console:
          f7 48 09 21 <slot> <layer> <type> <id>   type 1 = channel address, 2 = DCA number, 0 0 = empty
        """
        if not (0 <= layer < pm.LAYER_COUNT and 0 <= slot < pm.LAYER_SLOTS):
            return
        strip = self.reg.by_id.get(strip_id) if strip_id else None
        if strip_id and (strip is None or strip.kind in ("mg", "sys")):
            return
        kind, ident = (0, 0) if strip is None else (2, strip.index - 1) if strip.kind == "dca" else (1, strip.addr)
        if self._send(p.raw_dsp(0x48, 0x09, 0x21, slot, layer, kind, ident)) and self.layers is not None:
            # Show it at once; the next state blob confirms it or puts the desk's truth back.
            self.layers = [row[:] for row in self.layers]
            self.layers[layer][slot] = strip.id if strip else None
            self._emit({"t": "layers", "v": self.layers})
            self._reread_until = time.monotonic() + BLOB_GUARD_S + 2.5

    def soft_assign(self, key: int, code: int, strip_id: str | None) -> None:
        """Assign a function to a soft key (Setup > Surface > Soft Controls, then Apply).

        Captured from an SQ-5 while each function was applied on the console:
          f7 52 20 0c <key> <function> <sub option> <option>
        Only functions whose option is decoded can be assigned (pm.SOFT_OPTION).
        """
        want = pm.SOFT_OPTION.get(code)
        if want is None or not 0 <= key < pm.SOFT_KEYS:
            return
        arg = 0
        if want:
            strip = self.reg.by_id.get(strip_id or "")
            if strip is None or strip.kind != want:
                return
            arg = strip.addr if want == "mix" else strip.index - 1
        if self._send(p.raw_dsp(0x52, 0x20, 0x0C, key, code, 0, arg)):
            self._reread_until = time.monotonic() + BLOB_GUARD_S + 2.5  # the state blob shows the result

    def patch_input(self, source: str, socket: int, strip_id: str) -> None:
        strip = self.reg.by_id.get(strip_id)
        if strip is not None and source == "none":
            # Unassign, as captured on an Aux's Mix Ext In: f7 38 0b 0c 00 00 <ch> 20
            self._send(p.raw_dsp(0x38, 0x0B, 0x0C, 0x00, 0x00, strip.addr, 0x20))
            return
        if strip is None or source not in PATCH_IN_SOURCES:
            return
        self._send(p.raw_dsp(0x0B, 0x0B, 0x0D, (int(socket) - 1) & 0xFF, PATCH_IN_SOURCES[source], strip.addr, 0x20))

    def patch_output(self, strip_id: str, dest: str, socket: int) -> None:
        strip = self.reg.by_id.get(strip_id)
        if strip is None or dest not in PATCH_OUT_DESTS:
            return
        code = PATCH_OUT_DESTS[dest]
        dst = (0x13 + int(socket)) if dest == "me" else int(socket) - 1
        self._send(p.raw_dsp(0x0B, 0x0B, 0x0D, strip.addr, 0x0F, dst & 0xFF, code))

    # ── dummy-mode meters ───────────────────────────────────────────────────

    async def _dummy_meters(self) -> None:
        while True:
            await asyncio.sleep(1 / METER_HZ)
            if self.dummy is not None and self.conn["status"] == "online":
                self._emit({"t": "m", **self.dummy.meters()})


SCENE_LIST_REQ = p.raw_dsp(0x02, 0x02, 0x20, 0xFF, 0xFF, 0xFF, 0xFF)
