"""HTTP + WebSocket front door: serves the browser surface and relays state.

WebSocket messages are JSON objects with a `t` (type) field.
  server -> browser : hello, snap, batch[p|name|scene|...], conn, ui, mon, m (meters), found
  browser -> server : set, name, color, scene, talk, assign, patchIn, patchOut, target, discover, ui, mon, raw
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from aiohttp import WSMsgType, web

from . import __version__
from .engine import Engine, Msg
from .params import Registry

log = logging.getLogger("sqsurface.server")

WEB_DIR = Path(__file__).parent / "web"
FLUSH_S = 0.025  # coalesce state changes into one WebSocket message per 25 ms


class Hub:
    def __init__(self, reg: Registry, store_path: Path) -> None:
        self.reg = reg
        self.store_path = store_path
        self.clients: set[web.WebSocketResponse] = set()
        self._queue: list[Msg] = []
        self._flush_handle: asyncio.TimerHandle | None = None
        self._save_handle: asyncio.TimerHandle | None = None
        self.persist: dict[str, Any] = {"target": {"mode": "off", "host": ""}, "ui": {}}
        self._load()
        self.engine = Engine(reg, self.emit)

    # ── persistence (last target + UI settings such as layers and soft keys) ──

    def _load(self) -> None:
        try:
            data = json.loads(self.store_path.read_text())
            if isinstance(data, dict):
                self.persist.update(data)
        except FileNotFoundError:
            pass
        except (OSError, json.JSONDecodeError) as e:
            log.warning("could not read %s: %s", self.store_path, e)

    def _save_soon(self) -> None:
        if self._save_handle is None:
            self._save_handle = asyncio.get_running_loop().call_later(1.0, self._save)

    def _save(self) -> None:
        self._save_handle = None
        try:
            self.store_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.store_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.persist, indent=1))
            tmp.replace(self.store_path)
        except OSError as e:
            log.warning("could not write %s: %s", self.store_path, e)

    # ── outbound ────────────────────────────────────────────────────────────

    def emit(self, msg: Msg) -> None:
        if msg.get("t") == "mon" and not self.engine.monitor_on:
            return
        self._queue.append(msg)
        if self._flush_handle is None:
            with contextlib.suppress(RuntimeError):
                self._flush_handle = asyncio.get_running_loop().call_later(FLUSH_S, self._flush)

    def _flush(self) -> None:
        self._flush_handle = None
        queue, self._queue = self._queue, []
        if not queue or not self.clients:
            return
        # Keep only the latest value per (strip, key); order of everything else is preserved.
        last: dict[tuple[str, str], int] = {}
        for i, m in enumerate(queue):
            if m["t"] == "p":
                last[(m["s"], m["k"])] = i
        keep = [m for i, m in enumerate(queue) if m["t"] != "p" or last[(m["s"], m["k"])] == i]
        data = json.dumps({"t": "batch", "m": keep}, separators=(",", ":"))
        for ws in list(self.clients):
            if not ws.closed:
                asyncio.ensure_future(self._send(ws, data))

    async def _send(self, ws: web.WebSocketResponse, data: str) -> None:
        with contextlib.suppress(ConnectionError, RuntimeError):
            await ws.send_str(data)

    # ── inbound ─────────────────────────────────────────────────────────────

    async def handle(self, ws: web.WebSocketResponse, m: Msg) -> None:
        e = self.engine
        t = m.get("t")
        if t == "set":
            e.set_param(str(m["s"]), str(m["k"]), m["v"])
        elif t == "scene":
            op, n = m.get("op"), int(m.get("n", 1))
            if op == "recall":
                e.scene_recall(n)
            elif op == "select":
                e.scene_select(n)
            elif op == "store":
                e.scene_store(n)
            elif op == "delete":
                e.scene_delete(n)
            elif op == "rename":
                e.scene_rename(n, str(m.get("name", "")))
        elif t == "fxtap":
            e.fx_tap(int(m["v"]))
        elif t == "fxp":
            e.fx_param(int(m["u"]), int(m["i"]), int(m["v"]))
        elif t == "soft":
            e.soft_assign(int(m["key"]), int(m["code"]), m.get("s") or None)
        elif t == "talk":
            e.talk_set(bool(m["v"]))
        elif t == "name":
            e.set_name(str(m["s"]), str(m["v"]))
        elif t == "color":
            e.set_color(str(m["s"]), m.get("v"))
        elif t == "assign":
            e.strip_assign(int(m["layer"]), int(m["slot"]), m.get("s") or None)
        elif t == "patchIn":
            e.patch_input(str(m["src"]), int(m["socket"]), str(m["s"]))
        elif t == "patchOut":
            e.patch_output(str(m["s"]), str(m["dest"]), int(m["socket"]))
        elif t == "target":
            mode, host = str(m.get("mode", "off")), str(m.get("host", "")).strip()
            self.persist["target"] = {"mode": mode, "host": host}
            self._save_soon()
            await e.set_target(mode, host)
        elif t == "discover":
            await ws.send_json({"t": "found", "hosts": await e.discover()})
        elif t == "ui":
            # Whole-key replace of shared UI settings; relayed to the other browsers.
            if isinstance(m.get("v"), dict):
                self.persist["ui"].update(m["v"])
                self._save_soon()
                data = json.dumps({"t": "ui", "v": m["v"]})
                for other in list(self.clients):
                    if other is not ws and not other.closed:
                        await self._send(other, data)
        elif t == "mon":
            e.monitor_on = bool(m.get("on"))
            if e.monitor_on:
                await ws.send_json({"t": "monlog", "lines": list(e.monitor)})
        elif t == "raw":
            e.send_raw(str(m.get("hex", "")))

    async def ws_handler(self, request: web.Request) -> web.WebSocketResponse:
        # Refuse cross-site WebSocket use: a page on another origin must not drive the desk.
        origin = request.headers.get("Origin")
        if origin and urlsplit(origin).netloc != request.host:
            raise web.HTTPForbidden(text="cross-origin WebSocket refused")
        ws = web.WebSocketResponse(heartbeat=20, max_msg_size=1 << 20)
        await ws.prepare(request)
        await ws.send_json({"t": "hello", "version": __version__, "meta": self.reg.describe(), "ui": self.persist["ui"]})
        await ws.send_json(self.engine.snapshot())
        self.clients.add(ws)
        try:
            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    continue
                try:
                    data = json.loads(msg.data)
                    if isinstance(data, dict):
                        await self.handle(ws, data)
                except (KeyError, ValueError, TypeError) as err:
                    log.warning("bad message %.120s: %s", msg.data, err)
        finally:
            self.clients.discard(ws)
        return ws


@web.middleware
async def no_cache(request: web.Request, handler: Any) -> web.StreamResponse:
    resp: web.StreamResponse = await handler(request)
    resp.headers["Cache-Control"] = "no-cache"
    return resp


def config_dir() -> Path:
    """Where settings live: %APPDATA%\\SQ5 on Windows, $XDG_CONFIG_HOME/sqsurface elsewhere."""
    if sys.platform == "win32":
        return Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming") / "SQ5"
    return Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "sqsurface"


def build_app(hub: Hub, initial: tuple[str, str] | None) -> web.Application:
    app = web.Application(middlewares=[no_cache])

    async def index(_: web.Request) -> web.FileResponse:
        return web.FileResponse(WEB_DIR / "index.html")

    async def on_start(_: web.Application) -> None:
        mode, host = initial or (hub.persist["target"].get("mode", "off"), hub.persist["target"].get("host", ""))
        await hub.engine.set_target(mode, host)

    async def on_stop(_: web.Application) -> None:
        for ws in list(hub.clients):
            await ws.close()
        await hub.engine.shutdown()

    app.router.add_get("/", index)
    app.router.add_get("/ws", hub.ws_handler)
    app.router.add_static("/", WEB_DIR)
    app.on_startup.append(on_start)
    app.on_shutdown.append(on_stop)
    return app
