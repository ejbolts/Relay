"""The real backend on a private copy of the sample snapshot, called in this process.

Used by capture.py (records what the preview needs) and check.py (compares the stand-in's
answers with the server's). Run both through run.sh, which fixes the clock and the paths.
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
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


def correct_leg_days(database: Path) -> None:
    """The sample's splits call their leg days "Upper body", which reads like a fault of the app."""
    with sqlite3.connect(database) as db:
        lower = {row[0] for row in db.execute("SELECT id FROM exercises WHERE lower(category) = 'lower'")}
        rows = db.execute(
            "SELECT user_id, key, value FROM user_settings "
            "WHERE key LIKE 'routine:%' OR key = 'training_split' ORDER BY key"
        ).fetchall()
        legs: dict[str, set[int]] = {}
        for user, key, value in rows:
            plan = json.loads(value)
            if key == "training_split":
                days = [plan["steps"][index] for index in legs.get(user, ())]
            else:
                found = {
                    index
                    for index, day in enumerate(plan["days"])
                    if day["movements"] and day["movements"][0]["exercise_id"] in lower
                }
                legs.setdefault(user, found)
                days = [plan["days"][index] for index in found]
            for day in days:
                day["workout_type_id"] = "lower"
            db.execute(
                "UPDATE user_settings SET value = ? WHERE user_id = ? AND key = ?",
                (json.dumps(plan), user, key),
            )


@contextmanager
def sample_server():
    snapshot = Path(os.environ["PREVIEW_SNAPSHOT"])
    if not (snapshot / "SAMPLE-SNAPSHOT").exists():
        sys.exit(f"{snapshot} is not a sample snapshot.")
    with tempfile.TemporaryDirectory(prefix="relay-capture-") as folder:
        data = Path(folder)
        shutil.copytree(snapshot, data, dirs_exist_ok=True)
        correct_leg_days(data / "relay.db")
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
        # The server lets the split count a day in any order from the day after its first start on.
        # Set to the sample's first days, so that the preview shows the rule at once.
        with sqlite3.connect(data / "relay.db") as db:
            db.execute(
                "INSERT INTO server_settings (key, value, updated_at) "
                "VALUES ('split_any_order_from', '2026-12-01', '2026-12-01 00:00:00')"
            )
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
