import random
from datetime import date, datetime, timedelta
from time import perf_counter

import pytest
from sqlalchemy import delete, select, update
from test_account_archive import download, send
from test_auth import TEST_PASSWORD
from test_profile_borders import borders, wear, workout
from test_sharing import profile, share

from app import profile_borders
from app.database import SessionLocal
from app.models import (
    CardioSession,
    Exercise,
    ProfileBorderUnlock,
    TrainingWorkout,
    User,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
)
from app.profile_borders import borders_for, compute_border_stats, load_border_history


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def test_first_unlock_is_saved_when_wearing_and_removed_when_locked(client, other_client):
    start = date.today() - timedelta(days=14)
    assert borders(client)["first-steps"]["unlocked_on"] is None
    workouts = [workout(client, start + timedelta(days=i)) for i in range(6)]
    first_unlock = start + timedelta(days=4)
    assert wear(client, "first-steps").status_code == 200

    share(client, visibility="public")
    share(other_client)
    assert profile(other_client, client).json()["profile_border_unlocked_on"] == str(first_unlock)
    share(client, visibility="followers")
    assert profile(other_client, client).json()["profile_border_unlocked_on"] is None

    # Deleting an early workout still leaves five, so the observed date stays fixed.
    with SessionLocal() as db:
        db.execute(delete(TrainingWorkout).where(TrainingWorkout.id == workouts[0]["id"]))
        db.commit()
    assert borders(client)["first-steps"]["unlocked_on"] == str(first_unlock)
    with SessionLocal() as db:
        db.execute(delete(TrainingWorkout).where(TrainingWorkout.id == workouts[1]["id"]))
        db.commit()
    assert wear(client, "first-steps").status_code == 403
    assert borders(client)["first-steps"]["unlocked_on"] is None
    new_day = start + timedelta(days=7)
    workout(client, new_day)
    assert borders(client)["first-steps"]["unlocked_on"] == str(new_day)


def log_training_days(user_id: str, first: date, count: int) -> None:
    with SessionLocal() as db:
        db.add_all(
            TrainingWorkout(
                user_id=user_id,
                name="Border training",
                workout_date=day,
                category=WorkoutCategory.UPPER,
                duration_minutes=125,
                created_at=datetime.combine(day, datetime.min.time()),
            )
            for day in (first + timedelta(days=i) for i in range(count))
        )
        db.commit()


@pytest.mark.parametrize(("key", "tonnes"), [("whale-lifter", 200), ("million-kilo", 1000)])
def test_a_holder_exactly_on_a_tonnes_target_keeps_the_border_and_its_date(client, key, tonnes):
    """These workouts reach the target to the gram, but added up as floats they can end a hair
    under it, depending on the order. Nobody may lose a border to that."""
    user_id = client.user["id"]
    count = tonnes // 4
    first = date.today() - timedelta(days=count)
    reached = first + timedelta(days=count - 1)
    # 4,000 kg a workout on average: the leg press goes up by 20 g each time.
    kilos = {"Seated Cable Row": 97.96, "Machine Chest Press": 85.58}
    log_training_days(user_id, first, count)
    with SessionLocal() as db:
        exercises = db.scalars(
            select(Exercise).where(
                Exercise.user_id == user_id, Exercise.name.in_([*kilos, "Leg Press"])
            )
        ).all()
        sessions = db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id == user_id))
        for session in sessions:
            place = (session.workout_date - first).days
            press = round(316.46 + (2 * place - count + 1) / 100, 2)
            session.movements = [
                WorkoutMovement(
                    exercise_id=exercise.id,
                    order_index=index,
                    sets=[
                        WorkoutSet(order_index=0, weight_kg=kilos.get(exercise.name, press), reps=8)
                    ],
                )
                for index, exercise in enumerate(exercises)
            ]
        # Earned and worn since before the workouts that are left were logged.
        held_since = first - timedelta(days=90)
        db.add(ProfileBorderUnlock(user_id=user_id, border_key=key, unlocked_on=held_since))
        db.execute(update(User).where(User.id == user_id).values(profile_border=key))
        db.commit()

    with SessionLocal() as db:
        history = load_border_history(db, db.get(User, user_id), date.today())
    for seed in range(20):
        random.Random(seed).shuffle(history.lifted)
        assert compute_border_stats(history, date.today()).values["tonnes"] == tonnes
    held = borders(client)[key]
    assert held["unlocked"] and held["unlocked_on"] == str(held_since)
    assert held["progress"]["current"] == held["progress"]["target"] == tonnes
    assert client.get("/api/profile/borders").json()["selected"] == key

    # Found again from nothing, it dates from the workout that reached the target.
    with SessionLocal() as db:
        db.execute(delete(ProfileBorderUnlock).where(ProfileBorderUnlock.border_key == key))
        db.commit()
    assert borders(client)[key]["unlocked_on"] == str(reached)

    # Eight grams short is still short.
    with SessionLocal() as db:
        lightest = db.scalars(select(WorkoutSet).where(WorkoutSet.weight_kg == 85.58)).first()
        lightest.weight_kg = 85.579
        db.commit()
    assert not borders(client)[key]["unlocked"]


def test_event_date_ignores_activity_outside_its_window(client):
    user_id = client.user["id"]
    log_training_days(user_id, date(2026, 11, 27), 17)
    with SessionLocal() as db:
        read = borders_for(db, db.get(User, user_id), date(2027, 1, 6))
    christmas = next(item for item in read.borders if item.key == "christmas-2026")
    assert christmas.unlocked_on == date(2026, 12, 12)


def test_unlock_dates_round_trip_in_account_archive(client):
    start = date.today() - timedelta(days=10)
    for i in range(5):
        workout(client, start + timedelta(days=i))
    expected = str(start + timedelta(days=4))
    assert borders(client)["first-steps"]["unlocked_on"] == expected
    archive = download(client)
    with SessionLocal() as db:
        db.execute(
            delete(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id == client.user["id"])
        )
        db.commit()
    response = send(client, archive)
    assert response.status_code == 200, response.text
    with SessionLocal() as db:
        row = db.get(ProfileBorderUnlock, (client.user["id"], "first-steps"))
        assert str(row.unlocked_on) == expected

    response = client.request("DELETE", "/api/profile", json={"password": TEST_PASSWORD})
    assert response.status_code == 204, response.text
    with SessionLocal() as db:
        assert db.get(ProfileBorderUnlock, (client.user["id"], "first-steps")) is None


def test_long_training_history_uses_cached_in_memory_prefixes(client):
    user_id = client.user["id"]
    first = date(2026, 9, 1)
    log_training_days(user_id, first, 620)
    with SessionLocal() as db:
        db.add_all(
            CardioSession(
                user_id=user_id,
                session_date=day,
                activity_type="Run",
                duration_minutes=60,
                distance_km=12,
                elevation_gain_m=400,
                created_at=datetime.combine(day, datetime.min.time()),
            )
            for day in (first + timedelta(days=i) for i in range(620))
        )
        db.commit()
        user = db.get(User, user_id)
        started = perf_counter()
        read = borders_for(db, user, first + timedelta(days=619))
        elapsed = perf_counter() - started
    earned = {item.key: item.unlocked_on for item in read.borders if item.unlocked}
    assert earned["first-steps"] == first + timedelta(days=4)
    assert earned["hundred-days"] == first + timedelta(days=99)
    # The 26th week in a row with five training days reaches its fifth day on a Friday.
    assert earned["iron-legion"] == date(2027, 2, 26)
    assert "unbreakable" not in earned
    assert all(earned.values())
    print(f"Computed {len(earned)} unlocks in {elapsed:.3f} s")
