"""Android entry point: starts the SQ5 server inside the app and returns its port.

Called once from MainActivity. The server listens on 127.0.0.1 only; the WebView is its only client.
"""

from __future__ import annotations

import logging
import os
import sys

_server = None


def start() -> int:
    global _server
    if _server is not None and _server.is_alive():
        return _server.port
    # Chaquopy sets HOME to the app's private files directory; keep settings there.
    os.environ.setdefault("XDG_CONFIG_HOME", os.path.join(os.environ["HOME"], "config"))
    logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(levelname)-7s %(name)s: %(message)s")
    logging.getLogger("aiohttp.access").setLevel(logging.WARNING)  # one line per page request is noise in logcat

    from sqsurface.tray import ServerThread

    # A fixed port keeps the page's saved settings (they are stored per address); fall back if taken.
    for port in range(8051, 8061):
        server = ServerThread("127.0.0.1", port)
        server.start()
        server.ready.wait(timeout=20)
        if server.error is None:
            _server = server
            return port
    raise RuntimeError("no free port for the SQ5 server")
