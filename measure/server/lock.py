"""Two lanes, so work that would disturb a timing never shares cores with it.

    python measure/server/lock.py <command...>          a timing run, alone on the first cores
    python measure/server/lock.py --work <command...>   builds, tests, functional checks: the rest

One command at a time per lane. With fewer than 4 cores both lanes share one lock.
"""

from __future__ import annotations

import fcntl
import os
import subprocess
import sys
import time

LOCK = os.environ.get("RELAY_TIMING_LOCK", "/tmp/relay-timing.lock")


def main() -> int:
    command = sys.argv[1:]
    work = command[:1] == ["--work"]
    if work:
        command = command[1:]
    path = LOCK
    cores = sorted(os.sched_getaffinity(0))
    if len(cores) >= 4:
        half = len(cores) // 2
        # Children inherit this: servers, browsers and test workers all stay in their lane.
        os.sched_setaffinity(0, cores[half:] if work else cores[:half])
        if work:
            path = f"{LOCK}.work"
    with open(path, "w") as lock:
        started = time.monotonic()
        fcntl.flock(lock, fcntl.LOCK_EX)
        waited = time.monotonic() - started
        lane = "work" if work else "timing"
        load = os.getloadavg()[0]
        print(f"{lane} lane after {waited:.0f} s, load average {load:.2f}", file=sys.stderr)
        return subprocess.call(command)


if __name__ == "__main__":
    raise SystemExit(main())
