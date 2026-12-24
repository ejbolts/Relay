"""Calories and heart rate emptied in a workout stay empty on its cardio session and in every
total; a number only the session has is kept until it is cleared there."""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from sqlalchemy import select
from test_cardio_csv import csv_content, upload
from test_cardio_energy import period

from app.database import SessionLocal
from app.derived_data import SETS_HOLD_CARDIO_SINCE, rebuild_derived_data
from app.models import CardioSession, TrainingWorkout, WorkoutMovement, WorkoutSet

NUMBERS = {"calories_kcal": 3000, "average_heart_rate_bpm": 240}
EMPTY = {"calories_kcal": None, "average_heart_rate_bpm": None}


def cardio_exercises(client) -> list[dict]:
    return [item for item in client.get("/api/exercises").json() if item["kind"] == "cardio"]


def cardio_set(**values) -> dict:
    return {"duration_seconds": 1800, "distance_km": 5, **EMPTY, "completed": True, **values}


def save(client, *movements: tuple[dict, list[dict]], workout: dict | None = None) -> dict:
    """Log a workout, or replace ``workout`` as its editor would."""
    body = {
        "name": "Cardio",
        "workout_date": date.today().isoformat(),
        "category": "cardio",
        "movements": [
            {"exercise_id": exercise["id"], "sets": sets} for exercise, sets in movements
        ],
    }
    if workout is None:
        response = client.post("/api/workouts", json=body)
        assert response.status_code == 201, response.text
    else:
        body["base_revision"] = workout["revision"]
        response = client.put(f"/api/workouts/{workout['id']}", json=body)
        assert response.status_code == 200, response.text
    return client.get(f"/api/workouts/{response.json()['id']}").json()


def after_an_update(client) -> None:
    """What the first start of a new release does for each account."""
    with SessionLocal() as db:
        rebuild_derived_data(db, client.user["id"])
        db.commit()


def numbers(item: dict) -> dict:
    return {key: item[key] for key in NUMBERS}


def session(client, name: str | None = None) -> dict:
    sessions = client.get("/api/cardio").json()["sessions"]
    [found] = [item for item in sessions if name in (None, item["activity_type"])]
    return found


def energy(client) -> tuple[int, int]:
    """The week's calories and sessions with calories, which Cardio and Home both show."""
    week = period(client.get("/api/cardio").json()["energy_periods"])
    assert period(client.get("/api/dashboard").json()["cardio_energy_periods"]) == week
    return week["calories_kcal"], week["logged_sessions"]


def test_numbers_emptied_in_the_workout_are_gone_everywhere(client):
    run = cardio_exercises(client)[0]
    workout = save(client, (run, [cardio_set(**NUMBERS)]))
    details = {"average_power_watts": 180, "average_mets": 8, "elevation_gain_m": 60}
    path = f"/api/cardio/{session(client)['id']}/metrics"
    assert client.patch(path, json=details).status_code == 200
    assert numbers(session(client)) == NUMBERS
    assert energy(client) == (3000, 1)

    workout = client.get(f"/api/workouts/{workout['id']}").json()
    workout = save(client, (run, [cardio_set()]), workout=workout)
    assert numbers(workout["movements"][0]["sets"][0]) == EMPTY
    after = session(client)
    assert numbers(after) == EMPTY
    assert energy(client) == (0, 0)
    # What the workout has no field for stays.
    assert {key: after[key] for key in details} == details
    assert after["distance_km"] == 5

    # Neither the next save nor the rebuild after an update brings them back.
    save(client, (run, [cardio_set(distance_km=6)]), workout=workout)
    after_an_update(client)
    assert numbers(session(client)) == EMPTY


@pytest.mark.parametrize("metric", NUMBERS)
def test_emptying_one_number_keeps_the_other(client, metric):
    run = cardio_exercises(client)[0]
    workout = save(client, (run, [cardio_set(**NUMBERS)]))
    left = {**NUMBERS, metric: None}
    save(client, (run, [cardio_set(**left)]), workout=workout)
    assert numbers(session(client)) == left


def test_numbers_cleared_on_the_cardio_session_stay_cleared(client):
    run = cardio_exercises(client)[0]
    workout = save(client, (run, [cardio_set(**NUMBERS)]))
    path = f"/api/cardio/{session(client)['id']}/metrics"
    assert client.patch(path, json=EMPTY).status_code == 200
    workout = client.get(f"/api/workouts/{workout['id']}").json()
    assert numbers(workout["movements"][0]["sets"][0]) == EMPTY
    save(client, (run, [cardio_set(distance_km=6)]), workout=workout)
    assert numbers(session(client)) == EMPTY


def test_the_session_follows_the_sets_that_are_left(client):
    run = cardio_exercises(client)[0]
    first, second = cardio_set(calories_kcal=100), cardio_set(calories_kcal=200)
    workout = save(client, (run, [first, second]))
    assert energy(client) == (300, 1)
    workout = save(client, (run, [cardio_set(), second]), workout=workout)
    assert energy(client) == (200, 1)
    # Not finishing the only set with calories, or deleting it, takes them along.
    unfinished = {**second, "completed": False}
    kept = save(client, (run, [cardio_set(), unfinished]), workout=workout)
    assert energy(client) == (0, 0)
    workout = save(client, (run, [cardio_set(), second]), workout=kept)
    assert energy(client) == (200, 1)
    save(client, (run, [cardio_set()]), workout=workout)
    assert energy(client) == (0, 0)


def test_only_the_emptied_exercise_changes_when_exercises_are_reordered(client):
    run, ride = cardio_exercises(client)[:2]
    workout = save(
        client,
        (run, [cardio_set(calories_kcal=300)]),
        (ride, [cardio_set(calories_kcal=200)]),
    )
    save(client, (ride, [cardio_set(calories_kcal=200)]), (run, [cardio_set()]), workout=workout)
    assert session(client, run["name"])["calories_kcal"] is None
    assert session(client, ride["name"])["calories_kcal"] == 200


def test_an_app_that_leaves_the_fields_out_clears_nothing(client):
    run = cardio_exercises(client)[0]
    workout = save(client, (run, [cardio_set(**NUMBERS)]))
    save(client, (run, [{"duration_seconds": 2400, "completed": True}]), workout=workout)
    assert session(client)["duration_minutes"] == 40
    assert numbers(session(client)) == NUMBERS


def test_an_imported_session_total_survives_edits_until_it_is_cleared_there(client):
    row = {
        "Date Lifted": date.today().isoformat(),
        "Exercise": "Custom ergometer",
        "Exercise kind": "cardio",
        "Duration (seconds)": 1800,
        "Cardio session calories (kcal)": 320,
        "Cardio session average heart rate (bpm)": 141,
    }
    assert upload(client, csv_content([row])).status_code == 201
    imported = session(client)
    total = {"calories_kcal": 320, "average_heart_rate_bpm": 141}
    assert numbers(imported) == total
    workout = client.get(f"/api/workouts/{imported['source_workout_id']}").json()
    exercise = workout["movements"][0]["exercise"]
    after_an_update(client)
    # The workout never showed these numbers, so an edit that sends them empty did not clear them.
    assert numbers(workout["movements"][0]["sets"][0]) == EMPTY
    workout = save(client, (exercise, [cardio_set()]), workout=workout)
    assert numbers(session(client)) == total

    path = f"/api/cardio/{imported['id']}/metrics"
    assert client.patch(path, json=EMPTY).status_code == 200
    workout = client.get(f"/api/workouts/{workout['id']}").json()
    save(client, (exercise, [cardio_set(distance_km=6)]), workout=workout)
    assert numbers(session(client)) == EMPTY


def left_behind(client, *, made=None, **emptied) -> None:
    """The state older releases left: emptied on the workout's sets, still on its session."""
    with SessionLocal() as db:
        workout_id = db.scalar(select(CardioSession.source_workout_id))
        for item in db.scalars(
            select(WorkoutSet)
            .join(WorkoutMovement, WorkoutMovement.id == WorkoutSet.movement_id)
            .where(WorkoutMovement.workout_id == workout_id)
        ):
            for key, value in emptied.items():
                setattr(item, key, value)
        if made:
            db.get(TrainingWorkout, workout_id).created_at = made
        db.commit()


def test_numbers_emptied_before_the_update_are_cleared_by_it(client):
    run = cardio_exercises(client)[0]
    save(client, (run, [cardio_set(**NUMBERS)]))
    after_an_update(client)
    assert numbers(session(client)) == NUMBERS

    left_behind(client, calories_kcal=None)
    assert numbers(session(client)) == NUMBERS
    after_an_update(client)
    assert numbers(session(client)) == {**NUMBERS, "calories_kcal": None}
    assert energy(client) == (0, 0)
    left_behind(client, average_heart_rate_bpm=None)
    after_an_update(client)
    assert numbers(session(client)) == EMPTY


def test_sessions_from_before_sets_had_these_fields_keep_their_numbers(client):
    run = cardio_exercises(client)[0]
    save(client, (run, [cardio_set(**NUMBERS)]))
    left_behind(client, made=SETS_HOLD_CARDIO_SINCE - timedelta(days=1), **EMPTY)
    after_an_update(client)
    assert numbers(session(client)) == NUMBERS
