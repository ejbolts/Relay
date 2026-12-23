"""The real backend on a private copy of the sample snapshot, called in this process.

Used by capture.py (records what the preview needs) and check.py (compares the stand-in's
answers with the server's). Run both through run.sh, which fixes the clock and the paths.
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

ACCOUNTS = {
    "new": "sample-new",
    "regular": "sample-regular",
    "heavy": "sample-heavy",
    "edge": "sample-edge",
}
PASSWORD = "sample-data-only-1"
DAY = "2026-12-23"


@contextmanager
def sample_server():
    snapshot = Path(os.environ["PREVIEW_SNAPSHOT"])
    if not (snapshot / "SAMPLE-SNAPSHOT").exists():
        sys.exit(f"{snapshot} is not a sample snapshot.")
    with tempfile.TemporaryDirectory(prefix="relay-capture-") as folder:
        data = Path(folder)
        shutil.copytree(snapshot, data, dirs_exist_ok=True)
        os.environ.update(
            GYM_DATA_DIR=str(data),
            GYM_DATABASE_PATH=str(data / "relay.db"),
            GYM_SEED_SAMPLE_DATA="false",
            GYM_ALLOW_REGISTRATION="true",
            GYM_REGISTRATION_INVITE_CODE="RELAY-SAMPLE",
            GYM_YOUTUBE_MOCK_MODE="true",
            GYM_VIDEO_UPLOADS="everyone",
            GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=str(data / "vapid.pem"),
        )
        import alembic.config

        alembic.config.main(argv=["--raiseerr", "upgrade", "head"])
        from app.main import app
        from fastapi.testclient import TestClient

        def sign_in(username: str) -> TestClient:
            client = TestClient(app, base_url="http://preview.example")
            client.headers["X-Relay-Version"] = os.environ["PREVIEW_VERSION"]
            answer = client.post(
                "/api/auth/login", json={"username": username, "password": PASSWORD}
            )
            answer.raise_for_status()
            return client

        with TestClient(app, base_url="http://preview.example"):
            yield sign_in, data
