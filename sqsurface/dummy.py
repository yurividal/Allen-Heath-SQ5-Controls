"""Simulated SQ desk for practice mode.

Speaks the same TCP protocol as the real desk (handshake, keepalive -> ParamData blob,
DSP echo, scene list / recall / store / delete / rename), so dummy mode exercises the exact
code path used against hardware. Deliberate differences from a real desk:
  - parameters with no known blob offset are pushed as DSP frames after subscribe and after a
    scene recall, so every control has a value (a real desk leaves them unknown until touched);
  - meters are synthesised and handed over in-process (the real UDP meter format is undecoded).
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import math
import random
import time
from typing import Any

from . import params as pm
from . import protocol as p
from .params import NAME_LEN, Param, Registry, Strip

log = logging.getLogger("sqsurface.dummy")

INPUT_NAMES = [
    "Kick", "Snare", "HiHat", "Tom 1", "Tom 2", "OH L", "OH R", "Bass",
    "Gtr 1", "Gtr 2", "Keys L", "Keys R", "Vox 1", "Vox 2", "Vox 3", "Lead",
]  # fmt: skip
MIX_NAMES = ["Wedge1", "Wedge2", "Wedge3", "Wedge4", "IEM 1", "IEM 2", "IEM 3", "IEM 4", "Drums", "Band", "Vocals", "Subs"]
SCENE_NAMES = {0: "Line Check", 1: "Soundcheck", 2: "Walk In", 3: "Song 1", 4: "Song 2", 9: "Encore"}
# Source level (dB on the channel meter at +28 dB gain) and pulse rate (Hz; 0 = sustained).
SOURCES = [(4, 2.0), (2, 1.0), (-8, 4.0), (-4, 0.5), (-5, 0.33), (-10, 4.0), (-10, 4.0), (0, 0),
           (-6, 0), (-7, 0), (-9, 0), (-9, 0), (-3, 0.25), (-12, 0.2), (-14, 0.15), (1, 0.3)]  # fmt: skip


class DummyDesk:
    def __init__(self, reg: Registry) -> None:
        self.reg = reg
        self.blob = bytearray(p.PARAM_BLOB_LEN)
        self.extra: dict[tuple[str, str], int] = {}  # (strip id, key) -> wire value, params without blob offset
        self.scenes: list[tuple[bool, str]] = [(False, "")] * 300
        self.snaps: dict[int, tuple[bytes, dict[tuple[str, str], int]]] = {}
        self.cursor = 0
        self._server: asyncio.Server | None = None
        self._clients: set[asyncio.StreamWriter] = set()
        self._t0 = time.monotonic()
        self._rng = random.Random(5)
        self._init_state()

    # ── state ───────────────────────────────────────────────────────────────

    def _has_blob(self, s: Strip, prm: Param) -> bool:
        return prm.blob is not None and not (prm.blob.region == "pre" and s.addr >= 48)

    def _put(self, s: Strip, prm: Param, raw: int) -> None:
        if not self._has_blob(s, prm):
            self.extra[(s.id, prm.key)] = raw
            return
        assert prm.blob is not None
        off, fmt = prm.blob_offset(s), prm.blob.fmt
        if fmt == "u16":
            self.blob[off : off + 2] = (raw & 0xFFFF).to_bytes(2, "little")
        elif fmt == "u8":
            self.blob[off] = raw & 0xFF
        else:
            shift, mask = pm.blob_field(fmt)
            self.blob[off] = (self.blob[off] & ~(mask << shift)) | ((min(raw, mask) if mask > 1 else (1 if raw else 0)) << shift)

    def _raw(self, s: Strip, prm: Param) -> int:
        if not self._has_blob(s, prm):
            return self.extra.get((s.id, prm.key), prm.codec.to_wire(prm.default))
        assert prm.blob is not None
        off, fmt = prm.blob_offset(s), prm.blob.fmt
        if fmt == "u16":
            return self.blob[off] | (self.blob[off + 1] << 8)
        if fmt == "u8":
            return self.blob[off]
        shift, mask = pm.blob_field(fmt)
        return (self.blob[off] >> shift) & mask

    def get(self, strip_id: str, key: str) -> Any:
        s = self.reg.by_id[strip_id]
        prm = self.reg.param(s, key)
        assert prm is not None
        return prm.codec.from_wire(self._raw(s, prm))

    def set(self, strip_id: str, key: str, value: Any) -> None:
        s = self.reg.by_id[strip_id]
        prm = self.reg.param(s, key)
        assert prm is not None
        self._put(s, prm, prm.codec.to_wire(value))

    def _set_name(self, s: Strip, name: str) -> None:
        base = 884 + s.addr * 336
        self.blob[base : base + 8] = name.encode("ascii", "ignore")[:7].ljust(8, b"\0")

    def _set_color(self, s: Strip, rgb: bytes | None) -> None:
        base = 884 + s.addr * 336
        self.blob[base + pm.CH_COLOR_OFF : base + pm.CH_COLOR_OFF + 3] = rgb or b"\0\0\0"
        self.blob[base + pm.CH_COLOR_FLAG] = 1 if rgb else 0

    def _set_surface_tables(self) -> None:
        """Input sources, output patch and SoftKeys, laid out like a factory-reset desk."""
        for i in range(48):  # Ip1-48 from local sockets 1-48
            o = 884 + i * 336
            self.blob[o + pm.CH_SRC_OFF : o + pm.CH_SRC_OFF + 3] = bytes((i, 0, 1))
            if i < 16:  # practice grouping: Ip1-8 in Mute Group 1 and DCA 1, Ip9-16 in Mute Group 2 and DCA 2
                self.blob[o + pm.CH_DCA_MASK] = self.blob[o + pm.CH_MG_MASK] = 1 << (i // 8)
        self.blob[pm.OUT_PATCH_MARK : pm.OUT_PATCH_MARK + 4] = b"\x07\xa5\xa5\xa5"
        for slot in range(12):  # Aux 1-10 on outputs 1-10, LR on 11-12
            src, kind = (0x58 + slot, 0x0F) if slot < 10 else (0x68, 0x0F + slot - 10)
            o = pm.OUT_PATCH_BASE + slot * 4
            self.blob[o : o + 4] = bytes((src, 0, kind, 0xFE))
        # FX rack: two reverbs, a tap delay and a doubler, like a desk's default first four slots.
        self.blob[pm.FX_MARK : pm.FX_MARK + 4] = b"\x0d\xa5\xa5\xa5"
        rack = [(0x02, "Plate Vocal"), (0x23, "Stereo Tap Vocal"), (0x02, "Hall Large"), (0x09, "ADT Classic"), (0, ""), (0, ""), (0, ""), (0, "")]
        for u, (code, name) in enumerate(rack):
            o = pm.FX_BASE + u * pm.FX_STRIDE
            self.blob[o : o + 2] = bytes((2, code))
            self.blob[o + 2 : o + 2 + len(name)] = name.encode()
            if code:
                for i in range(12):
                    self.blob[o + 22 + i * 2 : o + 24 + i * 2] = (0x8000 + (0x10 if i in (4, 6) else 0x80)).to_bytes(2, "little")
        self.blob[pm.FX_TAP : pm.FX_TAP + 2] = (500).to_bytes(2, "little")
        self.blob[pm.SOFT_MARK : pm.SOFT_MARK + 4] = b"\x0a\xa5\xa5\xa5"
        for key in range(6):  # Mute Groups 1-6, then unassigned, then Global Tap Tempo
            self.blob[pm.SOFT_BASE + key * 8 : pm.SOFT_BASE + key * 8 + 4] = bytes((key, 0, pm.SOFT_FN_MG, 0))
        self.blob[pm.SOFT_BASE + 7 * 8 + 2] = pm.SOFT_FN_TAP

    def _set_layers(self) -> None:
        """A plausible strip layout: inputs on A-C, FX and DCAs on D, mixes and LR on E."""
        ids = [
            [f"ip{i}" for i in range(1, 17)], [f"ip{i}" for i in range(17, 33)], [f"ip{i}" for i in range(33, 49)],
            [f"fxs{i}" for i in range(1, 5)] + [f"fxr{i}" for i in range(1, 5)] + [f"dca{i}" for i in range(1, 9)],
            [f"mix{i}" for i in range(1, 13)] + [None, None, None, "lr"], [],
        ]  # fmt: skip
        for n, row in enumerate(ids):
            o = pm.LAYER_BASE + n * pm.LAYER_STRIDE
            self.blob[o] = 0xFF
            for i, sid in enumerate(row):
                if sid is None:
                    continue
                s = self.reg.by_id[sid]
                self.blob[o + 1 + i * 3 : o + 3 + i * 3] = bytes((2, s.index - 1)) if s.kind == "dca" else bytes((1, s.addr))

    def _init_state(self) -> None:
        for s in self.reg.strips:
            for prm in self.reg.params_for(s):
                self._put(s, prm, prm.codec.to_wire(prm.default))
        self._set_layers()
        self._set_surface_tables()
        for s in self.reg.strips:  # no input is in a gang
            if s.kind in ("ip", "st"):
                self.blob[884 + s.addr * 336 + pm.CH_GANG] = 0xFF
        palette = {"ip": b"\x00\x00\xff", "mix": b"\xff\xff\x00", "lr": b"\xff\x00\x00", "fxr": b"\x00\xff\xff", "fxs": b"\x00\xff\xff"}
        for s in self.reg.strips:
            if s.kind in palette:
                self._set_color(s, palette[s.kind])
        for i in (13, 14, 15, 16):
            self._set_color(self.reg.by_id[f"ip{i}"], b"\xff\x00\xff")
        # Roughly the desk's "standard reset" values (Reference Guide 17.1), plus a small band mix.
        for i in range(1, 49):
            sid = f"ip{i}"
            self.set(sid, "gain", 28)
            self.set(sid, "gate.thr", -30)
            self.set(sid, "comp.thr", -9)
            self.set(sid, "peq.on", True)
        for i, name in enumerate(INPUT_NAMES, start=1):
            sid = f"ip{i}"
            self._set_name(self.reg.by_id[sid], name)
            self.set(sid, "level", self._rng.choice([-10, -5, -3, 0, 0, 2]))
            self.set(sid, "pan", self._rng.choice([-40, -20, 0, 0, 0, 20, 40]))
            self.set(sid, "hpf.on", i not in (1, 8))
            for m in range(1, 9):
                self.set(sid, f"send.{m}", self._rng.choice([p.LEVEL_OFF, -20, -10, -6, 0]))
            if i >= 13:
                self.set(sid, "fxsend.1", -12)
                self.set(sid, "comp.on", True)
                self.set(sid, "phantom", True)
        for i, name in enumerate(MIX_NAMES, start=1):
            self._set_name(self.reg.by_id[f"mix{i}"], name)
            self.set(f"mix{i}", "level", 0)
            self.set(f"mix{i}", "peq.on", True)
        self.set("lr", "level", 0)
        self.set("lr", "peq.on", True)
        for i in range(1, 5):
            self.set(f"fxr{i}", "level", -10 if i == 1 else p.LEVEL_OFF)
        for sid, name in SCENE_NAMES.items():
            self.scenes[sid] = (True, name)
            self.snaps[sid] = (bytes(self.blob), dict(self.extra))

    # ── TCP server ──────────────────────────────────────────────────────────

    async def start(self) -> int:
        self._server = await asyncio.start_server(self._serve, "127.0.0.1", 0)
        port: int = self._server.sockets[0].getsockname()[1]
        log.info("dummy desk listening on 127.0.0.1:%d", port)
        return port

    async def stop(self) -> None:
        if self._server is not None:
            self._server.close()
            for w in list(self._clients):
                w.close()
            with contextlib.suppress(Exception):
                await self._server.wait_closed()
            self._server = None

    def _broadcast(self, data: bytes) -> None:
        for w in self._clients:
            w.write(data)

    async def _serve(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        framer = p.Framer()
        self._clients.add(writer)
        try:
            while chunk := await reader.read(65536):
                for item in framer.feed(chunk):
                    if isinstance(item, p.Dsp):
                        self._on_dsp(item)
                    else:
                        self._on_frame(item, writer)
                await writer.drain()
        except (ConnectionError, asyncio.CancelledError):
            pass
        finally:
            self._clients.discard(writer)
            writer.close()

    def _on_frame(self, f: p.Frame, w: asyncio.StreamWriter) -> None:
        if f.sub == p.Sub.METER_SUB:
            w.write(p.encode_frame(p.Sub.METER_SUB, (51324).to_bytes(2, "little")))
        elif f.sub == p.Sub.ACK:
            w.write(p.encode_frame(p.Sub.VERSION, bytes((0x01, 1, 6, 0, 0, 0))))
        elif f.sub == p.Sub.STATE_ACK:
            w.write(p.encode_frame(p.Sub.INIT_STATE))
        elif f.sub == p.Sub.TYPE_REQ:
            w.write(p.encode_frame(p.Sub.TYPE_RESP, b"\x01\x00"))
        elif f.sub == p.Sub.SUBSCRIBE:
            w.write(p.encode_frame(p.Sub.PARAM_DATA, bytes(self.blob)))
            w.write(self._extras_dump())
        elif f.sub == p.Sub.KEEPALIVE:
            w.write(p.encode_frame(p.Sub.PARAM_DATA, bytes(self.blob)))
        elif f.sub == p.Sub.CHANNEL_INFO:
            self._on_info(f.payload)

    def _extras_dump(self) -> bytes:
        """Dummy-only courtesy: DSP frames for every parameter that has no blob read-back."""
        out = bytearray()
        for s in self.reg.strips:
            for prm in self.reg.params_for(s):
                if not self._has_blob(s, prm):
                    out += p.Dsp(prm.b0, prm.cat, prm.reg, s.addr, prm.mod, self._raw(s, prm)).encode()
        return bytes(out)

    def _scene_list(self) -> bytes:
        body = bytearray((0x02, 0x02, 0x21, 0, 0, 0, 0))
        for stored, name in self.scenes:
            body += bytes((0x07 if stored else 0x00,)) + name.encode("ascii", "ignore")[:16].ljust(16, b"\0") + b"\0"
        return p.encode_frame(p.Sub.CHANNEL_INFO, bytes(body))

    def _on_info(self, pl: bytes) -> None:
        if len(pl) >= 23 and pl[:3] == b"\x00\x02\x18":  # scene rename
            sid = pl[3] | ((pl[4] & 0x0F) << 8)
            name = pl[7:23].split(b"\0", 1)[0].decode("ascii", "replace")
            self.scenes[sid] = (True, name)
            self.snaps.setdefault(sid, (bytes(self.blob), dict(self.extra)))
            self._broadcast(p.encode_frame(p.Sub.CHANNEL_INFO, pl))
        elif len(pl) >= 14 and pl[:2] == b"\x18\x18":  # channel name / colour
            strip = self.reg.channel_at(pl[4])
            if strip is not None and pl[2] == 0x0C:
                self._set_name(strip, pl[7:14].split(b"\0", 1)[0].decode("ascii", "replace"))
            elif strip is not None and pl[2] == 0x0D and len(pl) >= 12:
                self._set_color(strip, pl[7:10] if pl[11] else None)
            self._broadcast(p.encode_frame(p.Sub.CHANNEL_INFO, pl))

    def _on_dsp(self, d: p.Dsp) -> None:
        if d.cat == 0x02:
            self._on_scene(d)
            return
        if d.cat == 0x09 and d.reg == 0x21:  # strip assign: [slot][layer][type][id]
            if d.mod < pm.LAYER_COUNT and d.ch < pm.LAYER_SLOTS:
                o = pm.LAYER_BASE + d.mod * pm.LAYER_STRIDE + 1 + d.ch * 3
                self.blob[o : o + 2] = bytes((d.val & 0xFF, d.val >> 8))
                self._broadcast(d.encode())
            return
        if d.cat == 0x17 and d.reg == 0x0C:  # FX parameter: [unit][parameter][value]
            if d.ch < pm.FX_UNITS and d.mod < pm.FX_PARAMS:
                o = pm.FX_BASE + d.ch * pm.FX_STRIDE + 22 + d.mod * 2
                self.blob[o : o + 2] = d.val.to_bytes(2, "little")
                self._broadcast(d.encode())
            return
        if d.cat == 0x20 and d.reg == 0x0C:  # soft key assign: [key][function][sub option][option]
            if d.ch < pm.SOFT_KEYS:
                o = pm.SOFT_BASE + d.ch * 8
                self.blob[o : o + 4] = bytes((d.val >> 8, 0, d.mod, d.val & 0xFF))
                self._broadcast(d.encode())
            return
        hit = self.reg.resolve_sys(d) or self.reg.resolve(d)
        if hit is None:
            return  # e.g. talk key and patching: accepted, nothing to simulate
        strip, prm = hit
        self._put(strip, prm, prm.wire_value(d))
        self._broadcast(d.encode())  # the desk echoes changes to every client, sender included

    def _on_scene(self, d: p.Dsp) -> None:
        if d.reg == 0x20:
            self._broadcast(self._scene_list())
        elif d.reg == 0x1B:  # cursor
            self.cursor = d.ch | (d.mod << 8)
            self._broadcast(p.raw_dsp(0x02, 0x02, 0x1B, d.ch, d.mod, 0xFF, 0xFF))
        elif d.reg == 0x13:  # GO: recall the scene under the cursor
            snap = self.snaps.get(self.cursor)
            if snap is None:
                return
            names = {s.id: bytes(self.blob[884 + s.addr * 336 :][:NAME_LEN]) for s in self.reg.strips if s.kind not in ("dca", "mg")}
            self.blob[:] = snap[0]
            self.extra = dict(snap[1])
            for s in self.reg.strips:  # names are not part of this simulation's scene scope
                if s.id in names:
                    self.blob[884 + s.addr * 336 : 884 + s.addr * 336 + NAME_LEN] = names[s.id]
            self._broadcast(p.raw_dsp(0x02, 0x02, 0x1C, self.cursor & 0xFF, self.cursor >> 8, 0xFF, 0xFF))
            self._broadcast(self._extras_dump())
        elif d.reg == 0x0C:  # store
            sid = d.ch | ((d.mod & 0x0F) << 8)
            self.snaps[sid] = (bytes(self.blob), dict(self.extra))
            if not self.scenes[sid][0]:
                self.scenes[sid] = (True, f"Scene {sid + 1}")
            self._broadcast(self._scene_list())
        elif d.reg == 0x17:  # delete
            sid = d.ch | ((d.mod & 0x0F) << 8)
            self.scenes[sid] = (False, "")
            self.snaps.pop(sid, None)
            self._broadcast(p.raw_dsp(0x02, 0x02, 0x1A, d.ch, d.mod, 0x00, 0x00))

    # ── synthetic meters ────────────────────────────────────────────────────

    def meters(self) -> dict[str, Any]:
        """Channel meter levels in dB (meter scale, 0 = nominal) and gate/comp gain reduction."""
        t = time.monotonic() - self._t0
        lv: dict[str, float] = {}
        gr: dict[str, list[float]] = {}
        post: dict[str, float] = {}
        for i, (base, rate) in enumerate(SOURCES, start=1):
            sid = f"ip{i}"
            env = 0.0
            if rate:
                phase = (t * rate + i * 0.37) % 1.0
                env = -45.0 * min(1.0, phase * 2.2)  # decaying hit
            level = base + env + self._rng.uniform(-1.5, 1.5) + self.get(sid, "gain") - 28 + self.get(sid, "trim")
            g_gr = c_gr = 0.0
            if self.get(sid, "gate.on") and level < self.get(sid, "gate.thr"):
                g_gr = min(30.0, self.get(sid, "gate.depth"))
                level -= g_gr
            if self.get(sid, "comp.on"):
                over = level - self.get(sid, "comp.thr")
                if over > 0:
                    ratio = p.COMP_RATIOS[int(self.get(sid, "comp.ratio"))]
                    c_gr = min(30.0, over * (1 - 1 / ratio))
                    level -= c_gr - self.get(sid, "comp.gain")
            lv[sid] = round(max(-80.0, level), 1)
            gr[sid] = [round(g_gr, 1), round(c_gr, 1)]
            post[sid] = -200.0 if self.get(sid, "mute") else level

        def bus(send_key: str | None, master: str) -> float:
            acc = 0.0
            for sid, level in post.items():
                send = self.get(sid, send_key) if send_key else self.get(sid, "level")
                if send > -90 and level > -150:
                    acc += 10 ** ((level + send) / 10)
            fader = self.get(master, "level")
            if acc <= 0 or fader <= -90 or self.get(master, "mute"):
                return -80.0
            return round(max(-80.0, 10 * math.log10(acc) + fader - 6), 1)

        for m in range(1, 13):
            lv[f"mix{m}"] = bus(f"send.{m}", f"mix{m}")
        lv["lr"] = bus(None, "lr")
        fx = bus("fxsend.1", "fxr1")
        lv["fxr1"] = fx
        return {"v": lv, "gr": gr}
