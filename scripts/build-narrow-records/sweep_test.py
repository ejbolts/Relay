"""Records worked out for one exercise or one workout alone must be exactly the ones a replay of
the whole history gives, whatever else that history holds."""

from __future__ import annotations

import json
import random
from collections import Counter
from datetime import UTC, date, datetime, timedelta

import pytest
from conftest import make_user
from sqlalchemy import literal_column, select
from test_machine_photo_merge import merge
from test_personal_records import stored_records
from test_tracker import upload_machine_photo
from test_weight_mapping import leg_press, log

import app.tracker as tracker
from app.auth import create_user_session
from app.config import get_settings
from app.database import SessionLocal
from app.models import (
    BodyMeasurement,
    CardioSession,
    Exercise,
    ExerciseKind,
    MachinePhoto,
    SetType,
    TrainingWorkout,
    User,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
    new_uuid,
)
from app.training_blocks import TrainingBlock, TrainingBlocks
from app.training_metrics import rebuild_personal_records, set_setting

SEEDS = range(100, 150)
FIRST_DAY = date(2026, 1, 1)
STRENGTH, CARDIO = ExerciseKind.STRENGTH, ExerciseKind.CARDIO
EXERCISES = {
    "Barbell Bench Press": (STRENGTH, "Barbell"),
    "Pull-up": (STRENGTH, "Bodyweight"),
    "Assisted Pull-up": (STRENGTH, "Bodyweight"),
    "Leg Press": (STRENGTH, "Machine"),
    "Running": (CARDIO, "Treadmill"),
    "Rowing": (CARDIO, "Rowing machine"),
}
SET_TYPES = (*[SetType.NORMAL] * 6, SetType.WARMUP, SetType.DROP)
# Every change that rebuilds only its own exercises' records.
CHANGES = (
    "log cardio",
    "log cardio",
    "change cardio distance",
    "change cardio distance",
    "log workout",
    "edit workout",
    *["delete workout"] * 4,  # Few deletions hand a record on to a later set.
    "merge machines",
    "delete machine",
)


class RandomAccount:
    """A signed-in account with a random history, and random changes to it through the API."""

    def __init__(self, client, seed: int):
        self.client, self.rng = client, random.Random(seed)
        self.user_id = make_user(f"random-{seed}")
        self.days = self.rng.choice((15, 60, 300))
        self.ids = {name: new_uuid() for name in EXERCISES}
        settings = get_settings()
        with SessionLocal() as db:
            self.add_exercises(db)
            photos = self.add_machines(db)
            self.add_settings(db, photos)
            for _ in range(self.rng.randint(15, 35)):
                self.add_workout(db, photos)
            rebuild_personal_records(db, self.user_id)
            token = create_user_session(db, db.get(User, self.user_id), settings, "testclient")
            db.commit()
        client.cookies.set(settings.session_cookie, token)

    def day(self) -> date:
        return FIRST_DAY + timedelta(days=self.rng.randint(0, self.days))

    def some_days(self, most: int) -> list[date]:
        return sorted({self.day() for _ in range(self.rng.randint(1, most))})

    def add_exercises(self, db) -> None:
        for name, (kind, equipment) in EXERCISES.items():
            db.add(
                Exercise(
                    id=self.ids[name],
                    user_id=self.user_id,
                    name=name,
                    kind=kind,
                    category=WorkoutCategory.PULL,
                    muscle_group="Lats",
                    equipment=equipment,
                )
            )
        db.flush()

    def add_machines(self, db) -> list[MachinePhoto]:
        photos = []
        for _ in range(4):
            photo_id = new_uuid()
            photo = MachinePhoto(
                id=photo_id,
                user_id=self.user_id,
                exercise_id=self.ids["Leg Press"],
                caption="Machine",
                original_filename="machine.webp",
                full_filename=f"{photo_id}.webp",
                thumbnail_filename=f"{photo_id}-small.webp",
                file_size=1,
                width=1,
                height=1,
            )
            db.add(photo)
            db.flush()
            photos.append(photo)
        return photos

    def add_settings(self, db, photos: list[MachinePhoto]) -> None:
        reference, *others = [photo.id for photo in photos]
        mapping = {
            "enabled": self.rng.random() < 0.9,
            "reference_machine_id": reference,
            "machines": {other: [self.rng.choice((30, 40, 80)), 50] for other in others[:2]},
        }
        blocks = TrainingBlocks(
            blocks=[
                TrainingBlock(id=new_uuid(), name="Block", start_date=day)
                for day in self.some_days(3)
            ],
            fresh_starts=self.some_days(2),
        )
        for key, value in (
            (f"weight_mapping:{self.ids['Leg Press']}", json.dumps(mapping)),
            ("preferred_weight_unit", self.rng.choice(("kg", "lb"))),
            ("training_blocks", blocks.model_dump_json()),
        ):
            set_setting(db, self.user_id, key, value)
        for day in self.some_days(6):
            kg = self.rng.uniform(60, 100)
            db.add(BodyMeasurement(user_id=self.user_id, measurement_date=day, weight_kg=kg))

    def add_workout(self, db, photos: list[MachinePhoto]) -> None:
        workout = TrainingWorkout(
            user_id=self.user_id,
            name="Random",
            workout_date=self.day(),
            category=WorkoutCategory.PULL,
            # Workouts of one day can share the moment they were saved at.
            created_at=datetime(2026, 1, 1, second=self.rng.randint(0, 1), tzinfo=UTC),
        )
        for index, movement in enumerate(self.movements([photo.id for photo in photos])):
            workout.movements.append(
                WorkoutMovement(
                    exercise_id=movement["exercise_id"],
                    order_index=index,
                    machine_photos=[p for p in photos if p.id in movement["machine_photo_ids"]],
                    sets=[
                        WorkoutSet(order_index=order, **values)
                        for order, values in enumerate(movement["sets"])
                    ],
                )
            )
        db.add(workout)
        db.flush()
        tracker.sync_workout_cardio_sessions(db, workout)

    def movements(self, machines: list[str]) -> list[dict]:
        """Movements as the API takes them, with strength and cardio in one workout."""
        choice, movements = self.rng.choice, []
        names = self.rng.sample(list(EXERCISES), self.rng.randint(1, 3))
        if "Leg Press" not in names and self.rng.random() < 0.6:
            names.append("Leg Press")  # Often, so that its machines have sets to compare.
        for name in names:
            pinned = machines if name == "Leg Press" else []
            sets = []
            for _ in range(self.rng.randint(1, 3)):
                values = {"set_type": choice(SET_TYPES)}
                # The API refuses a workout without a completed set.
                values["completed"] = not sets or self.rng.random() < 0.8
                if EXERCISES[name][0] == CARDIO:
                    values["duration_seconds"] = choice((None, 600, 1200, 1800, 2400))
                    values["distance_km"] = choice((None, 1, 2.5, 5, 10))
                else:
                    values["weight_kg"] = choice((None, 0, 20, 40, 60, 61.23496995, 65, 70, 80))
                    values["reps"] = choice((None, 1, 3, 5, 6, 8, 10, 12, 31))
                    values["assisted_reps"] = choice((None, 2))
                    values["bodyweight_kg"] = choice((None, None, 75.5))
                    values["failed"] = self.rng.random() < 0.1
                    values["target_reps"] = choice((None, 5))
                    values["machine_photo_id"] = choice((None, *pinned))
                sets.append(values)
            movements.append(
                {"exercise_id": self.ids[name], "machine_photo_ids": pinned, "sets": sets}
            )
        return movements

    def saved(self, model, *where) -> list[str]:
        """The account's rows of a table, in the order they were stored."""
        with SessionLocal() as db:
            mine = select(model.id).where(model.user_id == self.user_id, *where)
            return list(db.scalars(mine.order_by(literal_column("rowid"))))

    def workout(self) -> dict:
        machines = self.saved(MachinePhoto, MachinePhoto.merged_into_id.is_(None))
        return {
            "name": "Random",
            "workout_date": str(self.day()),
            "category": "pull",
            "movements": self.movements(machines),
        }

    def change(self, kind: str) -> None:
        rng, api = self.rng, self.client
        if kind == "log cardio":
            name = rng.choice(("Running", "Rowing"))
            cardio = {
                "session_date": str(self.day()),
                "activity_type": name,
                "exercise_id": self.ids[name],
                "duration_minutes": rng.choice((10, 20, 30, 45)),
                "distance_km": rng.choice((None, 2.5, 5, 12)),
            }
            response = api.post("/api/cardio", json=cardio)
        elif kind == "change cardio distance":
            session = rng.choice(self.saved(CardioSession))
            distance = {"distance_km": rng.choice((None, 3, 7, 15))}
            response = api.patch(f"/api/cardio/{session}/metrics", json=distance)
        elif kind == "log workout":
            response = api.post("/api/workouts", json=self.workout())
        elif kind == "edit workout":
            workout = rng.choice(self.saved(TrainingWorkout))
            response = api.put(f"/api/workouts/{workout}", json=self.workout())
        elif kind == "delete workout":
            response = api.delete(f"/api/workouts/{rng.choice(self.saved(TrainingWorkout))}")
        else:
            machines = self.saved(MachinePhoto, MachinePhoto.merged_into_id.is_(None))
            keep, other = ({"id": photo_id} for photo_id in rng.sample(machines, 2))
            if kind == "merge machines":
                response = merge(api, self.ids["Leg Press"], keep, other)
            else:
                response = api.delete(
                    f"/api/machine-photos/{keep['id']}", params={"detach_from_workouts": True}
                )
        assert response.is_success, response.text


def check_reads(account: RandomAccount) -> Counter:
    """One exercise's, one workout's and one exercise in one workout's records, against the same
    rows of the whole list. Returns how many of each scope that list holds."""
    workouts = account.saved(TrainingWorkout)
    reads = [(exercise_id, None) for exercise_id in account.ids.values()]
    reads += [(None, workout_id) for workout_id in account.rng.sample(workouts, 8)]
    reads += [(exercise_id, account.rng.choice(workouts)) for exercise_id in account.ids.values()]
    with SessionLocal() as db:
        user = db.get(User, account.user_id)
        everything = tracker.personal_records(db, user, None, None, True, True)
        for exercise_id, workout_id in reads:
            expected = [
                record
                for record in everything
                if exercise_id in (None, record.exercise_id)
                and workout_id in (None, record.workout_id)
            ]
            got = tracker.personal_records(db, user, exercise_id, workout_id, True, True)
            assert got == expected, f"{exercise_id=}, {workout_id=}"
    return Counter(record.scope for record in everything)


def test_random_histories_have_the_same_records_worked_out_narrowly_and_in_full(client):
    moved, scopes = Counter(), Counter()
    for seed in SEEDS:
        account, step = RandomAccount(client, seed), "at first"
        try:
            # Compares the stored records with a full rebuild's.
            _, before = stored_records(account.user_id)
            for step in account.rng.sample(CHANGES, len(CHANGES)):
                account.change(step)
                _, after = stored_records(account.user_id)
                moved[step] += after != before
                before = after
            scopes += check_reads(account)
        except AssertionError as error:
            error.add_note(f"Seed {seed}, after: {step}")
            raise
    # Neither comparison says anything about changes and scopes that hold no records.
    assert all(moved[kind] for kind in CHANGES), moved
    assert all(scopes[scope] > 10 for scope in ("all_time", "block", "fresh_start")), scopes


@pytest.mark.parametrize(
    ("first", "deleted"),
    [("Hammer", "Cybex"), ("Unmapped", "Hammer")],
    ids=["converted machine", "reference machine no workout uses"],
)
def test_deleting_a_machine_updates_the_records_its_conversion_decided(client, first, deleted):
    exercise = leg_press(client)
    machines = {
        name: upload_machine_photo(client, exercise, name, colour)["id"]
        for name, colour in (("Hammer", "red"), ("Cybex", "blue"), ("Unmapped", "green"))
    }
    mapping = {
        "enabled": True,
        "reference_machine_id": machines["Hammer"],
        "machines": [{"id": machines["Cybex"], "machine_kg": 100, "reference_kg": 50}],
    }
    path = f"/api/exercises/{exercise}/weight-mapping"
    assert client.put(path, json=mapping).status_code == 200
    log(client, exercise, 2, [machines[first]], 60)
    # 50 kg in the Hammer's weights, so no record while the conversion counts.
    cybex_day = log(client, exercise, 1, [machines["Cybex"]], 100)
    assert client.get("/api/personal-records").json() == []

    photo = f"/api/machine-photos/{machines[deleted]}"
    response = client.delete(photo, params={"detach_from_workouts": True})
    assert response.status_code == 204, response.text
    records = client.get("/api/personal-records").json()
    assert {record["workout_id"] for record in records} == {cybex_day["id"]}
    stored_records(client.user["id"])


def test_cardio_changes_leave_other_records_alone(client):
    exercises = {item["name"]: item["id"] for item in client.get("/api/exercises").json()}
    for days_ago, kg in ((3, 80), (2, 90)):
        log(client, exercises["Barbell Bench Press"], days_ago, [], kg)

    def run(day: str, km: float) -> dict:
        cardio = {
            "session_date": day,
            "activity_type": "Running",
            "exercise_id": exercises["Running"],
            "duration_minutes": 30,
            "distance_km": km,
        }
        response = client.post("/api/cardio", json=cardio)
        assert response.status_code == 201, response.text
        return response.json()

    def rows() -> dict[str, set[str]]:
        """Each exercise's stored record rows: a rebuild gives them new ids."""
        by_exercise = {}
        for record in client.get("/api/personal-records").json():
            by_exercise.setdefault(record["exercise_name"], set()).add(record["id"])
        return by_exercise

    run("2026-01-01", 5)
    bench = rows()["Barbell Bench Press"]
    session = run("2026-01-08", 6)
    logged = rows()
    assert logged["Barbell Bench Press"] == bench
    assert logged["Running"]

    path = f"/api/cardio/{session['id']}"
    assert client.patch(f"{path}/calories", json={"calories_kcal": 300}).status_code == 200
    assert rows() == logged
    assert client.patch(f"{path}/metrics", json={"distance_km": 4}).status_code == 200
    assert rows() == {"Barbell Bench Press": bench}
    stored_records(client.user["id"])
