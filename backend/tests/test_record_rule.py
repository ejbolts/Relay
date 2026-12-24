"""Which sets can be a record on assisted and bodyweight lifts, and the awards the former rule
earned (see app.former_records)."""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

import pytest
from sqlalchemy import delete, select
from test_profile_borders import borders, import_csv, named, stats, wear, weigh_in, workout

from app import derived_data, profile_borders
from app.database import SessionLocal
from app.derived_data import FINGERPRINT_KEY, RECORD_RULE_KEY, refresh_derived_data
from app.former_records import former_records
from app.models import (
    Exercise,
    PersonalRecord,
    PersonalRecordType,
    ServerSetting,
    TrainingWorkout,
    WorkoutMovement,
)

CASES = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "recordRuleCases.json").read_text("utf-8")
)
START = date(2026, 1, 5)


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def make(test_client, name: str, equipment: str | None = "Machine") -> str:
    response = test_client.post(
        "/api/exercises",
        json={"name": name, "category": "pull", "muscle_group": "Lats", "equipment": equipment},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def log(test_client, day: date, sets: dict[str, tuple[float | None, int]]) -> str:
    """One workout with one set of each named exercise."""
    response = test_client.post(
        "/api/workouts",
        json={
            "name": "Pull",
            "workout_date": str(day),
            "category": "pull",
            "movements": [
                {
                    "exercise_id": named(test_client, name)["id"],
                    "sets": [{"weight_kg": weight, "reps": reps}],
                }
                for name, (weight, reps) in sets.items()
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def record_values(test_client) -> dict[str, float]:
    return {
        item["workout_id"]: item["value"]
        for item in test_client.get("/api/personal-records").json()
    }


def as_before_the_rule(test_client, *held: tuple[str, str]) -> None:
    """Leave the database as the release before did: these (exercise, workout) records, and no
    start with the present rule yet."""
    with SessionLocal() as db:
        user_id = test_client.user["id"]
        db.execute(delete(PersonalRecord).where(PersonalRecord.user_id == user_id))
        for name, workout_id in held:
            movement = db.scalar(
                select(WorkoutMovement)
                .join(Exercise)
                .where(WorkoutMovement.workout_id == workout_id, Exercise.name == name)
            )
            db.add(
                PersonalRecord(
                    user_id=user_id,
                    exercise_id=movement.exercise_id,
                    workout_id=workout_id,
                    set_id=movement.sets[0].id,
                    achieved_date=db.get(TrainingWorkout, workout_id).workout_date,
                    record_type=PersonalRecordType.RELATIVE_STRENGTH,
                    value=1,
                    unit="× BW",
                )
            )
        db.execute(
            delete(ServerSetting).where(ServerSetting.key.in_([RECORD_RULE_KEY, FINGERPRINT_KEY]))
        )
        db.commit()


def start_server() -> None:
    with SessionLocal() as db:
        refresh_derived_data(db)


def badges(test_client) -> dict[str, str]:
    listed = test_client.get("/api/profile/badges").json()["badges"]
    return {item["key"]: item["earned_on"] for item in listed if item["earned_on"]}


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_records_match_the_shared_cases(client, case):
    # The same cases check the live workout's records in frontend/src/recordRule.test.ts.
    if case["bodyweight_kg"]:
        weigh_in(client, START, case["bodyweight_kg"])
    make(client, **case["exercise"])
    name = case["exercise"]["name"]
    workouts = [
        log(client, START + timedelta(days=index), {name: tuple(entry)})
        for index, entry in enumerate(case["sets"])
    ]
    found = record_values(client)
    assert [found.get(workout_id) for workout_id in workouts] == case["records"]

    # The best a live workout has to beat is the one those records leave.
    if case["bodyweight_kg"]:
        baseline = next(
            item
            for item in client.get(
                "/api/exercise-history-baselines", params={"before": "2026-03-01"}
            ).json()
            if item["exercise_id"] == named(client, name)["id"]
        )
        assert baseline["strength_best"]["value"] == [v for v in case["records"] if v][-1]


def test_a_set_with_less_help_shows_what_it_lifted(client):
    weigh_in(client, START, 80)
    make(client, "Assisted Pull-up")
    log(client, START, {"Assisted Pull-up": (40, 8)})
    better = log(client, START + timedelta(days=1), {"Assisted Pull-up": (20, 8)})
    (record,) = client.get("/api/personal-records").json()
    assert (record["workout_id"], record["record_type"]) == (better, "relative_strength")
    # Help stays as typed, for apps of any version.
    assert (record["weight_kg"], record["normalized_weight"], record["unit"]) == (20, 20, "× BW")


THREE = ("Assisted Pull-up", "Assisted Dips", "Assisted Chin-up")


def more_help(test_client) -> str:
    """Three assisted lifts with more help the second time: three "records" and a Hat-trick
    before 1.5.0, none since. Returns the workout with them."""
    weigh_in(test_client, START, 80)
    for name in THREE:
        make(test_client, name)
    log(test_client, START, dict.fromkeys(THREE, (20, 8)))
    earning = log(test_client, START + timedelta(days=2), dict.fromkeys(THREE, (60, 8)))
    as_before_the_rule(test_client, *((name, earning) for name in THREE))
    return earning


def test_awards_earned_under_the_former_rule_are_kept(client):
    """Holders keep a border worn and a badge pinned, with their dates, while the records behind
    them are corrected."""
    earning = more_help(client)
    day = str(START + timedelta(days=2))
    assert borders(client)["hat-trick"]["unlocked_on"] == day
    assert badges(client)["first-pr"] == day
    assert wear(client, "hat-trick").status_code == 200
    pinned = client.put("/api/profile/badges/pins", json={"badges": ["first-pr"]})
    assert pinned.status_code == 200

    # The server is updated and restarted, and training goes on.
    start_server()
    start_server()
    assert record_values(client) == {}
    log(client, START + timedelta(days=4), dict.fromkeys(THREE, (70, 8)))
    held = borders(client)["hat-trick"]
    assert (held["unlocked_on"], held["unlocked_workout_id"]) == (day, earning)
    assert client.get("/api/profile/borders").json()["selected"] == "hat-trick"
    collection = client.get("/api/profile/badges").json()
    assert collection["pinned"] == ["first-pr"]
    assert badges(client)["first-pr"] == day

    # Deleting the training behind them costs them, and the app says so first.
    impact = client.get(f"/api/workouts/{earning}/border-impact").json()
    assert "hat-trick" in [item["key"] for item in impact["borders"]]
    assert "first-pr" in [item["key"] for item in impact["badges"]]
    assert client.delete(f"/api/workouts/{earning}").status_code == 204
    assert borders(client)["hat-trick"]["unlocked"] is False
    assert "first-pr" not in badges(client)


def test_a_holder_who_never_opened_the_collection_keeps_the_day_too(client):
    weigh_in(client, START, 80)
    log(client, START, {"Pull-up": (0, 5)})
    empty = log(client, START + timedelta(days=1), {"Pull-up": (None, 6)})
    typed = log(client, START + timedelta(days=2), {"Pull-up": (0, 7)})
    as_before_the_rule(client, ("Pull-up", typed))
    start_server()
    # The empty set now holds an earlier record, which moves no date.
    assert set(record_values(client)) == {empty, typed}
    assert badges(client)["first-pr"] == str(START + timedelta(days=2))


def test_a_record_over_the_same_pounds_is_corrected_and_its_badge_kept(client):
    # 100 lb imported, which rounds it down to grams, then typed in the app.
    import_csv(client, f"{START},Sample Press,,100,9,,,,FALSE\n")
    again = log(client, START + timedelta(days=1), {"Sample Press": (100 / 2.2046226218, 9)})
    assert record_values(client) == {}
    assert "first-pr" not in badges(client)
    as_before_the_rule(client, ("Sample Press", again))
    start_server()
    assert record_values(client) == {}
    assert badges(client)["first-pr"] == str(START + timedelta(days=1))


def test_everyone_else_earns_them_under_the_present_rule(client):
    more_help(client)
    as_before_the_rule(client)
    start_server()
    assert borders(client)["hat-trick"]["unlocked"] is False
    assert "first-pr" not in badges(client)
    # Less help, on all three.
    log(client, START + timedelta(days=4), dict.fromkeys(THREE, (10, 8)))
    assert borders(client)["hat-trick"]["unlocked_on"] == str(START + timedelta(days=4))


def test_an_old_rival_that_empty_weights_now_break_up_is_kept(client):
    weigh_in(client, START, 80)
    log(client, START, {"Pull-up": (0, 5)})
    second = log(client, START + timedelta(days=1), {"Pull-up": (0, 6)})
    # Left empty: no record before, the best since. Then a set the empty one stands above.
    empty = log(client, START + timedelta(days=50), {"Pull-up": (None, 9)})
    beaten = log(client, START + timedelta(days=120), {"Pull-up": (0, 7)})
    as_before_the_rule(client, ("Pull-up", second), ("Pull-up", beaten))
    start_server()
    assert set(record_values(client)) == {second, empty}
    assert borders(client)["old-rival"]["unlocked_on"] == str(START + timedelta(days=120))
    # Each workout's records count once, under either rule.
    assert stats(client)["records"] == 3


def test_kept_records_follow_a_merged_exercise(client):
    earning = more_help(client)
    start_server()
    assert stats(client)["records"] == 3
    target = make(client, "Sample Pulldown")
    source = named(client, THREE[0])["id"]
    merged = client.post(f"/api/exercises/{source}/merge", json={"target_exercise_id": target})
    assert merged.status_code == 200, merged.text
    with SessionLocal() as db:
        kept = former_records(db, client.user["id"])
    assert (target, earning) in kept and source not in [exercise for exercise, _ in kept]


def test_a_first_start_that_is_cut_short_keeps_them_at_the_next(client, monkeypatch):
    earning = more_help(client)
    with monkeypatch.context() as patched:

        def stop(*_):
            raise KeyboardInterrupt

        patched.setattr(derived_data, "keep_former_records", stop)
        with pytest.raises(KeyboardInterrupt):
            start_server()
    start_server()
    assert record_values(client) == {}
    assert borders(client)["hat-trick"]["unlocked_workout_id"] == earning


def test_sample_workouts_keep_no_record(client):
    earning = more_help(client)
    start_server()
    with SessionLocal() as db:
        db.get(TrainingWorkout, earning).is_sample = True
        db.commit()
    assert borders(client)["hat-trick"]["unlocked"] is False


def test_a_warmup_or_missed_empty_set_is_still_no_record(client):
    weigh_in(client, START, 80)
    workout(client, START, "Pull-up", [{"weight_kg": None, "reps": 5}])
    workout(
        client,
        START + timedelta(days=1),
        "Pull-up",
        [
            {"weight_kg": None, "reps": 9, "set_type": "warmup"},
            {"weight_kg": None, "reps": 9, "failed": True, "target_reps": 10},
            {"weight_kg": None, "reps": 9, "set_type": "drop"},
        ],
    )
    assert record_values(client) == {}
