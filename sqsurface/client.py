"""Asyncio transport for one SQ desk: TCP 51326 handshake, keepalive, frame dispatch.

Handshake (from MixPad captures, confirmed on SQ-5 and SQ-6 fw 1.6):
  1. app   -> 0x00 + local UDP port (u16LE)      "send meters here"
  2. desk  -> 0x00 + desk meter port             app -> 0x01 (ack)
  3. desk  -> 0x02 version                       app -> 0x14 (state ack)
  4. desk  -> 0x15 init state                    app -> 0x0b [02 00] (type request)
  5. desk  -> 0x0c [01 00]                       app -> 0x0a + 8192 * 0xff (subscribe all)
  6. app   -> 0x0d, 0x11, 0x0f (40 ms apart), then DSP read f7 02 02 20 ff ff ff ff (scene list)
  7. app   -> 0x03 keepalive every 1 s; the desk answers each with the full ParamData blob.

The desk does not enforce a password on this port, so none is sent.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import socket
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from . import protocol as p

log = logging.getLogger("sqsurface.client")

HANDSHAKE_TIMEOUT_S = 10.0
SCENE_LIST_REQUEST = p.raw_dsp(0x02, 0x02, 0x20, 0xFF, 0xFF, 0xFF, 0xFF)


@dataclass(frozen=True, slots=True)
class Version:
    model: int  # raw byte; its decode is unknown upstream (reads 0x02 on an SQ6)
    fw_major: int
    fw_minor: int


class _MeterProtocol(asyncio.DatagramProtocol):
    def __init__(self, sink: Callable[[bytes], None]) -> None:
        self._sink = sink

    def datagram_received(self, data: bytes, addr: tuple[str | Any, int]) -> None:
        self._sink(data)


class SQClient:
    """One connection attempt. The owner (Engine) handles reconnects."""

    def __init__(
        self,
        host: str,
        port: int = p.SQ_TCP_PORT,
        *,
        on_dsp: Callable[[p.Dsp], None],
        on_frame: Callable[[p.Frame], None],
        on_meter: Callable[[bytes], None] | None = None,
    ) -> None:
        self.host = host
        self.port = port
        self._on_dsp = on_dsp
        self._on_frame = on_frame
        self._on_meter = on_meter or (lambda _b: None)
        self._writer: asyncio.StreamWriter | None = None
        self._udp: asyncio.DatagramTransport | None = None
        self._framer = p.Framer()
        self._step = 0
        self._ready = asyncio.Event()
        self._tasks: list[asyncio.Task[None]] = []
        self.version: Version | None = None
        self.desk_meter_port = 0
        self.tx_frames = 0
        self.rx_frames = 0

    @property
    def connected(self) -> bool:
        return self._ready.is_set() and self._writer is not None

    def send(self, data: bytes) -> bool:
        """Write raw bytes. Returns False when not connected (the caller keeps its optimistic state)."""
        if not self.connected or self._writer is None:
            return False
        self._writer.write(data)
        self.tx_frames += 1
        return True

    async def run(self, on_ready: Callable[[Version], None]) -> None:
        """Connect, handshake, then pump frames until the socket closes. Raises on failure."""
        loop = asyncio.get_running_loop()
        udp, _ = await loop.create_datagram_endpoint(
            lambda: _MeterProtocol(self._on_meter), local_addr=("0.0.0.0", 0)
        )
        self._udp = udp
        udp_port: int = udp.get_extra_info("sockname")[1]
        try:
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(self.host, self.port), HANDSHAKE_TIMEOUT_S
            )
            self._writer = writer
            sock = writer.get_extra_info("socket")
            if sock is not None:
                sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            writer.write(p.encode_frame(p.Sub.METER_SUB, udp_port.to_bytes(2, "little")))

            async def pump() -> None:
                while True:
                    chunk = await reader.read(65536)
                    if not chunk:
                        raise ConnectionError("desk closed the connection")
                    for item in self._framer.feed(chunk):
                        self.rx_frames += 1
                        if isinstance(item, p.Dsp):
                            self._on_dsp(item)
                        else:
                            self._handle(item)

            pump_task = asyncio.create_task(pump())
            ready_task = asyncio.create_task(self._ready.wait())
            done, _ = await asyncio.wait(
                {pump_task, ready_task}, timeout=HANDSHAKE_TIMEOUT_S, return_when=asyncio.FIRST_COMPLETED
            )
            if pump_task in done:
                ready_task.cancel()
                pump_task.result()  # re-raises
            if ready_task not in done:
                pump_task.cancel()
                raise TimeoutError(f"handshake timeout after {HANDSHAKE_TIMEOUT_S:.0f}s (stalled at step {self._step})")

            assert self.version is not None
            self._tasks = [asyncio.create_task(self._post_subscribe()), asyncio.create_task(self._keepalive())]
            on_ready(self.version)
            await pump_task
        finally:
            await self.close()

    async def close(self) -> None:
        self._ready.clear()
        for t in self._tasks:
            t.cancel()
        self._tasks.clear()
        if self._writer is not None:
            w, self._writer = self._writer, None
            w.close()
            with contextlib.suppress(Exception):
                await w.wait_closed()
        if self._udp is not None:
            self._udp.close()
            self._udp = None

    # ── internals ───────────────────────────────────────────────────────────

    def _write(self, data: bytes) -> None:
        if self._writer is not None:
            self._writer.write(data)

    def _handle(self, f: p.Frame) -> None:
        """Handshake steps first; everything after step 4 goes to the owner."""
        if self._step == 0 and f.sub == p.Sub.METER_SUB and len(f.payload) >= 2:
            self.desk_meter_port = int.from_bytes(f.payload[:2], "little")
            self._step = 1
            self._write(p.encode_frame(p.Sub.ACK))
        elif self._step == 1 and f.sub == p.Sub.VERSION and len(f.payload) >= 3:
            self.version = Version(f.payload[0], f.payload[1], f.payload[2])
            self._step = 2
            self._write(p.encode_frame(p.Sub.STATE_ACK))
        elif self._step == 2 and f.sub == p.Sub.INIT_STATE:
            self._step = 3
            self._write(p.encode_frame(p.Sub.TYPE_REQ, b"\x02\x00"))
        elif self._step == 3 and f.sub == p.Sub.TYPE_RESP:
            self._step = 4
            self._write(p.encode_frame(p.Sub.SUBSCRIBE, b"\xff" * 8192))
            self._ready.set()
        elif self._step >= 4:
            self._on_frame(f)

    async def _post_subscribe(self) -> None:
        """Extra subscriptions and the scene-list read, spaced like MixPad does."""
        for sub in (p.Sub.SUB_EXTRA1, p.Sub.SUB_EXTRA2, p.Sub.SUB_EXTRA3):
            await asyncio.sleep(0.04)
            self._write(p.encode_frame(sub))
        await asyncio.sleep(0.04)
        self._write(SCENE_LIST_REQUEST)

    async def _keepalive(self) -> None:
        while True:
            self._write(p.encode_frame(p.Sub.KEEPALIVE))
            await asyncio.sleep(p.KEEPALIVE_S)


async def discover(timeout: float = 2.0, broadcast: str = "255.255.255.255") -> list[str]:
    """Broadcast "SQ Find" on UDP 51320 and collect the addresses that answer."""
    loop = asyncio.get_running_loop()
    found: list[str] = []

    class _Proto(asyncio.DatagramProtocol):
        def datagram_received(self, data: bytes, addr: tuple[str | Any, int]) -> None:
            if addr[0] not in found:
                found.append(addr[0])

    transport, _ = await loop.create_datagram_endpoint(_Proto, local_addr=("0.0.0.0", 0), allow_broadcast=True)
    try:
        transport.sendto(b"SQ Find", (broadcast, p.SQ_DISCOVERY_PORT))
        await asyncio.sleep(timeout)
    finally:
        transport.close()
    return found
