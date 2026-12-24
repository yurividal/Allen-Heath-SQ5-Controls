"""SQ MixPad wire protocol: framing and value codecs.

Unofficial, reverse-engineered protocol (TCP 51326). Byte layouts and conversion
formulas are taken from two MIT-licensed projects (see THIRD_PARTY_NOTICES.md):
  - hrueger/allen-heath-sq-tools            (SQ-5, fw 1.6 captures)
  - wreutz/companion-module-allenheath-sq-mixpad  (SQ-6, fw 1.6 hardware checks)

Two frame types share the TCP stream:
  header frame : [0x7F][sub:u8][len:u32LE][payload * len]
  DSP frame    : [0xF7][b0][cat][reg][ch][mod][val:u16LE]      (fixed 8 bytes)
"""

from __future__ import annotations

import math
import struct
from dataclasses import dataclass
from enum import IntEnum
from typing import Protocol

MARKER = 0x7F
DSP_MARKER = 0xF7
HEADER_LEN = 6
DSP_LEN = 8

SQ_TCP_PORT = 51326
SQ_DISCOVERY_PORT = 51320
KEEPALIVE_S = 1.0

# ParamData blob size on SQ-5 and SQ-6, fw 1.6. Offsets below are only valid for this size.
PARAM_BLOB_LEN = 97376

# "Fader fully down". JSON has no -Infinity, so the API uses this sentinel instead.
LEVEL_OFF = -100.0
LEVEL_WIRE_MAX = 35328  # +10 dB


class Sub(IntEnum):
    """Header-frame sub types."""

    METER_SUB = 0x00
    ACK = 0x01
    VERSION = 0x02
    KEEPALIVE = 0x03
    PARAM_DATA = 0x04
    CHANNEL_INFO = 0x08
    SUBSCRIBE = 0x0A
    TYPE_REQ = 0x0B
    TYPE_RESP = 0x0C
    SUB_EXTRA1 = 0x0D
    FULL_STATE = 0x0E
    SUB_EXTRA3 = 0x0F
    SUB_EXTRA2 = 0x11
    STATE_ACK = 0x14
    INIT_STATE = 0x15


@dataclass(frozen=True, slots=True)
class Frame:
    """A header frame. DSP frames are delivered as `Dsp` instead."""

    sub: int
    payload: bytes


@dataclass(frozen=True, slots=True)
class Dsp:
    """One 8-byte DSP register frame.

    `b0` is a leading byte that differs between sender and parameter; the desk-side parser
    ignores it on receive, but each setter sends the value seen in the captures.
    """

    b0: int
    cat: int
    reg: int
    ch: int
    mod: int
    val: int

    def encode(self) -> bytes:
        return struct.pack("<BBBBBBH", DSP_MARKER, self.b0, self.cat, self.reg, self.ch, self.mod, self.val & 0xFFFF)

    @classmethod
    def decode(cls, raw: bytes) -> Dsp:
        _, b0, cat, reg, ch, mod, val = struct.unpack("<BBBBBBH", raw)
        return cls(b0, cat, reg, ch, mod, val)

    def hex(self) -> str:
        return self.encode().hex(" ")


def encode_frame(sub: int, payload: bytes = b"") -> bytes:
    return struct.pack("<BBI", MARKER, sub, len(payload)) + payload


def raw_dsp(*b: int) -> bytes:
    """Build a DSP frame from 7 literal bytes (for frames whose last two bytes are not a u16 value)."""
    assert len(b) == 7
    return bytes((DSP_MARKER, *b))


class Framer:
    """Stateful TCP stream splitter."""

    def __init__(self) -> None:
        self._acc = bytearray()

    def reset(self) -> None:
        self._acc.clear()

    def feed(self, chunk: bytes) -> list[Frame | Dsp]:
        acc = self._acc
        acc += chunk
        out: list[Frame | Dsp] = []
        pos = 0
        n = len(acc)
        while n - pos >= HEADER_LEN:
            marker = acc[pos]
            if marker == DSP_MARKER:
                if n - pos < DSP_LEN:
                    break
                out.append(Dsp.decode(bytes(acc[pos : pos + DSP_LEN])))
                pos += DSP_LEN
            elif marker == MARKER:
                length = int.from_bytes(acc[pos + 2 : pos + 6], "little")
                if n - pos < HEADER_LEN + length:
                    break
                out.append(Frame(acc[pos + 1], bytes(acc[pos + HEADER_LEN : pos + HEADER_LEN + length])))
                pos += HEADER_LEN + length
            else:
                # Out of sync: skip to the next plausible marker.
                nxt = -1
                for i in range(pos + 1, n):
                    if acc[i] in (MARKER, DSP_MARKER):
                        nxt = i
                        break
                pos = n if nxt < 0 else nxt
        del acc[:pos]
        return out


# ── Value codecs ────────────────────────────────────────────────────────────


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


class Codec(Protocol):
    kind: str
    lo: float
    hi: float

    def to_wire(self, v: float) -> int: ...
    def from_wire(self, w: int) -> float | bool | int: ...


@dataclass(frozen=True)
class Bool:
    kind: str = "bool"
    lo: float = 0
    hi: float = 1
    on: int = 1  # wire value for "on" (the talkback assign uses 0x0100)
    invert: bool = False  # the desk stores the opposite, e.g. insert "bypass" for the In switch

    def to_wire(self, v: float) -> int:
        return self.on if bool(v) != self.invert else 0

    def from_wire(self, w: int) -> bool:
        return (w != 0) != self.invert


@dataclass(frozen=True)
class Db:
    """256 wire units per dB, 0x8000 = 0 dB (gain, trim, thresholds, PEQ gain, makeup)."""

    lo: float
    hi: float
    kind: str = "db"

    def to_wire(self, v: float) -> int:
        return round(0x8000 + clamp(v, self.lo, self.hi) * 256)

    def from_wire(self, w: int) -> float:
        return round((w - 0x8000) / 256, 2)


@dataclass(frozen=True)
class Level:
    """Fader / send level. Wire 0 = off, 0x8000 = 0 dB, 35328 = +10 dB."""

    lo: float = LEVEL_OFF
    hi: float = 10.0
    kind: str = "level"

    def to_wire(self, v: float) -> int:
        if v <= -90:
            return 0
        return int(clamp(round(0x8000 + v * 256), 1, LEVEL_WIRE_MAX))

    def from_wire(self, w: int) -> float:
        return LEVEL_OFF if w <= 0 else round((w - 0x8000) / 256, 2)


@dataclass(frozen=True)
class Pan:
    """API value -100 (L) .. 0 .. +100 (R). Wire 0..74, centre 37, one step per desk click."""

    lo: float = -100
    hi: float = 100
    kind: str = "pan"

    def to_wire(self, v: float) -> int:
        return round(37 * (1 + clamp(v, -100, 100) / 100))

    def from_wire(self, w: int) -> float:
        return round(clamp(w / 37 - 1, -1, 1) * 100)


@dataclass(frozen=True)
class Freq:
    """wire = -9206 + 15308 * log10(Hz). One desk encoder click = 425 wire units."""

    lo: float
    hi: float
    kind: str = "freq"

    def to_wire(self, v: float) -> int:
        return round(-9206 + 15308 * math.log10(clamp(v, self.lo, self.hi)))

    def from_wire(self, w: int) -> float:
        return round(10 ** ((w + 9206) / 15308), 1)


@dataclass(frozen=True)
class TimeMs:
    """Gate attack / release / hold. wire = 2604.3 * ln(ms) + 17917."""

    lo: float
    hi: float
    kind: str = "time"

    def to_wire(self, v: float) -> int:
        return round(2604.3 * math.log(max(0.001, clamp(v, self.lo, self.hi))) + 17917)

    def from_wire(self, w: int) -> float:
        return round(0.001029 * math.exp(w * 0.0003843), 2)


@dataclass(frozen=True)
class LogTime:
    """Compressor attack / release: logarithmic between two points read off a real SQ-5
    (attack 30 us = 8801, 300 ms = 32633; release 50 ms = 27996, 2 s = 37541; mid points checked)."""

    lo: float
    hi: float
    w_lo: int
    w_hi: int
    kind: str = "time"

    def to_wire(self, v: float) -> int:
        frac = math.log(clamp(v, self.lo, self.hi) / self.lo) / math.log(self.hi / self.lo)
        return round(self.w_lo + frac * (self.w_hi - self.w_lo))

    def from_wire(self, w: int) -> float:
        frac = clamp((w - self.w_lo) / (self.w_hi - self.w_lo), 0, 1)
        return round(self.lo * (self.hi / self.lo) ** frac, 3)


@dataclass(frozen=True)
class DelayMs:
    """Channel delay, 96 wire units (samples at 96 kHz) per ms."""

    lo: float = 0
    hi: float = 341  # the PAFL bus delay runs to 682 ms on the same scale
    kind: str = "delay"

    def to_wire(self, v: float) -> int:
        return round(clamp(v, self.lo, self.hi) * 96)

    def from_wire(self, w: int) -> float:
        return round(w / 96, 2)


@dataclass(frozen=True)
class Scaled:
    """value = wire / div (PEQ width per the reference library: wire = round(Q * 8))."""

    lo: float
    hi: float
    div: float
    kind: str = "scaled"

    def to_wire(self, v: float) -> int:
        return round(clamp(v, self.lo, self.hi) * self.div)

    def from_wire(self, w: int) -> float:
        return round(w / self.div, 3)


@dataclass(frozen=True)
class Enum:
    """Discrete wire code, passed through unchanged (the UI holds the label table)."""

    lo: float
    hi: float
    kind: str = "enum"

    def to_wire(self, v: float) -> int:
        return int(clamp(round(v), self.lo, self.hi))

    def from_wire(self, w: int) -> int:
        return int(w)


# Compressor ratio by wire index 0..40 (read step by step off an SQ6 display, fw 1.6).
# The last entry is infinity (limiter).
COMP_RATIOS: tuple[float, ...] = (
    1, 1.03, 1.05, 1.07, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.3, 2.5, 2.7,
    3, 3.1, 3.5, 3.7, 4, 4.3, 4.5, 4.7, 5, 5.3, 5.5, 5.7, 6, 7, 8, 10, 12, 16, 20, 40, math.inf,
)  # fmt: skip

# HPF slope wire codes -> dB/octave.
HPF_SLOPES: dict[int, int] = {1: 12, 2: 18, 3: 24}

# PEQ band shape codes, read off a real SQ-5: the LF band uses 0 / 6 / 11, the HF band 0 / 7 / 10.
PEQ_SHAPES: dict[int, str] = {0: "Bell", 6: "Shelf", 7: "Shelf", 10: "LPF", 11: "HPF"}
PEQ_SHAPE_ORDER: dict[str, tuple[int, ...]] = {"lf": (0, 6, 11), "hf": (0, 7, 10)}

# PEQ bell width by wire step 1..25: (label on the desk, octaves). Read step by step off a real SQ-5.
PEQ_WIDTHS: tuple[tuple[str, float], ...] = (
    ("1.5", 1.5), ("1.4", 1.4), ("1.3", 1.3), ("1.2", 1.2), ("1.1", 1.1), ("1.0", 1.0), ("0.95", 0.95),
    ("0.9", 0.9), ("0.85", 0.85), ("0.8", 0.8), ("3/4", 0.75), ("0.7", 0.7), ("2/3", 2 / 3), ("0.6", 0.6),
    ("0.55", 0.55), ("0.5", 0.5), ("0.45", 0.45), ("0.4", 0.4), ("1/3", 1 / 3), ("0.3", 0.3), ("1/4", 0.25),
    ("0.2", 0.2), ("1/6", 1 / 6), ("0.13", 0.13), ("1/9", 1 / 9),
)  # fmt: skip

# Compressor side chain filter type codes.
SC_FILTERS: dict[int, str] = {11: "HPF", 8: "BPF", 10: "LPF"}
SC_FILTER_ORDER: tuple[int, ...] = (11, 8, 10)

# Setup > Audio lists (wire codes captured from an SQ-5 while the console was operated).
SIG_TYPES = {0: "Sine", 1: "White noise", 2: "Pink noise", 3: "Band-pass noise"}
# Input to PAFL Source. 3 is confirmed (the desk's resting value); 0 / 2 / 4 are in the order the
# options were tapped on the console.
PAFL_SOURCES = {0: "Post Preamp", 2: "Post PEQ", 4: "Post Compressor", 3: "Post Delay/AMM"}
PAFL_SOURCE_ORDER = [0, 2, 4, 3]
DELAY_UNITS = {0: "Milliseconds (ms)", 1: "Metres (m)", 2: "Feet (ft)", 3: "Samples"}
