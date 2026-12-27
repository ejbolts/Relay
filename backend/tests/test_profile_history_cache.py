"""Consecutive award reads can reuse the inputs, never another account's results."""

from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from test_profile_borders import BENCH, cardio, set_sex, workout
from test_sharing import befriend

from app import profile_history_cache as histories
from app import read_cache
from app.database import SessionLocal
from app.models import (
    Exercise,
    ExerciseKind,
    TrainingWorkout,
    User,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
)


def read(client, day=None):
    with SessionLocal() as db:
        user = db.get(User, client.user["id"])
        return histories.read_border_history(db, user, day or date.today())


def test_award_pages_load_the_history_once_then_follow_changes(client, other_client, monkeypatch):
    befriend(client, other_client)
    set_sex(client, "male")
    today = date.today()
    workout(client, today, BENCH, [{"weight_kg": 45, "reps": 1}])
    cardio(client, today, 30, distance_km=6)
    client.get("/api/profile/collection").raise_for_status()  # record any new awards
    with histories._lock:
        histories._recent.clear()
    read_cache.cache.clear()
    loads = []
    real_load = histories.load_border_history

    def count(db, user, day):
        loads.append(user.id)
        return real_load(db, user, day)

    monkeypatch.setattr(histories, "load_border_history", count)
    for path in ("unlocks", "collection", "borders", "badges"):
        client.get("/api/profile/" + path).raise_for_status()
    url = f"/api/sharing/profiles/{client.user['id']}/collection"
    shared = other_client.get(url).json()
    earned = next(row for row in shared["borders"] if row["key"] == "bench-club-1")
    assert earned["unlocked_on"] == today.isoformat()
    assert loads == [client.user["id"]]

    first = read(client)
    first.stats_on(today)
    again = read(client)
    assert not again._stats
    assert again.cardio[0].distance_km == 6
    assert not read(other_client).cardio
    assert loads == [client.user["id"], other_client.user["id"]]
    cardio(client, today - timedelta(days=1), 10)
    assert len(read(client).cardio) == 2
    assert len(read(client, today - timedelta(days=1)).cardio) == 1
    assert loads[-2:] == [client.user["id"], client.user["id"]]


def test_expiry_and_memory_limits(client, other_client, monkeypatch):
    labels = read_cache.MAX_LABELS * 600  # test_unchanged_answers measures one.
    kept = histories.HISTORY_BYTES + read_cache.CACHE_BUDGET_BYTES + labels
    assert kept <= 8 * 1024 * 1024
    monkeypatch.setattr(histories, "MAX_ACCOUNTS", 1)
    monkeypatch.setattr(histories, "monotonic", lambda: 1)
    first = read(client)
    assert first.workouts is read(client).workouts
    monkeypatch.setattr(histories, "monotonic", lambda: 1 + histories.WINDOW_SECONDS)
    next_read = read(client)
    assert first.workouts is not next_read.workouts
    read(other_client)
    assert list(histories._recent) == [other_client.user["id"]]
    monkeypatch.setattr(histories, "HISTORY_BYTES", 1)
    assert read(client).workouts is not read(client).workouts


def test_the_history_of_two_thousand_workouts_is_kept(client):
    """Years of training must fit, or every page that shows awards loads them again."""
    logged = 100
    with SessionLocal() as db:
        # The barbell lifts and pull-ups among these keep a row for each workout.
        exercises = db.scalars(
            select(Exercise)
            .where(Exercise.user_id == client.user["id"], Exercise.kind == ExerciseKind.STRENGTH)
            .order_by(Exercise.name)
        ).all()
        for index in range(logged):
            day = date.today() - timedelta(days=index)
            db.add(
                TrainingWorkout(
                    user_id=client.user["id"],
                    name="Session",
                    workout_date=day,
                    category=WorkoutCategory.UPPER,
                    duration_minutes=60 + index,
                    start_time=time(18, index % 60),
                    end_time=time(20),
                    created_at=datetime.combine(day, time(20)),
                    movements=[
                        WorkoutMovement(
                            exercise_id=exercises[(index + place) % len(exercises)].id,
                            order_index=place,
                            sets=[
                                WorkoutSet(order_index=order, weight_kg=40 + index + order, reps=8)
                                for order in range(4)
                            ],
                        )
                        for place in range(6)
                    ],
                )
            )
        db.commit()
    history = read(client)
    assert len(history.workouts) == logged
    assert histories._size(vars(history)) * 2000 / logged < histories.HISTORY_BYTES
