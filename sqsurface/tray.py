"""System tray launcher: runs the SQ5 server in the background with a tray icon.

    python -m sqsurface.tray [--minimized]

Tray menu: open the app, show the address for an iPad, allow / block other devices on the network,
start with Windows, quit. Needs the 'tray' extra (pystray, pillow). This is what the Windows
installer runs; it also works on Linux desktops that have a system tray.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import socket
import sys
import threading
import webbrowser
from pathlib import Path
from typing import Any

from aiohttp import web

from . import __version__
from .params import Registry
from .server import WEB_DIR, Hub, build_app, config_dir

log = logging.getLogger(__name__)
APP_NAME = "SQ5"
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
DEFAULTS: dict[str, Any] = {"lan": True, "port": 8051}


class ServerThread(threading.Thread):
    """The aiohttp server on its own event loop, so the tray icon can own the main thread."""

    def __init__(self, listen: str, port: int) -> None:
        super().__init__(name="sq5-server", daemon=True)
        self.listen, self.port = listen, port
        self.ready = threading.Event()
        self.error: OSError | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._stop: asyncio.Event | None = None

    def run(self) -> None:
        asyncio.run(self._serve())

    async def _serve(self) -> None:
        self._loop, self._stop = asyncio.get_running_loop(), asyncio.Event()
        runner = web.AppRunner(build_app(Hub(Registry(), config_dir() / "state.json"), None))
        await runner.setup()
        try:
            await web.TCPSite(runner, self.listen, self.port).start()
        except OSError as exc:  # port taken: most likely SQ5 is already running
            self.error = exc
        self.ready.set()
        if self.error is None:
            await self._stop.wait()
        await runner.cleanup()

    def stop(self) -> None:
        if self._loop is not None and self._stop is not None and self.is_alive():
            self._loop.call_soon_threadsafe(self._stop.set)
            self.join(timeout=5)


def lan_address() -> str:
    """This machine's address on the local network (no packet is sent: UDP connect only picks a route)."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            return str(s.getsockname()[0])
        except OSError:
            return "127.0.0.1"


def launch_command() -> str:
    """Command line that starts this app without opening the browser (used for start-up)."""
    if getattr(sys, "frozen", False):  # packaged with PyInstaller
        return f'"{sys.executable}" --minimized'
    exe = Path(sys.executable)
    pythonw = exe.with_name("pythonw.exe")
    return f'"{pythonw if pythonw.exists() else exe}" -m sqsurface.tray --minimized'


def autostart_enabled() -> bool:
    if sys.platform != "win32":
        return False
    import winreg

    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
            winreg.QueryValueEx(key, APP_NAME)
            return True
    except OSError:
        return False


def set_autostart(on: bool) -> None:
    """Add or remove the per-user 'run at sign-in' entry (same one the installer can create)."""
    if sys.platform != "win32":
        return
    import winreg

    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
        if on:
            winreg.SetValueEx(key, APP_NAME, 0, winreg.REG_SZ, launch_command())
        else:
            try:
                winreg.DeleteValue(key, APP_NAME)
            except OSError:
                pass


class TrayApp:
    def __init__(self, minimized: bool) -> None:
        self.minimized = minimized
        self.settings_path = config_dir() / "tray.json"
        self.settings = dict(DEFAULTS)
        try:
            self.settings.update(json.loads(self.settings_path.read_text()))
        except (OSError, ValueError):
            pass
        self.server: ServerThread | None = None

    @property
    def port(self) -> int:
        return int(self.settings["port"])

    @property
    def local_url(self) -> str:
        return f"http://localhost:{self.port}/"

    def _save(self) -> None:
        self.settings_path.parent.mkdir(parents=True, exist_ok=True)
        self.settings_path.write_text(json.dumps(self.settings, indent=1))

    def start_server(self) -> bool:
        self.server = ServerThread("0.0.0.0" if self.settings["lan"] else "127.0.0.1", self.port)
        self.server.start()
        self.server.ready.wait(timeout=15)
        return self.server.error is None

    def run(self) -> None:
        import pystray
        from PIL import Image

        if not self.start_server():
            # Already running (or the port is in use): show the existing instance and leave.
            log.warning("could not listen on port %d: %s", self.port, self.server.error if self.server else "")
            webbrowser.open(self.local_url)
            return

        def open_app(_icon: Any = None, _item: Any = None) -> None:
            webbrowser.open(self.local_url)

        def toggle_lan(icon: Any, _item: Any) -> None:
            self.settings["lan"] = not self.settings["lan"]
            self._save()
            if self.server:
                self.server.stop()
            if not self.start_server():
                icon.notify("Could not restart the server. Quit SQ5 and start it again.", APP_NAME)
            icon.update_menu()

        def toggle_autostart(icon: Any, _item: Any) -> None:
            set_autostart(not autostart_enabled())
            icon.update_menu()

        def quit_app(icon: Any, _item: Any) -> None:
            if self.server:
                self.server.stop()
            icon.stop()

        Item = pystray.MenuItem
        menu = pystray.Menu(
            Item("Open SQ5", open_app, default=True),
            Item(lambda _i: f"iPad / tablet: http://{lan_address()}:{self.port}/" if self.settings["lan"] else "Other devices: blocked", None, enabled=False),
            pystray.Menu.SEPARATOR,
            Item("Allow iPads and other devices on my network", toggle_lan, checked=lambda _i: bool(self.settings["lan"])),
            Item("Start with Windows", toggle_autostart, checked=lambda _i: autostart_enabled(), visible=sys.platform == "win32"),
            pystray.Menu.SEPARATOR,
            Item(f"Quit {APP_NAME} {__version__}", quit_app),
        )
        icon = pystray.Icon(APP_NAME, icon=Image.open(WEB_DIR / "icons" / "icon-192.png"), title=APP_NAME, menu=menu)
        if not self.minimized:
            open_app()
        icon.run()  # blocks until Quit


def main() -> None:
    ap = argparse.ArgumentParser(prog="sq5-tray", description="SQ5 with a system tray icon.")
    ap.add_argument("--minimized", action="store_true", help="start in the tray without opening the browser")
    args = ap.parse_args()
    config_dir().mkdir(parents=True, exist_ok=True)
    # A windowed build has no console: log to a file next to the settings.
    logging.basicConfig(filename=config_dir() / "sq5.log", filemode="w", level=logging.INFO, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")
    try:
        TrayApp(args.minimized).run()
    except Exception:
        log.exception("SQ5 stopped on an error")
        raise


if __name__ == "__main__":
    main()
