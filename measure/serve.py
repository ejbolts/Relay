"""Run a command against a capped server on a fresh copy of the sample snapshot.

python measure/serve.py --root <checkout> --cap prodcal --port 8101 -- node measure/web/open.mjs
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "server"))
from capped import CAPS, capped_server, peak_memory_mb  # noqa: E402

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
parser.add_argument("--snapshot", type=Path, default=Path("/tmp/relay-heavy"))
parser.add_argument("--cap", choices=CAPS, default="prodcal")
parser.add_argument("--port", type=int, default=8101)
parser.add_argument("command", nargs=argparse.REMAINDER)
options = parser.parse_args()
command = options.command[1:] if options.command[:1] == ["--"] else options.command
with capped_server(options.root.resolve(), options.snapshot, options.port, options.cap) as (
    server,
    _,
):
    status = subprocess.call(command)
    print(f"server peak memory {peak_memory_mb(server):.0f} MB", file=sys.stderr)
raise SystemExit(status)
