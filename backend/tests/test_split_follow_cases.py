"""Where a split that follows workouts stands before and after a device sends its waiting ones."""

import json
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

from test_account_archive import download, send
from test_training_split import recommended, save_split

from app import training_split
from app.database import SessionLocal
from app.models import ServerSetting, TrainingWorkout, WorkoutCategory
from app.tracker_schemas import TrainingSplit
from app.training_metrics import set_setting
from app.training_split import (
    ANY_ORDER_KEY,
    TRAINING_SPLIT_KEY,
    first_any_order_day,
    shift_split,
    split_read,
    start_any_order,
)

SHARED = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "splitFollowCases.json").read_text("utf-8")
)
CASES = SHARED["cases"]
START = date(2026, 10, 26)


def stands(user_id: str, case: dict) -> tuple[int | None, int | None]:
    """The split's next day with the counted workouts, and with the waiting ones as well."""
    split = TrainingSplit(
        name="My split",
        start_date=START,
        steps=[
            {"workout_type_id": types[0] if types else None, "extra_workout_type_ids": types[1:]}
            for types in case["split"]
        ],
    )
    with SessionLocal() as db:  # Never committed, so each case starts from nothing.
        set_setting(db, user_id, TRAINING_SPLIT_KEY, split.model_dump_json())
        db.merge(ServerSetting(key=ANY_ORDER_KEY, value=SHARED["anyOrderFrom"]))

        def log(workouts: list, saved_at: datetime) -> None:
            for index, (day, category, start_time) in enumerate(workouts):
                db.add(
                    TrainingWorkout(
                        user_id=user_id,
                        name=category,
                        workout_date=date.fromisoformat(day),
                        category=WorkoutCategory(category),
                        start_time=time.fromisoformat(start_time) if start_time else None,
                        end_time=time(23, 59) if start_time else None,
                        created_at=saved_at + timedelta(minutes=index),
                    )
                )
            db.flush()

        def next_step(day: str) -> int | None:
            return split_read(db, user_id, split, date.fromisoformat(day)).next_step

        log(case["counted"], datetime(2026, 11, 1, 10, tzinfo=UTC))
        if "skipTo" in case:
            shift_split(db, user_id, case["skipTo"], START)
            db.flush()
        before = next_step(case["seen"])
        log(case["waiting"], datetime(2026, 11, 1, 12, tzinfo=UTC))
        return before, next_step(case["today"])


def test_splits_stand_where_the_shared_cases_say(client):
    # The same cases check upNextDone in frontend/src/upNextDone.test.ts.
    expected = {case["name"]: (case["next"], case["then"]) for case in CASES}
    assert {case["name"]: stands(client.user["id"], case) for case in CASES} == expected


def test_the_first_day_for_another_order_is_stored_once(client, monkeypatch):
    def start_server(latest: date) -> date | None:
        monkeypatch.setattr(training_split, "latest_day", lambda: latest)
        with SessionLocal() as db:
            start_any_order(db)
        with SessionLocal() as db:
            return first_any_order_day(db)

    with SessionLocal() as db:  # As before the first start with this rule.
        db.delete(db.get(ServerSetting, ANY_ORDER_KEY))
        db.commit()
        assert first_any_order_day(db) is None
    # The first day no member is in yet, whatever their time zone.
    assert start_server(date(2026, 11, 8)) == date(2026, 11, 9)
    assert start_server(date(2026, 12, 24)) == date(2026, 11, 9)


def test_the_split_comes_with_that_day(client):
    with SessionLocal() as db:
        stored = first_any_order_day(db)
    assert stored is not None  # From the start of this server.
    split = {
        "name": "My split",
        "start_date": START.isoformat(),
        "steps": [{"workout_type_id": "upper"}, {"workout_type_id": "cardio"}],
    }
    # An app can send back the split as it got it. The day stays the server's own.
    for sent in (split, {**split, "any_order_from": "2020-01-01"}):
        saved = client.put("/api/training-split", json=sent)
        assert saved.status_code == 200, saved.text
        assert saved.json()["any_order_from"] == stored.isoformat()
    assert client.get("/api/training-split").json()["any_order_from"] == stored.isoformat()
    # A split by date doesn't follow workouts.
    by_date = client.put("/api/training-split", json={**split, "progression": "calendar"})
    assert by_date.json()["any_order_from"] is None


def rule_starts(day: date) -> None:
    with SessionLocal() as db:
        db.merge(ServerSetting(key=ANY_ORDER_KEY, value=day.isoformat()))
        db.commit()


def lift_then_run(test_client, day: date) -> None:
    """Upper, Cardio, Lower from ``day``, with Upper at 17:00 and a run without a time on it."""
    save_split(test_client, "upper", "cardio", "lower", start_date=str(day), progression="workouts")
    exercise = test_client.get("/api/exercises").json()[0]
    for category, times in (
        ("upper", {"start_time": "17:00", "end_time": "18:00"}),
        ("cardio", {}),
    ):
        logged = test_client.post(
            "/api/workouts",
            json={
                "name": category,
                "workout_date": str(day),
                "category": category,
                "movements": [
                    {"exercise_id": exercise["id"], "sets": [{"reps": 5, "completed": True}]}
                ],
                **times,
            },
        )
        assert logged.status_code == 201, logged.text


def test_an_account_created_after_that_day_counts_the_same_way(client, other_client):
    rule_starts(date(2026, 11, 9))  # Long before both accounts here were made.
    for account in (client, other_client):
        lift_then_run(account, date(2026, 11, 10))
        assert recommended(account, "2026-11-10")["category"] == "lower"


def test_a_restored_account_goes_by_the_day_of_the_server_it_is_on(client):
    day = date(2026, 11, 10)
    rule_starts(day)
    lift_then_run(client, day)
    archive = download(client)
    save_split(client, "push", "pull")
    assert send(client, archive).status_code == 200
    assert recommended(client, str(day))["category"] == "lower"
    # On another server the rule can start later. Its days before that count as they always did,
    # and the archive brings no day of its own.
    rule_starts(day + timedelta(days=1))
    assert send(client, archive).status_code == 200
    split = client.get("/api/training-split").json()
    assert split["any_order_from"] == str(day + timedelta(days=1))
    assert recommended(client, str(day))["category"] == "cardio"
