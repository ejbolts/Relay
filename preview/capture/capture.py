"""Records what the preview's sample members need into preview/data and preview/photos.

Each member becomes one file with their own training and settings, in the shapes the API answers
with. The stand-in works everything else out from them. Social rows (friends, reactions,
comments) are shared, so they go into world.json. Photos are stored once each, as the medium copy.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
from collections import Counter
from pathlib import Path

from server import DAY, PASSWORD, sample_server

HERE = Path(__file__).resolve().parent.parent
DATA, PHOTOS = HERE / "data", HERE / "photos"
# The most different pictures kept of one size. Heavy's 79 workout photos share these.
MAX_PHOTOS_PER_SIZE = 34

# What one account owns, by the path that answers it.
OWNED = {
    "exercises": "/api/exercises",
    "measurements": "/api/body-measurements",
    "body_sizes": "/api/body-sizes",
    "goals": "/api/body-weight-goals",
    "cardio_preferences": "/api/cardio-preferences",
    "preferences": "/api/training-preferences",
    "home_layout": "/api/home-layout",
    "app_notices": "/api/app-notices",
    "blocks": "/api/training-blocks",
    "routines": "/api/routines",
    "workout_types": "/api/workout-types",
    "workout_type_exercises": "/api/workout-type-exercises",
    "workout_type_colors": "/api/workout-type-colors",
    "auto_save": "/api/workout-auto-save",
    "active_workout": "/api/active-workout",
    "machine_photos": "/api/machine-photos",
    "sharing": "/api/sharing",
    "borders": "/api/profile/borders",
    "badges": "/api/profile/badges",
    "unlocks": "/api/profile/unlocks",
}
# The same for every account; asked for once.
SHARED = {
    "health": "/api/health",
    "auth_config": "/api/auth/config",
    "youtube": "/api/youtube/connection",
    "push_config": "/api/notifications/push/config",
}
PHOTO_PATH = re.compile(r"^/api/[^ ]*(/image\?variant=|/photo\?|/(machine|workout)-photos/[^/]+\?variant=)")


class Photos:
    """Saves each picture an answer points at once, and gives the file's relative address."""

    def __init__(self) -> None:
        self.names: dict[str, str] = {}
        self.by_size: dict[str, list[str]] = {}

    def save(self, client, url: str) -> str:
        # Every size of a photo is the same file here: the medium copy, or the 512 px avatar.
        wanted = re.sub(r"variant=(thumbnail|full)", "variant=medium", url)
        if wanted not in self.names:
            answer = client.get(wanted)
            if answer.status_code == 404:
                # Edge has photos whose files are gone, to show how the app copes.
                return "./photos/missing.webp#?"
            answer.raise_for_status()
            digest = hashlib.sha256(answer.content).hexdigest()[:10]
            kind = "avatar" if "/photo?" in wanted else "photo"
            name = f"{kind}-{digest}.webp"
            if kind == "photo" and "workout-photos" in wanted:
                kept = self.by_size.setdefault("workout", [])
                if name not in kept:
                    if len(kept) >= MAX_PHOTOS_PER_SIZE:
                        name = kept[int(digest, 16) % len(kept)]
                    else:
                        kept.append(name)
            path = PHOTOS / name
            if not path.exists():
                path.write_bytes(answer.content)
            self.names[wanted] = name
        # The app adds ?variant= to some addresses. After the # it never reaches the server.
        return f"./photos/{self.names[wanted]}#?"

    def rewrite(self, client, value):
        if isinstance(value, dict):
            return {key: self.rewrite(client, item) for key, item in value.items()}
        if isinstance(value, list):
            return [self.rewrite(client, item) for item in value]
        if isinstance(value, str) and PHOTO_PATH.match(value):
            return self.save(client, value)
        return value


def without_defaults(rows: list[dict]) -> dict:
    """Rows with each field's most common value left out: years of sets are mostly the same."""
    fields = {key for row in rows for key in row}
    defaults = {}
    for field in sorted(fields):
        counts = Counter(json.dumps(row.get(field)) for row in rows)
        defaults[field] = json.loads(counts.most_common(1)[0][0])
    return {
        "defaults": defaults,
        "rows": [
            {key: value for key, value in row.items() if value != defaults[key]} for row in rows
        ],
    }


def pack_workouts(workouts: list[dict]) -> dict:
    sets, movements = [], []
    for workout in workouts:
        for movement in workout["movements"]:
            for item in movement["sets"]:
                # Made again from the workout's id when it is unpacked.
                item.pop("id")
                item.pop("order_index")
                sets.append(item)
            movement["sets"] = len(movement["sets"])
            movement.pop("id")
            movement.pop("order_index")
            movements.append(movement)
        workout["movements"] = len(workout["movements"])
    return {
        "workouts": without_defaults(workouts),
        "movements": without_defaults(movements),
        "sets": without_defaults(sets),
    }


def empty_row(packed: dict) -> dict:
    """The fields of a row with nothing in them, which rows made in the preview start from."""
    return {
        key: [] if isinstance(value, list) else False if isinstance(value, bool) else None
        for key, value in packed["defaults"].items()
    }


def write(name: str, value) -> None:
    path = DATA / name
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{name}: {path.stat().st_size / 1024:.0f} KB")


def sign_in_as_new_and_search(sign_in, photos: Photos) -> list[dict]:
    client = sign_in("sample-new")
    answer = client.get("/api/sharing/profiles?q=sample")
    answer.raise_for_status()
    return photos.rewrite(client, answer.json())


def main() -> None:
    for folder in (DATA, PHOTOS):
        folder.mkdir(exist_ok=True)
        for old in folder.iterdir():
            old.unlink()
    photos = Photos()
    with sample_server() as (sign_in, folder):
        db = sqlite3.connect(folder / "relay.db")
        db.row_factory = sqlite3.Row

        def rows(query: str, *values) -> list[dict]:
            return [dict(row) for row in db.execute(query, values)]

        catalogue: dict[str, dict] = {}
        shapes: dict[str, dict] = {}
        members = rows(
            "select id, username, last_active_at, celebrations_since from users where not is_admin"
        )
        for member in sorted(members, key=lambda row: row["username"] != "sample-new"):
            client = sign_in(member["username"])

            def ask(path: str):
                answer = client.get(path)
                answer.raise_for_status()
                return photos.rewrite(client, answer.json())

            owned = {name: ask(path) for name, path in OWNED.items()}
            snapshot = ask("/api/workouts/snapshot?compact=1")
            cardio = ask("/api/cardio")
            owned["split"] = ask(f"/api/training-split?on_date={DAY}")
            owned["tips"] = ask(f"/api/tips?account={member['id']}")
            owned["cardio"] = cardio["sessions"]
            indexes = {
                row["id"]: row["source_movement_index"]
                for row in rows(
                    "select id, source_movement_index from cardio_sessions where user_id = ?",
                    member["id"],
                )
            }
            for session in owned["cardio"]:
                session["source_movement_index"] = indexes[session["id"]]
            owned["machine_settings"] = {
                row["key"].removeprefix("machine_settings:"): json.loads(row["value"])
                for row in rows(
                    "select key, value from user_settings"
                    " where user_id = ? and key like 'machine_settings:%'",
                    member["id"],
                )
            }
            # Weeks for borders keep the first day they had when training began.
            fixed = rows(
                "select value from user_settings"
                " where user_id = ? and key = 'achievement_week_start'",
                member["id"],
            )
            owned["awards_week_start"] = fixed[0]["value"] if fixed else None
            owned["celebrations_since"] = member["celebrations_since"]
            if not catalogue:
                catalogue = {item["name"]: item for item in owned["exercises"]}
            # Everyone starts with the same exercises, each with their own ids.
            owned["exercises"] = [
                {
                    key: value
                    for key, value in item.items()
                    if key == "name" or catalogue.get(item["name"], {}).get(key) != value
                }
                for item in owned["exercises"]
            ]
            for name in ("measurements", "cardio"):
                owned[name] = without_defaults(owned[name])
            owned["history"] = pack_workouts(snapshot["workouts"])
            packed = {**owned["history"], "cardio": owned["cardio"]}
            shapes.update({name: empty_row(rows) for name, rows in packed.items() if rows["rows"]})
            write(
                f"{member['username'].removeprefix('sample-')}.json",
                {
                    "me": ask("/api/auth/me"),
                    "last_active_at": (member["last_active_at"] or "").replace(" ", "T") + "Z"
                    if member["last_active_at"]
                    else None,
                    "db": owned,
                },
            )
        shared = {name: ask(path) for name, path in SHARED.items()}
        # Everyone's figures as search lists them, so a list needs nobody's whole history.
        listed = {row["id"]: row for row in sign_in_as_new_and_search(sign_in, photos)}
        accounts = "(select id from users where not is_admin)"
        write(
            "world.json",
            {
                "day": DAY,
                "password": PASSWORD,
                "shared": shared,
                "catalogue": list(catalogue.values()),
                "shapes": shapes,
                "members": {
                    row["id"]: {
                        "key": row["username"].removeprefix("sample-"),
                        **listed[row["id"]],
                    }
                    for row in members
                },
                "friendships": rows(
                    f"select * from friendships where member_a_id in {accounts}"
                    f" and member_b_id in {accounts}"
                ),
                "reactions": rows("select * from workout_reactions order by created_at"),
                "comments": rows("select * from workout_comments order by created_at"),
                "comment_notices": rows("select * from comment_notifications order by created_at"),
            },
        )
    files = list(PHOTOS.iterdir())
    print(f"{len(files)} photos, {sum(item.stat().st_size for item in files) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
