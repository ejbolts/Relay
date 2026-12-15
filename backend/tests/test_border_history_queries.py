from __future__ import annotations

from datetime import date

from sqlalchemy import event
from test_auth import named

from app.database import SessionLocal, engine
from app.exercise_aliases import canonical_exercise_name
from app.models import User
from app.profile_borders import load_border_history

DAY = date(2026, 3, 2)
LIFTS = ["Barbell Bench Press", "Back Squat", "Deadlift"]


def log_workout(client, sets_by_exercise: dict[str, list[dict]]) -> None:
    response = client.post(
        "/api/workouts",
        json={
            "name": "Full body",
            "workout_date": DAY.isoformat(),
            "category": "push",
            "movements": [
                {"exercise_id": named(client, name)["id"], "sets": sets}
                for name, sets in sets_by_exercise.items()
            ],
        },
    )
    assert response.status_code == 201, response.text


def history(client):
    with SessionLocal() as db:
        return load_border_history(db, db.get(User, client.user["id"]), DAY)


def test_an_exercise_counts_only_once_one_of_its_sets_is_completed(client):
    done = [{"weight_kg": 40, "reps": 8}]
    planned = [{"weight_kg": 40, "reps": 8, "completed": False}]
    log_workout(client, {LIFTS[0]: done, LIFTS[1]: done, LIFTS[2]: planned})
    assert history(client).routines == []

    log_workout(client, {LIFTS[0]: done, LIFTS[1]: done, LIFTS[2]: planned + done})
    names = tuple(sorted(canonical_exercise_name(name).casefold() for name in LIFTS))
    assert history(client).routines == [(DAY, names)]


def test_border_history_reads_sets_by_movement_instead_of_scanning_every_set(client):
    log_workout(client, {name: [{"weight_kg": 40, "reps": 8}] for name in LIFTS})
    statements: list[tuple[str, tuple]] = []

    def record(_conn, _cursor, statement, parameters, _context, _executemany) -> None:
        if "workout_sets" in statement:
            statements.append((statement, parameters))

    event.listen(engine, "before_cursor_execute", record)
    try:
        history(client)
    finally:
        event.remove(engine, "before_cursor_execute", record)

    assert statements
    with engine.connect() as connection:
        for statement, parameters in statements:
            plan = connection.exec_driver_sql(f"EXPLAIN QUERY PLAN {statement}", parameters)
            scans = [row.detail for row in plan if row.detail.startswith("SCAN workout_sets")]
            assert scans == [], statement
