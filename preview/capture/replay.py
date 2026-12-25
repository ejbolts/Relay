"""Makes the changes someone made in the preview on the real backend, then records its answers.

    run.sh replay.py <account> <answers.json> [<log.json>]

The log is the preview's own: localStorage's `relay-preview:log:<id>`, as a JSON file. Without one,
the answers are those for the untouched sample. check/compare.mjs reads the result.
"""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path

from server import ACCOUNTS, DAY, sample_server

PATHS = """
/api/auth/me /api/app-notices /api/active-workout /api/body-measurements /api/body-sizes
/api/body-weight-goals /api/cardio /api/cardio-preferences /api/exercises /api/home-layout
/api/machine-photos /api/personal-records?include_blocks=true&include_fresh_start=true
/api/profile/badges /api/profile/borders /api/profile/collection /api/profile/unlocks
/api/progress /api/routines /api/sessions /api/sharing /api/sharing/feed /api/sharing/friends
/api/sharing/notifications /api/sharing/profiles?q=a /api/sharing/suggestions /api/sharing/timeline
/api/train-together /api/training-blocks /api/training-preferences
/api/training-split?on_date={day} /api/training-time /api/workout-auto-save
/api/workout-type-colors /api/workout-type-exercises /api/workout-types
/api/workouts/import/batches /api/workouts/snapshot /api/workouts/snapshot?compact=1
/api/calendar?start=2026-12-01&end=2026-12-31
/api/dashboard?on_date={day} /api/exercise-history-baselines?before=2026-12-01
/api/exercise-history-baselines?before=2026-12-23&normalised=true
/api/muscle-volume /api/sharing/profiles/{me}
/api/workout-search?q=bench&page=1 /api/workout-search?q=Military%20press&page=1
/api/workout-search?q=felt&page=1 /api/workout-search?q=push&page=2 /api/workout-search?q=x&page=1
""".split()


def swapped(value, ids: dict[str, str]):
    text = json.dumps(value)
    for made, real in ids.items():
        text = text.replace(made, real)
    return json.loads(text)


def main() -> None:
    account, out, *log = sys.argv[1:]
    writes = json.loads(Path(log[0]).read_text()) if log else []
    ids: dict[str, str] = {}
    answers: dict[str, object] = {}
    with sample_server() as (sign_in, folder):
        from app.main import app

        # The preview has no administrator, so nobody finds one here either.
        with sqlite3.connect(folder / "relay.db") as db:
            db.execute("update users set disabled_at = created_at where is_admin")
        # A minute's worth of changes is made in seconds.
        app.state.save_rate_limiter.allow = lambda *_: True
        client = sign_in(ACCOUNTS.get(account, f"sample-{account}"))
        me = client.get("/api/auth/me").json()["id"]
        for number, item in enumerate(writes):
            path, body = swapped([item["p"], item["b"]], ids)
            answer = client.request(item["m"], path, json=body)
            read = answer.json() if answer.content else None
            answers[f"WRITE {number} {item['m']} {item['p']}"] = {
                "status": answer.status_code,
                "body": read,
            }
            if item["i"] and isinstance(read, dict) and "id" in read:
                ids[item["i"][0]] = read["id"]
        exercises = client.get("/api/exercises").json()
        used = [item["exercise_id"] for item in client.get("/api/progress").json()[:6]]
        wanted = [path.format(day=DAY, me=me) for path in PATHS]
        wanted += [f"/api/progress/{item}" for item in used]
        wanted += [f"/api/exercises/{item['id']}/machine-settings" for item in exercises[:1]]
        for path in wanted:
            answer = client.get(path)
            body = answer.json()
            if path == "/api/routines":
                # In the order of their ids, which each side makes for itself.
                body.sort(key=lambda item: item["name"])
            answers[path] = {"status": answer.status_code, "body": body}
    Path(out).write_text(json.dumps({"ids": ids, "answers": answers}))
    print(f"{len(writes)} changes, {len(wanted)} answers")


if __name__ == "__main__":
    main()
