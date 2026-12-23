"""Start the app on a copy of a sample snapshot, under a hard CPU and memory cap.

Linux with cgroup v1 cpu/memory controllers and root (a cloud container is enough). The caps are
the ones earlier rounds used: `prodcal` is about a quarter of one CPU with 1 GB, calibrated to a
small VM; `prodlike` is half of one CPU with 512 MB; `none` is uncapped.
"""

from __future__ import annotations

import os
import shutil
import signal
import subprocess
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

CAPS = {"prodcal": (0.25, 1024), "prodlike": (0.5, 512), "none": None}
CPU = Path("/sys/fs/cgroup/cpu")
MEMORY = Path("/sys/fs/cgroup/memory")
PERIOD_US = 100_000


def _groups(name: str, cap: str) -> list[Path]:
    if CAPS[cap] is None:
        return []
    share, megabytes = CAPS[cap]
    cpu, memory = CPU / name, MEMORY / name
    for group in (cpu, memory):
        if group.exists():
            group.rmdir()  # Left by a run that was killed; refused while a server still uses it.
        group.mkdir()
    (cpu / "cpu.cfs_period_us").write_text(str(PERIOD_US))
    (cpu / "cpu.cfs_quota_us").write_text(str(int(PERIOD_US * share)))
    (memory / "memory.limit_in_bytes").write_text(str(megabytes * 1024 * 1024))
    return [cpu, memory]


@contextmanager
def capped_server(root: Path, snapshot: Path, port: int, cap: str = "prodcal"):
    """Yields (process, data folder) once `root`'s app answers; always stops and cleans up."""
    python = os.environ.get("RELAY_PYTHON", str(root / ".venv/bin/python"))
    data = Path(tempfile.mkdtemp(prefix="relay-measure-"))
    shutil.copytree(snapshot, data, dirs_exist_ok=True)
    env = {
        **{key: value for key, value in os.environ.items() if not key.startswith("GYM_")},
        "GYM_DATA_DIR": str(data),
        "GYM_DATABASE_PATH": str(data / "relay.db"),
        "GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH": str(data / "vapid.pem"),
        "PYTHONPATH": str(root / "backend"),
    }
    groups = _groups(f"relay-measure-{port}", cap)
    log = (data / "server.log").open("w")

    def join() -> None:
        for group in groups:
            (group / "cgroup.procs").write_text(str(os.getpid()))

    # As a deployment does before it starts. Fails, harmlessly, for a build older than the snapshot.
    upgrade = [python, "-m", "alembic", "upgrade", "head"]
    subprocess.run(upgrade, cwd=root, env=env, stdout=log, stderr=log)
    command = [python, "-m", "uvicorn", "app.main:app", "--app-dir", "backend"]
    command += ["--host", "127.0.0.1", "--port", str(port), "--no-access-log"]
    command += ["--timeout-keep-alive", "15"]
    process = subprocess.Popen(command, cwd=root, env=env, stdout=log, stderr=log, preexec_fn=join)
    try:
        for _ in range(240):
            if process.poll() is not None:
                raise RuntimeError((data / "server.log").read_text()[-3000:])
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/api/auth/config", timeout=2)
                break
            except OSError:
                time.sleep(0.25)
        else:
            raise RuntimeError("The server did not answer within a minute")
        yield process, data
    finally:
        process.send_signal(signal.SIGTERM)
        try:
            process.wait(15)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        log.close()
        for group in groups:
            for _ in range(20):
                try:
                    group.rmdir()
                    break
                except OSError:
                    time.sleep(0.1)
        shutil.rmtree(data, ignore_errors=True)


def peak_memory_mb(process: subprocess.Popen) -> float:
    for line in Path(f"/proc/{process.pid}/status").read_text().splitlines():
        if line.startswith("VmHWM"):
            return int(line.split()[1]) / 1024
    return 0.0
