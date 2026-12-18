"""CLI entry point:  python -m sqsurface [--dummy | --host 192.168.1.50]"""

from __future__ import annotations

import argparse
import logging

from aiohttp import web

from .params import Registry
from .server import Hub, build_app, config_dir


def main() -> None:
    ap = argparse.ArgumentParser(prog="sqsurface", description="SQ5: browser replica of an Allen & Heath SQ-5 surface.")
    tgt = ap.add_mutually_exclusive_group()
    tgt.add_argument("--dummy", action="store_true", help="start connected to the built-in simulated desk")
    tgt.add_argument("--host", metavar="IP", help="start connected to the desk at this address (TCP 51326)")
    ap.add_argument("--listen", default="127.0.0.1", metavar="ADDR", help="web UI bind address (default 127.0.0.1; there is no authentication, so only widen this on a trusted LAN)")  # fmt: skip
    ap.add_argument("--port", type=int, default=8051, help="web UI port (default 8051)")
    ap.add_argument("--dca-base", type=lambda s: int(s, 0), default=0x00, metavar="N", help="wire id of DCA 1 (default 0x00; try 0x37 if DCAs do not respond)")  # fmt: skip
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args()

    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")  # fmt: skip
    hub = Hub(Registry(dca_base=args.dca_base), config_dir() / "state.json")
    initial = ("dummy", "") if args.dummy else ("desk", args.host) if args.host else None
    print(f"SQ surface: http://{args.listen}:{args.port}/")
    web.run_app(build_app(hub, initial), host=args.listen, port=args.port, print=None)


if __name__ == "__main__":
    main()
