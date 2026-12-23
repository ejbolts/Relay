"""One timing run at a time on this machine: `python measure/server/lock.py <command...>`."""

from __future__ import annotations

import fcntl
import os
import subprocess
import sys
import time

LOCK = os.environ.get("RELAY_TIMING_LOCK", "/tmp/relay-timing.lock")


def main() -> int:
    with open(LOCK, "w") as lock:
        started = time.monotonic()
        fcntl.flock(lock, fcntl.LOCK_EX)
        waited = time.monotonic() - started
        load = os.getloadavg()[0]
        print(f"timing lock after {waited:.0f} s, load average {load:.2f}", file=sys.stderr)
        return subprocess.call(sys.argv[1:])


if __name__ == "__main__":
    raise SystemExit(main())
