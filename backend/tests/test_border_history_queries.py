from __future__ import annotations

import random
from dataclasses import replace
from datetime import date, datetime, time, timedelta

import pytest
from sqlalchemy import delete, event, select
from sqlalchemy.orm import Session
from test_auth import named

from app.database import SessionLocal, engine
from app.exercise_aliases import canonical_exercise_name
from app.models import (
    BodyMeasurement,
    Exercise,
    ExerciseKind,
    ImportBatch,
    ProfileBadgeUnlock,
    ProfileBorderUnlock,
    SetType,
    TrainingWorkout,
    User,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
)
from app.profile_badges import badges_for
from app.profile_borders import (
    BODYWEIGHT_MOVES,
    TOTAL_LIFTS,
    BorderHistory,
    LiftBest,
    borders_for,
    exercise_regions,
    lift_of,
    load_border_history,
)
from app.training_metrics import is_warmup, rebuild_personal_records, workout_query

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


def random_history(db: Session, user: User, rng: random.Random, today: date) -> None:
    """Workouts of every kind awards tell apart: imported, backdated, sample and future ones, with
    warm-ups, failed, planned and unweighted sets, and a lift done twice in one session."""
    names = [*LIFTS, "Overhead Press", "Pull-up", "Dips", "Seated Cable Row", "Rowing"]
    exercises = db.scalars(
        select(Exercise).where(Exercise.user_id == user.id, Exercise.name.in_(names))
    ).all()
    assert len(exercises) == len(names)
    user.sex = rng.choice(["male", "female"])
    workouts = []
    for _ in range(60):
        day = today - timedelta(days=rng.randint(-2, 200))
        saved = datetime.combine(day, time(20)) + timedelta(days=rng.choice([0, 0, 0, 9]))
        workout = TrainingWorkout(
            user_id=user.id,
            name="Session",
            workout_date=day,
            category=WorkoutCategory.UPPER,
            duration_minutes=rng.choice([None, 45, 80]),
            is_sample=rng.random() < 0.08,
            created_at=saved,
        )
        for index in range(rng.randint(0, 6)):
            movement = WorkoutMovement(exercise=rng.choice(exercises), order_index=index)
            for order in range(rng.randint(0, 4)):
                movement.sets.append(
                    WorkoutSet(
                        order_index=order,
                        weight_kg=rng.choice([None, 0, 40, 61.23, 83.91, 102.06, 190.5]),
                        reps=rng.choice([None, 0, 1, 5, 8, 12, 31]),
                        bodyweight_kg=rng.choice([None, None, 0, 75.5, 82]),
                        completed=rng.random() < 0.9,
                        warmup=rng.random() < 0.1,
                        set_type=rng.choice([SetType.NORMAL, SetType.DROP, SetType.WARMUP]),
                        failed=rng.random() < 0.15,
                    )
                )
            workout.movements.append(movement)
        workouts.append(workout)
    weigh_in = BodyMeasurement(
        user_id=user.id, measurement_date=today - timedelta(days=40), weight_kg=78.2
    )
    db.add_all([*workouts, weigh_in])
    db.flush()
    imported = [workout.id for workout in workouts if rng.random() < 0.2]
    db.add(ImportBatch(user_id=user.id, file_name="a.csv", source="strong", workout_ids=imported))
    rebuild_personal_records(db, user.id)
    db.commit()


def read_set_by_set(db: Session, user: User, history: BorderHistory, today: date) -> BorderHistory:
    """The same history with its lifting read one set at a time instead of added up by the
    database."""
    counted_ids = {wid for *_, wid in history.counted_workouts}
    regions = exercise_regions(db, user.id)
    lifted, lifts, region_days = [], [], []
    body_weights: dict[bool, dict[date, float]] = {True: {}, False: {}}
    counted_total_days = set()
    for workout in db.scalars(workout_query(user.id)):
        if workout.is_sample or workout.workout_date > today:
            continue
        day, counted = workout.workout_date, workout.id in counted_ids
        for movement in workout.movements:
            exercise = movement.exercise
            lift = lift_of(exercise.name)
            move = BODYWEIGHT_MOVES.get(canonical_exercise_name(exercise.name).casefold())
            for item in movement.sets:
                if (
                    exercise.kind != ExerciseKind.STRENGTH
                    or not item.completed
                    or is_warmup(item)
                    or item.failed
                    or not item.reps
                ):
                    continue
                if lift or move:
                    kg = item.weight_kg or 0
                    lifts.append(LiftBest(day, lift, kg, item.reps, move, workout.id))
                if lift in TOTAL_LIFTS:
                    if item.bodyweight_kg:
                        found = body_weights[counted]
                        found[day] = max(item.bodyweight_kg, found.get(day, 0))
                    if counted:
                        counted_total_days.add(day)
                if counted:
                    lifted.append((day, (item.weight_kg or 0) * item.reps))
                    region_days.append((day, regions[exercise.id]))
    other = {day: kg for day, kg in body_weights[False].items() if day not in counted_total_days}
    return replace(
        history,
        lifted=lifted,
        lifts=lifts,
        region_days=region_days,
        set_body_weights=other | body_weights[True],
        _stats={},
    )


@pytest.mark.parametrize("seed", range(6))
def test_awards_match_a_history_read_set_by_set(client, seed):
    today = date.today()
    with SessionLocal() as db:
        user = db.get(User, client.user["id"])
        random_history(db, user, random.Random(seed), today)
        added_up = load_border_history(db, user, today)
        one_by_one = read_set_by_set(db, user, added_up, today)
        assert len(one_by_one.lifts) > len(added_up.lifts) > 0

        assert added_up.set_body_weights == one_by_one.set_body_weights
        assert added_up.dates() == one_by_one.dates()
        for day in (today, today - timedelta(days=45), today - timedelta(days=120)):
            assert added_up.stats_on(day) == one_by_one.stats_on(day)

        def collection(history: BorderHistory) -> tuple[dict, dict]:
            """Every border and badge with its date and workout, worked out from nothing."""
            for unlocks in (ProfileBorderUnlock, ProfileBadgeUnlock):
                db.execute(delete(unlocks).where(unlocks.user_id == user.id))
            return (
                borders_for(db, user, today, history).model_dump(),
                badges_for(db, user, today, history).model_dump(),
            )

        shown = collection(added_up)
        assert any(border["unlocked_on"] for border in shown[0]["borders"])
        assert shown == collection(one_by_one)
