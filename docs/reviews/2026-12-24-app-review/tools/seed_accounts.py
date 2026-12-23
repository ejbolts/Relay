"""Create the review's sample accounts: made-up people and numbers only.

    .venv/bin/python docs/reviews/2026-12-24-app-review/tools/seed_accounts.py /tmp/relay-sample

Builds a fresh database and photo folders in the target. Everyone's password is `sample-data-only-1`:

* sample-admin    the server's first account, no training
* sample-new      no data
* sample-regular  about 3 months of training, cardio and check-ins, 4 friends
* sample-heavy    5 years, about 1,650 workouts, records, photos, 12 friends, comments, reactions
* sample-edge     very long names, pounds, huge numbers, missing pictures, a workout in progress

Sign-ups use the invite code `RELAY-SAMPLE`. The same --seed and day always give the same training.
"""

from __future__ import annotations

import argparse
import io
import logging
import os
import random
import shutil
import subprocess
import sys
import time
import uuid
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

PASSWORD = "sample-data-only-1"
INVITE = "RELAY-SAMPLE"
FRIENDS = (
    ("avery", "Avery Quill"),
    ("blake", "Blake Tamarind"),
    ("casey", "Casey Holloway"),
    ("devon", "Devon Marsh"),
    ("ellis", "Ellis Fairweather"),
    ("frankie", "Frankie Boone"),
    ("gray", "Gray Whitlock"),
    ("harper", "Harper Ives"),
    ("indigo", "Indigo Castellanos-Featherstonehaugh"),
    ("jules", "Jules Okafor"),
    ("kit", "Kit Larkspur"),
    ("lennox", "Lennox Adeyemi"),
)
LONG_NAME = "Maximiliana Bartholomea Featherstonehaugh-Cholmondeley van der Westhuizen III"
LONG_EXERCISES = (
    "Single-Arm Half-Kneeling Landmine Press with Contralateral Resistance Band and Slow Eccentric",
    "Chest-Supported Incline Dumbbell Rear Delt Row (Neutral Grip, Paused at the Top)",
    "Pneumonoultramicroscopicsilicovolcanoconiosis Pulldown",
)

# day -> (type, [(exercise, starting kg)])
SPLIT = {
    "Push A": (
        "PUSH",
        (
            ("Barbell Bench Press", 60),
            ("Incline Dumbbell Press", 22),
            ("Overhead Press", 35),
            ("Lateral Raise", 8),
            ("Triceps Pushdown", 30),
        ),
    ),
    "Pull A": (
        "PULL",
        (
            ("Deadlift", 90),
            ("Lat Pulldown", 50),
            ("Seated Cable Row", 50),
            ("Face Pull", 18),
            ("Hammer Curl", 12),
        ),
    ),
    "Legs A": (
        "LOWER",
        (
            ("Back Squat", 75),
            ("Romanian Deadlift", 65),
            ("Leg Press", 130),
            ("Leg Extension", 45),
            ("Standing Calf Raise", 60),
        ),
    ),
    "Upper": (
        "UPPER",
        (
            ("Barbell Bench Press", 62),
            ("Barbell Row", 55),
            ("Overhead Press", 35),
            ("Pull-up", 0),
            ("Lateral Raise", 8),
        ),
    ),
    "Lower": (
        "LOWER",
        (
            ("Back Squat", 80),
            ("Seated Leg Curl", 40),
            ("Leg Press", 135),
            ("Hip Thrust", 80),
        ),
    ),
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[4])
    parser.add_argument("--seed", type=int, default=20261224)
    options = parser.parse_args()
    target = options.target.resolve()
    if target.exists():
        # Only a folder this script made is ever replaced.
        if not (target / "SAMPLE-SNAPSHOT").exists():
            parser.error(f"{target} exists and is not a sample snapshot")
        shutil.rmtree(target)
    target.mkdir(parents=True)
    (target / "SAMPLE-SNAPSHOT").write_text(date.today().isoformat())
    for key in [key for key in os.environ if key.startswith("GYM_")]:
        del os.environ[key]
    os.environ |= {
        "GYM_DATA_DIR": str(target),
        "GYM_DATABASE_PATH": str(target / "relay.db"),
        "GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH": str(target / "vapid.pem"),
        "GYM_SEED_SAMPLE_DATA": "false",
        "GYM_ALLOW_REGISTRATION": "true",
        "GYM_REGISTRATION_INVITE_CODE": INVITE,
    }
    os.chdir(options.root)
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"], check=True, capture_output=True
    )
    sys.path.insert(0, str(options.root / "backend"))
    started = time.monotonic()
    logging.disable(logging.INFO)
    Seeder(random.Random(options.seed)).run()
    print(f"{target} ready in {time.monotonic() - started:.0f} s; password {PASSWORD}")


def picture(rng: random.Random, size: tuple[int, int], label: str, quality: int = 88) -> bytes:
    """A drawn stand-in for a phone photo: a gradient, blocks and noise so it compresses like one."""
    from PIL import Image, ImageDraw

    top, bottom = ([rng.randint(30, 220) for _ in range(3)] for _ in range(2))
    small = Image.new("RGB", (1, 2))
    small.putpixel((0, 0), tuple(top))
    small.putpixel((0, 1), tuple(bottom))
    image = small.resize(size, Image.Resampling.BICUBIC)
    noise = Image.effect_noise((size[0] // 3, size[1] // 3), 28).resize(size).convert("RGB")
    image = Image.blend(image, noise, 0.18)
    draw = ImageDraw.Draw(image)
    for _ in range(9):
        x, y = rng.randint(0, size[0]), rng.randint(0, size[1])
        w, h = rng.randint(40, size[0] // 3), rng.randint(40, size[1] // 3)
        color = tuple(rng.randint(20, 235) for _ in range(3))
        draw.rounded_rectangle((x, y, x + w, y + h), 24, fill=color, outline=(20, 20, 20), width=6)
    draw.text((size[0] // 12, size[1] // 12), label, fill=(255, 255, 255), font_size=size[0] // 10)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=quality)
    return out.getvalue()


class Seeder:
    def __init__(self, rng: random.Random) -> None:
        self.rng = rng
        self.today = date.today()
        self.users: dict[str, str] = {}

    # --- bulk history, straight into the database -------------------------------------------

    def run(self) -> None:
        from app.account_limits import (
            AccountLimits,
            default_account_limits,
            save_account_limits,
        )
        from app.accounts import create_user
        from app.config import get_settings
        from app.database import SessionLocal, engine
        from fastapi.testclient import TestClient

        settings = get_settings()
        with SessionLocal() as db:
            # Seeding saves far faster than a person can; the default limit is put back after.
            save_account_limits(db, AccountLimits(saves_per_minute=10_000))
            db.commit()
            people = [
                ("sample-admin", "Sample Admin"),
                ("sample-new", "Nina New"),
                ("sample-regular", "Riley Regular"),
                ("sample-heavy", "Hayden Heavy"),
                ("sample-edge", LONG_NAME),
                *((f"sample-{key}", name) for key, name in FRIENDS),
            ]
            for index, (username, name) in enumerate(people):
                user = create_user(
                    db, settings, username=username, display_name=name, password=PASSWORD
                )
                if username != "sample-new":
                    user.sex = "male" if index % 2 else "female"
                # The history below is real training to these accounts, not a back-dated import.
                user.celebrations_since = self.today - timedelta(days=5)
                self.users[username] = user.id
            db.commit()
            self.history(db, "sample-heavy", days=5 * 365 + 60, per_week=6.5, gain=0.75)
            self.history(db, "sample-regular", days=88, per_week=4, gain=0.18)
            self.history(db, "sample-edge", days=30, per_week=3, gain=0.05)
            for key, _ in FRIENDS:
                self.history(
                    db,
                    f"sample-{key}",
                    days=self.rng.randint(120, 420),
                    per_week=self.rng.uniform(2, 5),
                    gain=0.25,
                )
            self.friendships(db)
            db.commit()
        # --- everything with rules of its own goes through the API ----------------------------
        from app.main import app

        with TestClient(app, base_url="http://testserver") as client:
            self.client = client
            for key, _ in FRIENDS[:9]:
                self.sign_in(f"sample-{key}")
                self.photo(key)
                self.sharing()
            self.regular()
            self.heavy()
            self.edge()
            self.social()
        with SessionLocal() as db:
            save_account_limits(db, default_account_limits(settings))
            db.commit()
        with engine.connect() as connection:
            connection.exec_driver_sql("PRAGMA wal_checkpoint(TRUNCATE)")
        engine.dispose()

    def history(self, db, username: str, *, days: int, per_week: float, gain: float) -> None:
        from app.models import (
            BodyMeasurement,
            CardioSession,
            Exercise,
            TrainingWorkout,
            WorkoutCategory,
            WorkoutMovement,
            WorkoutSet,
        )
        from app.tracker import bump_workout_cache_revision
        from app.training_metrics import rebuild_personal_records
        from sqlalchemy import select

        rng, user_id = self.rng, self.users[username]
        exercises = {
            item.name: item.id
            for item in db.scalars(select(Exercise).where(Exercise.user_id == user_id))
        }
        strength = rng.uniform(0.8, 1.25)
        rotation, number = tuple(SPLIT), 0
        for back in range(days, 0, -1):
            day = self.today - timedelta(days=back)
            # A holiday every so often, so streaks and calendars have realistic gaps.
            if (day.month, day.day) in {(12, 25), (12, 26), (1, 1)} or (back % 180) in range(
                100, 108
            ):
                if days > 120:
                    continue
            if rng.random() > per_week / 7:
                continue
            name = rotation[number % len(rotation)]
            number += 1
            kind, plan = SPLIT[name]
            progress = strength * (1 + gain * (1 - back / days) ** 0.8)
            start = datetime(day.year, day.month, day.day, rng.choice((6, 7, 12, 17, 18, 19)), 15)
            minutes = rng.randint(42, 88)
            workout = TrainingWorkout(
                user_id=user_id,
                client_session_id=str(uuid.UUID(int=rng.getrandbits(128), version=4)),
                name=name,
                workout_date=day,
                category=WorkoutCategory[kind],
                duration_minutes=minutes,
                start_time=start.time(),
                end_time=(start + timedelta(minutes=minutes)).time(),
                notes=rng.choice((None, None, None, "Felt strong today", "Short on sleep")),
                created_at=start,
            )
            for order, (exercise, base) in enumerate(plan):
                if exercise not in exercises:
                    continue
                movement = WorkoutMovement(exercise_id=exercises[exercise], order_index=order)
                for position in range(rng.choice((3, 3, 4, 4))):
                    weight = base * progress * (0.6 if position == 0 else rng.uniform(0.96, 1.03))
                    movement.sets.append(
                        WorkoutSet(
                            order_index=position,
                            reps=rng.randint(5, 12),
                            weight_kg=round(weight / 2.5) * 2.5,
                            rpe=rng.choice((None, 7, 8, 8.5, 9)),
                            rest_seconds=rng.choice((90, 120, 180)),
                            warmup=position == 0,
                            completed=True,
                        )
                    )
                workout.movements.append(movement)
            db.add(workout)
        body = 84 - rng.uniform(0, 14)
        for back in range(0, days, 2 if days < 1000 else 3):
            if username == "sample-regular" and back == 0:
                continue
            drift = 3.5 * (back / days) if username != "sample-edge" else 0
            db.add(
                BodyMeasurement(
                    user_id=user_id,
                    measurement_date=self.today - timedelta(days=back),
                    weight_kg=round(body + drift + rng.uniform(-0.6, 0.6), 1),
                    body_fat_pct=round(16 + drift, 1) if back % 6 == 0 else None,
                )
            )
        for back in range(2, days, 5):
            activity = rng.choice(("Running", "Cycling", "Incline walk", "Rowing"))
            duration = rng.randint(18, 65)
            speed = {"Running": 10.2, "Cycling": 26.0, "Incline walk": 5.4, "Rowing": 12.0}[
                activity
            ]
            db.add(
                CardioSession(
                    user_id=user_id,
                    session_date=self.today - timedelta(days=back),
                    activity_type=activity,
                    duration_minutes=duration,
                    average_heart_rate_bpm=rng.randint(118, 158),
                    distance_km=round(speed * duration / 60, 2),
                    calories_kcal=round(duration * 9.5),
                    incline_percent=8 if activity == "Incline walk" else None,
                    qualifies_zone2=rng.random() < 0.6,
                )
            )
        db.flush()
        rebuild_personal_records(db, user_id)
        bump_workout_cache_revision(db, user_id)
        db.commit()

    def friendships(self, db) -> None:
        from app.models import Friendship

        def friends(a: str, b: str, *, status: str = "accepted") -> None:
            low, high = sorted((self.users[a], self.users[b]))
            db.add(
                Friendship(
                    member_a_id=low,
                    member_b_id=high,
                    requested_by_id=self.users[b],
                    status=status,
                    accepted_at=datetime.now(UTC) if status == "accepted" else None,
                    notification_seen=status == "accepted",
                )
            )

        keys = [f"sample-{key}" for key, _ in FRIENDS]
        for key in keys:
            friends("sample-heavy", key)
        for key in (*keys[:3], "sample-heavy"):
            friends("sample-regular", key)
        for key in (keys[8], keys[0], keys[1]):
            friends("sample-edge", key)
        friends("sample-regular", keys[4], status="pending")
        friends(keys[0], keys[1])
        friends(keys[2], keys[3])

    # --- helpers over the API ------------------------------------------------------------------

    def call(self, method: str, path: str, *, ok: tuple[int, ...] = (200, 201, 204), **kwargs):
        response = self.client.request(method, f"/api{path}", **kwargs)
        if response.status_code not in ok:
            raise SystemExit(f"{method} {path} -> {response.status_code} {response.text[:400]}")
        return response.json() if response.content else None

    def sign_in(self, username: str) -> None:
        self.client.cookies.clear()
        self.call("POST", "/auth/login", json={"username": username, "password": PASSWORD})
        self.exercises = {item["name"]: item["id"] for item in self.call("GET", "/exercises")}

    def photo(self, label: str) -> None:
        data = picture(self.rng, (1200, 1200), label)
        self.call("PUT", "/profile/photo", files={"file": ("me.jpg", data, "image/jpeg")})

    def sharing(self, **changes) -> None:
        choices = dict.fromkeys(
            (
                "share_notes",
                "share_cardio",
                "share_body_weight",
                "share_body_sizes",
                "share_goals",
                "share_machine_photos",
            ),
            True,
        )
        self.call("PUT", "/sharing", json={"visibility": "public", **choices, **changes})

    def day(self, back: int) -> str:
        return (self.today - timedelta(days=back)).isoformat()

    def workout_photos(self, count: int, every: int) -> None:
        workouts = self.call("GET", "/workouts")
        for index, workout in enumerate(workouts[: count * every : every]):
            for shot in range(1 + index % 3):
                data = picture(self.rng, (1500, 2000), f"{workout['name']} {shot + 1}")
                self.call(
                    "POST",
                    f"/workouts/{workout['id']}/photos",
                    files={"file": (f"set-{shot}.jpg", data, "image/jpeg")},
                )

    def machine_photos(self, names: tuple[str, ...]) -> list[str]:
        ids = []
        for name in names:
            data = picture(self.rng, (1600, 1200), name[:18])
            photo = self.call(
                "POST",
                f"/exercises/{self.exercises[name]}/machine-photos",
                files={"file": ("machine.jpg", data, "image/jpeg")},
                data={"caption": f"{name} by the window"[:160]},
            )
            ids.append(photo["id"])
        return ids

    def split(self, name: str, *, rep_range: bool = True) -> None:
        types = {item["name"]: item["id"] for item in self.call("GET", "/workout-types")}
        days = []
        for label in ("Push A", "Pull A", "Legs A", None, "Upper", "Lower", None):
            if label is None:
                days.append({"workout_type_id": None, "movements": []})
                continue
            kind, plan = SPLIT[label]
            wanted = kind.replace("_", " ").title()
            days.append(
                {
                    "workout_type_id": types.get(wanted) or next(iter(types.values())),
                    "movements": [
                        {
                            "exercise_id": self.exercises[exercise],
                            "sets": [{"reps": 10, "rest_seconds": 120}] * 3,
                            **({"rep_range": {"min": 8, "max": 12}} if rep_range else {}),
                        }
                        for exercise, _ in plan
                        if exercise in self.exercises
                    ],
                }
            )
        routine = self.call(
            "POST",
            "/routines",
            json={
                "name": name,
                "days": days,
                "schedule": {"start_date": self.day(28), "enabled": True},
            },
        )
        self.call("POST", f"/routines/{routine['id']}/use", ok=(200, 201, 204, 409, 422), json={})

    def sizes(self, count: int, gap: int) -> None:
        base = dict(neck=38, chest=102, waist=84, hips=98, left_arm=36, right_arm=36.5)
        base |= dict(left_thigh=58, right_thigh=58.5, left_calf=38, right_calf=38)
        for index in range(count):
            sizes = {
                f"{part}_cm": round(size + (count - index) * 0.12 + self.rng.uniform(-0.3, 0.3), 1)
                for part, size in base.items()
            }
            self.call(
                "PUT",
                "/body-sizes",
                json={"measurement_date": self.day((count - 1 - index) * gap + 1), **sizes},
            )

    def goal(self, start: float, target: float) -> None:
        self.call(
            "POST",
            "/body-weight-goals",
            json={
                "start_date": self.day(30),
                "target_date": self.day(-60),
                "start_weight_kg": start,
                "target_weight_kg": target,
            },
        )

    # --- the four accounts ---------------------------------------------------------------------

    def regular(self) -> None:
        self.sign_in("sample-regular")
        self.photo("Riley")
        self.sharing()
        self.split("Upper / Lower / PPL")
        self.sizes(5, 14)
        weight = self.call("GET", "/body-measurements")[0]["weight_kg"]
        self.goal(weight + 1.5, round(weight - 2, 1))
        self.call(
            "POST", "/training-blocks", json={"name": "Autumn strength", "start_date": self.day(60)}
        )
        self.workout_photos(5, 3)
        self.machine_photos(("Leg Press", "Lat Pulldown"))

    def heavy(self) -> None:
        self.sign_in("sample-heavy")
        self.photo("Hayden")
        self.sharing()
        for name, color in (("Conditioning", "#c2410c"), ("Arms & abs", "#7c3aed")):
            self.call("POST", "/workout-types", json={"name": name, "color": color})
        self.split("Five-day strength")
        self.split("Deload week")
        self.sizes(36, 30)
        weight = self.call("GET", "/body-measurements")[0]["weight_kg"]
        self.goal(weight - 1, round(weight + 2.5, 1))
        for index in range(18, 0, -1):
            self.call(
                "POST",
                "/training-blocks",
                json={
                    "name": ("Hypertrophy", "Strength", "Peak")[index % 3] + f" {19 - index}",
                    "start_date": self.day(index * 84),
                    "deload": index % 6 == 0,
                },
                ok=(200, 201, 409, 422),
            )
        self.workout_photos(40, 4)
        self.machine_photos(
            ("Leg Press", "Lat Pulldown", "Seated Cable Row", "Leg Extension", "Seated Leg Curl")
        )

    def edge(self) -> None:
        self.sign_in("sample-edge")
        self.call(
            "PUT",
            "/training-preferences",
            json={
                "preferred_weight_unit": "lb",
                "week_start": "sunday",
                "zone2_goal_minutes": 1200,
                "default_rest_seconds": 615,
                "extra_reps_enabled": True,
            },
        )
        self.sharing()
        self.call(
            "POST",
            "/workout-types",
            json={"name": "Posterior chain & accessories, slow day", "color": "#0f766e"},
        )
        customs = [
            self.call(
                "POST",
                "/exercises",
                json={
                    "name": name,
                    "category": "push",
                    "muscle_group": "Shoulders",
                    "equipment": "Cable",
                },
            )["id"]
            for name in LONG_EXERCISES
        ]
        self.split("Maximiliana's descriptive strength split", rep_range=True)
        big = [
            {"reps": 100, "weight_kg": 1247.4, "rpe": 9.5, "rest_seconds": 3600, "partial_reps": 25}
        ]
        long_note = "Seat height nine, back pad three, slow on the way down and pause. " * 6
        for back in (1, 3, 6):
            self.call(
                "POST",
                "/workouts",
                json={
                    "name": "Full body strength, mobility, conditioning and accessories (long one)",
                    "workout_date": self.day(back),
                    "category": "full_body",
                    "duration_minutes": 1439,
                    "notes": long_note,
                    "movements": [
                        {"exercise_id": item, "notes": long_note[:300], "sets": big * 12}
                        for item in (*customs, self.exercises["Leg Press"])
                    ],
                },
            )
        self.call(
            "POST",
            "/cardio",
            json={
                "session_date": self.day(2),
                "activity_type": "Running",
                "duration_minutes": 1440,
                "distance_km": 160.93,
                "calories_kcal": 14500,
                "average_heart_rate_bpm": 121,
            },
        )
        self.goal(136.1, 99.8)
        self.missing_pictures()
        self.draft(customs)

    def missing_pictures(self) -> None:
        """A machine photo and a workout photo whose files have gone from the server's disk."""
        from app.config import get_settings
        from app.database import SessionLocal
        from app.models import MachinePhoto, WorkoutPhoto
        from sqlalchemy import select

        self.machine_photos(("Leg Press",))
        self.workout_photos(2, 1)
        folder = Path(get_settings().data_dir)
        with SessionLocal() as db:
            for model in (MachinePhoto, WorkoutPhoto):
                for photo in db.scalars(
                    select(model).where(model.user_id == self.users["sample-edge"])
                ):
                    for name in (photo.full_filename, photo.thumbnail_filename):
                        for path in folder.rglob(Path(name).name):
                            path.unlink()

    def draft(self, customs: list[str]) -> None:
        now = int(time.time() * 1000)
        sets = [
            {
                "key": f"set-{index}",
                "reps": 12,
                "weight_kg": 102.058 if index else 61.235,
                "rpe": 8.5,
                "rest_seconds": 180,
                "duration_seconds": None,
                "distance_km": None,
                "warmup": index == 0,
                "set_type": "warmup" if index == 0 else "normal",
                "failed": False,
                "notes": "",
                "completed": index < 2,
            }
            for index in range(5)
        ]
        movements = [
            {
                "key": f"movement-{index}",
                "exerciseId": exercise,
                "notes": "",
                "machinePhotoIds": [],
                "machineSettings": [],
                "supersetKey": None,
                "sets": [{**item, "key": f"{index}-{item['key']}"} for item in sets],
            }
            for index, exercise in enumerate(
                (customs[0], self.exercises["Barbell Bench Press"], customs[2])
            )
        ]
        draft = {
            "version": 1,
            "clientSessionId": str(uuid.uuid4()),
            "startedAt": now - 47 * 60_000,
            "updatedAt": now,
            "lastActiveAt": now,
            "name": "Full body strength, mobility, conditioning and accessories",
            "workoutDate": self.today.isoformat(),
            "category": "full_body",
            "notes": "",
            "movements": movements,
        }
        revision = self.call("GET", "/active-workout")["revision"]
        self.call(
            "PUT",
            "/active-workout",
            json={"revision": revision, "base": None, "draft": draft},
        )

    def social(self) -> None:
        """Reactions and comments on recent workouts, from both sides."""
        bodies = (
            "Strong session, nice work",
            "That last set though!",
            "How long are you resting between sets on the big lifts these days? Looks quick.",
            "🔥🔥",
        )
        owners = {"sample-heavy": 18, "sample-regular": 8, "sample-edge": 2}
        recent = {}
        for owner, count in owners.items():
            self.sign_in(owner)
            recent[owner] = [item["id"] for item in self.call("GET", "/workouts")[:count]]
        for key in ("sample-avery", "sample-blake", "sample-casey", "sample-heavy"):
            self.sign_in(key)
            for owner, ids in recent.items():
                if owner == key:
                    continue
                for index, workout in enumerate(ids):
                    if self.rng.random() < 0.6:
                        self.call(
                            "PUT",
                            f"/sharing/workouts/{workout}/reaction",
                            json={"reaction": self.rng.choice(("💪", "🔥", "👏", "🎉"))},
                            ok=(200, 201, 204, 403, 404),
                        )
                    if index < 6 and self.rng.random() < 0.5:
                        self.call(
                            "POST",
                            f"/sharing/workouts/{workout}/comments",
                            json={"body": self.rng.choice(bodies)},
                            ok=(200, 201, 204, 403, 404),
                        )


if __name__ == "__main__":
    main()
