"""Where a split that follows workouts stands before and after a device sends its waiting ones."""

import json
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

from app.database import SessionLocal
from app.models import TrainingWorkout, WorkoutCategory
from app.tracker_schemas import TrainingSplit
from app.training_metrics import set_setting
from app.training_split import TRAINING_SPLIT_KEY, shift_split, split_read

CASES = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "splitFollowCases.json").read_text("utf-8")
)["cases"]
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
