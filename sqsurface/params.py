"""Strip registry and parameter table: the single source of truth that maps
(strip, key) <-> DSP frame <-> ParamData blob offset.

Confidence per the reference projects (see README "Protocol coverage"):
  confirmed on hardware : mute, level, pan, gain, 48V, HPF on/freq, gate on, comp on/ratio,
                          PEQ on + band gain/freq, insert on, mute groups, scenes, input patch
  from SQ-5 captures    : everything else in this table
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import protocol as p

# ── Strips ──────────────────────────────────────────────────────────────────


@dataclass(frozen=True, slots=True)
class Strip:
    id: str
    kind: str  # ip | st | fxr | grp | mix | lr | fxs | mtx | dca | mg
    index: int  # 1-based within its kind
    addr: int  # wire address (the `ch` byte)
    label: str


def _build_strips(dca_base: int) -> list[Strip]:
    s: list[Strip] = []
    s += [Strip(f"ip{i}", "ip", i, i - 1, f"Ip{i}") for i in range(1, 49)]  # 0x00-0x2f confirmed
    s += [Strip(f"st{i}", "st", i, 0x30 + i - 1, f"St{i}") for i in range(1, 4)]  # inferred upstream
    s += [Strip(f"fxr{i}", "fxr", i, 0x40 + i - 1, f"FX{i}Ret") for i in range(1, 9)]  # 1-4 confirmed
    # Groups 0x48.. and matrix 0x73.. come from the talkback routing ids; FX send masters 0x6b..
    # were seen in an SQ-5 layer table next to the FX returns. Parameters on these are unverified.
    s += [Strip(f"grp{i}", "grp", i, 0x48 + i - 1, f"Grp{i}") for i in range(1, 13)]
    s += [Strip(f"mix{i}", "mix", i, 0x58 + i - 1, f"Aux{i}") for i in range(1, 13)]  # confirmed
    s += [Strip("lr", "lr", 1, 0x68, "LR")]  # confirmed
    s += [Strip(f"fxs{i}", "fxs", i, 0x6B + i - 1, f"FX{i}Snd") for i in range(1, 5)]
    s += [Strip(f"mtx{i}", "mtx", i, 0x73 + i - 1, f"Mtx{i}") for i in range(1, 4)]
    # DCA and mute-group ids live in their own address space (dedicated registers).
    s += [Strip(f"dca{i}", "dca", i, dca_base + i - 1, f"DCA{i}") for i in range(1, 9)]
    s += [Strip(f"mg{i}", "mg", i, i - 1, f"MGrp{i}") for i in range(1, 9)]
    return s


# ── Parameters ──────────────────────────────────────────────────────────────

IN = frozenset({"ip", "st"})
CH = frozenset({"ip", "st", "fxr"})  # things that feed mixes
BUS = frozenset({"mix", "lr", "grp", "fxs", "mtx"})
ALL = CH | BUS


@dataclass(frozen=True, slots=True)
class Blob:
    """Where a parameter sits in the 97376-byte ParamData blob.

    region: 'blk' = 884 + addr*336, 'sec' = 43520 + addr*300, 'pre' = 80028 + addr*4,
            'mg' = 42652 + n*24, 'dca' = 41880 + n*24   (n = 0-based group number)
    fmt:    'u16' | 'u8' | 'bitN'
    """

    region: str
    off: int
    fmt: str


REGION_BASE: dict[str, tuple[int, int]] = {
    "blk": (884, 336),
    "sec": (43520, 300),
    "pre": (80028, 4),
    "mg": (42652, 24),
    "dca": (41880, 24),
}
# Record layouts read from an SQ-5 (fw 1.6) blob:
#   channel block : name[8] ... +16 rgb[3], +20 colour-set flag
#   DCA record    : +0 rgb[3], +4 colour-set flag, +8 level u16, +10 mute, +11 name[8]
#   Mute group rec: +8 on, +9 name[8]
CH_COLOR_OFF, CH_COLOR_FLAG = 16, 20
CH_DCA_MASK, CH_MG_MASK = 316, 320  # membership bits: bit 0 = DCA 1 / Mute Group 1
GRP_COLOR_FLAG = 4
GRP_NAME_OFF = {"dca": 11, "mg": 9}
CH_BLOCKS = 0x7A  # channel blocks exist for addresses 0x00..0x79
# Surface layers: 0xff marker then 32 slots of [type, id, 0]; type 1 = channel address, 2 = DCA.
LAYER_BASE, LAYER_STRIDE, LAYER_SLOTS, LAYER_COUNT = 104, 97, 32, 6
# Input source of a channel: blk+24 socket (u16, 0-based), blk+26 source type (same codes as the
# input patch command: 1 Local, 2 SLink, 3 USB, 4 I/O Port).
CH_SRC_OFF, CH_SRC_TYPE = 24, 26
SRC_NAMES = {1: "Local", 2: "SLink", 3: "USB", 4: "I/O Port"}
# The preamp table (region 'pre') is indexed by socket, not by channel: local sockets first, then
# the SLink sockets from entry 59. Preamp commands carry [socket][source type] where channel
# commands carry [channel][mod]. Both confirmed on an SQ-5 with a stage box:
#   f7 08 0c 0c 0b 02 vv vv = gain of SLink socket 12, which moved table entry 70.
# USB and unpatched channels have no preamp.
PRE_BASE = {1: 0, 2: 59}


def preamp_socket(blob: bytes, addr: int) -> tuple[int, int] | None:
    """(source type, 0-based socket) feeding the channel at `addr`, if that source has a preamp."""
    o = 884 + addr * 336
    kind = blob[o + CH_SRC_TYPE]
    return (kind, blob[o + CH_SRC_OFF] | (blob[o + CH_SRC_OFF + 1] << 8)) if kind in PRE_BASE else None
# Output patch: section 07, slots of [source u16, type, 0xfe]. type 0x0f / 0x10 = L / R output of
# the channel at address `source`, 1 = local input socket (tie line), 0 = unpatched.
# Slots 0-11 are the 12 local XLR outputs (inferred); the meaning of higher slots is not mapped.
OUT_PATCH_MARK, OUT_PATCH_BASE, OUT_PATCH_SLOTS = 81288, 81292, 436
# SoftKeys: section 0a, 16 keys of [option u16, function u16, 0 x4]. Function codes are inferred
# from the factory layout (Mute Groups on 1-6, Global Tap Tempo on 8): 2 = Mute Group, 0x14 = Tap.
SOFT_MARK, SOFT_BASE, SOFT_KEYS = 83096, 83100, 16
SOFT_FN_NONE, SOFT_FN_MG, SOFT_FN_TAP = 0, 2, 0x14
NAME_LEN = 16  # name field at blk+0


@dataclass(frozen=True, slots=True)
class Param:
    key: str
    b0: int
    cat: int
    reg: int
    mod: int
    codec: p.Codec
    kinds: frozenset[str]
    blob: Blob | None = None
    default: float | bool | int = 0  # dummy desk + UI fallback when the desk value is unknown
    label: str = ""

    def frame(self, addr: int, value: float | bool) -> p.Dsp:
        return p.Dsp(self.b0, self.cat, self.reg, addr, self.mod, self.codec.to_wire(value))

    def blob_offset(self, strip: Strip) -> int:
        assert self.blob is not None
        base, stride = REGION_BASE[self.blob.region]
        # DCA / mute-group records are indexed by group number, not by wire address.
        n = strip.index - 1 if self.blob.region in ("dca", "mg") else strip.addr
        return base + n * stride + self.blob.off


BOOL = p.Bool()
LEVEL = p.Level()


def _params() -> list[Param]:
    P = Param
    out: list[Param] = [
        # ── fader / mute / pan / PAFL ──
        P("mute", 0x07, 0x07, 0x0C, 0x00, BOOL, ALL, Blob("blk", 332, "bit1"), False, "Mute"),
        P("level", 0x07, 0x07, 0x0E, 0x20, LEVEL, ALL, Blob("sec", 96, "u16"), p.LEVEL_OFF, "Fader"),
        P("pan", 0x08, 0x07, 0x10, 0x20, p.Pan(), ALL, Blob("sec", 98, "u8"), 0, "Pan"),
        # Assignment to Main LR: same on/off register as the aux sends, by analogy (write unverified).
        P("lron", 0x09, 0x07, 0x0D, 0x20, BOOL, CH, Blob("sec", 100, "bit1"), True, "LR On"),
        P("pafl", 0x08, 0x15, 0x0C, 0x00, BOOL, ALL, None, False, "PAFL"),
        # ── preamp (mod 0x01: addressed by socket; 1:1 with the channel on a default patch) ──
        P("gain", 0x08, 0x0C, 0x0C, 0x01, p.Db(0, 60), IN, Blob("pre", 0, "u16"), 0, "Gain"),
        P("phantom", 0x38, 0x0C, 0x0D, 0x01, BOOL, IN, Blob("pre", 2, "u8"), False, "48V"),
        P("pad", 0x38, 0x0C, 0x0E, 0x01, BOOL, IN, None, False, "Pad"),
        P("trim", 0x38, 0x0C, 0x0F, 0x00, p.Db(-24, 24), IN, Blob("blk", 324, "u16"), 0, "Trim"),
        P("polarity", 0x38, 0x0C, 0x10, 0x00, BOOL, IN, Blob("blk", 332, "bit0"), False, "Polarity"),
        # ── HPF ──
        P("hpf.on", 0x08, 0x0E, 0x0C, 0x00, BOOL, IN, Blob("blk", 87, "u8"), False, "HPF In"),
        P("hpf.freq", 0x08, 0x0E, 0x0D, 0x00, p.Freq(20, 2000), IN, Blob("blk", 84, "u16"), 100, "HPF Freq"),
        P("hpf.slope", 0x38, 0x0E, 0x0E, 0x00, p.Enum(1, 3), IN, Blob("blk", 86, "u8"), 1, "HPF Slope"),
        # ── gate ──
        P("gate.on", 0x08, 0x0F, 0x0C, 0x00, BOOL, IN, Blob("blk", 121, "u8"), False, "Gate In"),
        P("gate.thr", 0x08, 0x0F, 0x0E, 0x00, p.Db(-72, 18), IN, Blob("blk", 98, "u16"), -40, "Threshold"),
        P("gate.depth", 0x38, 0x0F, 0x0F, 0x00, p.Db(0, 60), IN, Blob("blk", 100, "u16"), 20, "Depth"),
        P("gate.attack", 0x38, 0x0F, 0x10, 0x00, p.TimeMs(0.05, 300), IN, Blob("blk", 92, "u16"), 5, "Attack"),
        P("gate.release", 0x38, 0x0F, 0x11, 0x00, p.TimeMs(10, 1000), IN, Blob("blk", 94, "u16"), 100, "Release"),
        P("gate.hold", 0x38, 0x0F, 0x12, 0x00, p.TimeMs(10, 5000), IN, Blob("blk", 96, "u16"), 50, "Hold"),
        # ── insert ──
        P("insert.on", 0x38, 0x10, 0x0C, 0x00, BOOL, ALL, None, False, "Insert In"),
        # ── PEQ (category 0x11) ──
        P("peq.on", 0x38, 0x11, 0x1A, 0x00, BOOL, ALL, Blob("blk", 173, "u8"), False, "PEQ In"),
        # ── compressor ──
        P("comp.on", 0x08, 0x13, 0x0C, 0x00, BOOL, ALL, Blob("blk", 302, "u8"), False, "Comp In"),
        # Threshold / makeup offsets matched against an SQ-5 screen (-20.0 dB / +7.0 dB on one channel).
        P("comp.thr", 0x38, 0x13, 0x0E, 0x00, p.Db(-46, 18), ALL, Blob("blk", 248, "u16"), 0, "Threshold"),
        P("comp.ratio", 0x38, 0x13, 0x0F, 0x00, p.Enum(0, 40), ALL, Blob("blk", 267, "u8"), 20, "Ratio"),
        P("comp.gain", 0x38, 0x13, 0x10, 0x00, p.Db(0, 18), ALL, Blob("blk", 250, "u16"), 0, "Makeup"),
        # Timing, knee, detector, side chain and parallel path: registers and offsets captured from an
        # SQ-5 while the console was operated (input channel).
        P("comp.attack", 0x38, 0x13, 0x11, 0x00, p.LogTime(0.03, 300, 8801, 32633), ALL, Blob("blk", 244, "u16"), 4.6, "Attack"),
        P("comp.release", 0x38, 0x13, 0x12, 0x00, p.LogTime(50, 2000, 27996, 37541), ALL, Blob("blk", 246, "u16"), 184, "Release"),
        P("comp.knee", 0x38, 0x13, 0x13, 0x00, BOOL, ALL, Blob("blk", 272, "u8"), False, "Soft Knee"),
        P("comp.rms", 0x38, 0x13, 0x0D, 0x00, BOOL, ALL, Blob("blk", 301, "u8"), True, "RMS"),
        P("comp.sc.freq", 0x38, 0x13, 0x2B, 0x00, p.Freq(20, 5000), ALL, Blob("blk", 292, "u16"), 50, "SC Freq"),
        P("comp.sc.type", 0x38, 0x13, 0x2C, 0x00, p.Enum(8, 11), ALL, Blob("blk", 294, "u8"), 11, "SC Filter"),
        P("comp.sc.on", 0x38, 0x13, 0x2D, 0x00, BOOL, ALL, Blob("blk", 295, "u8"), False, "Filter In"),
        P("comp.par.on", 0x38, 0x13, 0x2E, 0x00, BOOL, ALL, Blob("blk", 300, "u8"), False, "Parallel Path"),
        P("comp.par.dry", 0x38, 0x13, 0x2F, 0x00, LEVEL, ALL, Blob("blk", 298, "u16"), p.LEVEL_OFF, "Dry"),
        P("comp.par.wet", 0x38, 0x13, 0x30, 0x00, LEVEL, ALL, Blob("blk", 296, "u16"), 0.0, "Wet"),
        # ── delay ──
        P("delay.on", 0x38, 0x14, 0x0C, 0x00, BOOL, ALL, Blob("blk", 306, "u8"), False, "Delay In"),
        P("delay.time", 0x38, 0x14, 0x0D, 0x00, p.DelayMs(), ALL, Blob("blk", 304, "u16"), 0, "Delay"),
    ]

    # PEQ bands: registers gain/freq/width(/shape) per band. Blob bands are 6 bytes from blk+124:
    # gain u16, freq u16, width step u8 (1 = 1.5 oct .. 25 = 1/9 oct), shape u8.
    bands = (
        ("lf", 0x0C, 124, 80, True),
        ("lm", 0x10, 130, 400, False),
        ("hm", 0x13, 136, 2000, False),
        ("hf", 0x16, 142, 8000, True),
    )
    for name, reg, off, f0, has_shape in bands:
        up = name.upper()
        out += [
            P(f"peq.{name}.gain", 0x08, 0x11, reg, 0x00, p.Db(-15, 15), ALL, Blob("blk", off, "u16"), 0, f"{up} Gain"),
            P(f"peq.{name}.freq", 0x08, 0x11, reg + 1, 0x00, p.Freq(20, 20000), ALL, Blob("blk", off + 2, "u16"), f0, f"{up} Freq"),
            P(f"peq.{name}.width", 0x38, 0x11, reg + 2, 0x00, p.Enum(1, 25), ALL, Blob("blk", off + 4, "u8"), 16, f"{up} Width"),
        ]  # fmt: skip
        if has_shape:
            out.append(P(f"peq.{name}.shape", 0x38, 0x11, reg + 3, 0x00, p.Enum(0, 11), ALL, Blob("blk", off + 5, "u8"), 0, f"{up} Shape"))

    # Sends to mixes 1-12 (mod 0x10..0x1b) and FX sends 1-4 (mod 0x23..0x26).
    for n in range(1, 13):
        out.append(P(f"send.{n}", 0x09, 0x07, 0x0E, 0x10 + n - 1, LEVEL, CH, Blob("sec", (n - 1) * 6, "u16"), p.LEVEL_OFF, f"Mix{n}"))  # fmt: skip
        # Send on/off: register 0x0d with the same destination byte as the send level. Seen from a
        # real SQ-5 (f7 3a 07 0d 00 12 01 00 = Ip1 to Aux3 on); state is bit 1 of the send's flag byte.
        out.append(P(f"sendon.{n}", 0x09, 0x07, 0x0D, 0x10 + n - 1, BOOL, CH, Blob("sec", (n - 1) * 6 + 4, "bit1"), True, f"Mix{n} On"))  # fmt: skip
    for n in range(1, 5):
        out.append(P(f"fxsend.{n}", 0x09, 0x07, 0x0E, 0x23 + n - 1, LEVEL, CH, Blob("sec", 114 + (n - 1) * 6, "u16"), p.LEVEL_OFF, f"FX{n}"))  # fmt: skip
        out.append(P(f"fxsendon.{n}", 0x09, 0x07, 0x0D, 0x23 + n - 1, BOOL, CH, Blob("sec", 114 + (n - 1) * 6 + 4, "bit1"), True, f"FX{n} On"))  # fmt: skip

    # Dedicated address spaces.
    out += [
        # DCA level offset matches fader values on a real desk; the mute byte at +10 is inferred.
        P("mute", 0x07, 0x07, 0x1C, 0x00, BOOL, frozenset({"dca"}), Blob("dca", 10, "u8"), False, "Mute"),
        P("level", 0x07, 0x07, 0x1E, 0x00, LEVEL, frozenset({"dca"}), Blob("dca", 8, "u16"), 0.0, "Fader"),
        P("on", 0x07, 0x07, 0x1A, 0x00, BOOL, frozenset({"mg"}), Blob("mg", 8, "u8"), False, "Mute Group"),
    ]
    return out


@dataclass
class Registry:
    """Lookup tables built once at start-up."""

    dca_base: int = 0x00
    strips: list[Strip] = field(default_factory=list)
    params: list[Param] = field(default_factory=list)
    by_id: dict[str, Strip] = field(default_factory=dict)
    _by_key: dict[tuple[str, str], Param] = field(default_factory=dict)
    _by_wire: dict[tuple[int, int, int], Param] = field(default_factory=dict)
    _by_addr: dict[tuple[str, int], Strip] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.strips = _build_strips(self.dca_base)
        self.params = _params()
        self.by_id = {s.id: s for s in self.strips}
        for prm in self.params:
            for kind in prm.kinds:
                self._by_key[(kind, prm.key)] = prm
            self._by_wire[(prm.cat, prm.reg, prm.mod)] = prm
        for s in self.strips:
            space = s.kind if s.kind in ("dca", "mg") else "ch"
            self._by_addr[(space, s.addr)] = s
        # Accept DCA frames in either addressing the references mention (0x00.. and 0x37..).
        for i in range(8):
            dca = self.by_id[f"dca{i + 1}"]
            self._by_addr.setdefault(("dca", i), dca)
            self._by_addr.setdefault(("dca", 0x37 + i), dca)

    def channel_at(self, addr: int) -> Strip | None:
        return self._by_addr.get(("ch", addr))

    def param(self, strip: Strip, key: str) -> Param | None:
        return self._by_key.get((strip.kind, key))

    def params_for(self, strip: Strip) -> list[Param]:
        return [prm for prm in self.params if strip.kind in prm.kinds]

    def by_wire(self, cat: int, reg: int, mod: int) -> Param | None:
        return self._by_wire.get((cat, reg, mod))

    def resolve(self, d: p.Dsp) -> tuple[Strip, Param] | None:
        """Map an incoming DSP frame to (strip, param), or None if it is not in the table."""
        prm = self._by_wire.get((d.cat, d.reg, d.mod))
        if prm is None:
            return None
        space = "dca" if "dca" in prm.kinds else "mg" if "mg" in prm.kinds else "ch"
        strip = self._by_addr.get((space, d.ch))
        if strip is None or strip.kind not in prm.kinds:
            return None
        return strip, prm

    def describe(self) -> dict[str, object]:
        """Metadata for the browser: strips and per-kind parameter ranges."""
        kinds: dict[str, dict[str, dict[str, object]]] = {}
        for prm in self.params:
            for kind in prm.kinds:
                kinds.setdefault(kind, {})[prm.key] = {
                    "type": prm.codec.kind,
                    "min": prm.codec.lo,
                    "max": prm.codec.hi,
                    "def": prm.default,
                    "label": prm.label,
                    "readback": prm.blob is not None,
                }
        return {
            "strips": [{"id": s.id, "kind": s.kind, "index": s.index, "label": s.label} for s in self.strips],
            "kinds": kinds,
            "compRatios": [None if r == float("inf") else r for r in p.COMP_RATIOS],
            "hpfSlopes": p.HPF_SLOPES,
            "peqShapes": p.PEQ_SHAPES,
            "peqShapeOrder": p.PEQ_SHAPE_ORDER,
            "peqWidths": [None, *([label, octv] for label, octv in p.PEQ_WIDTHS)],  # indexed by wire step
            "scFilters": p.SC_FILTERS,
            "scFilterOrder": p.SC_FILTER_ORDER,
            "levelOff": p.LEVEL_OFF,
        }
