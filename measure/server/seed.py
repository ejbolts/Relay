"""Build the heavy sample snapshot: made-up accounts only, never a copy of a real database.

Matches the size earlier rounds measured with: 9 accounts, about 1,340 workouts and 17,000 sets,
with 2 years of training on the main account and 8 friends whose workouts it sees. It has no
photos. The same --seed and day always give the same training.
"""

from __future__ import annotations

import argparse
import os
import random
import shutil
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAIN, PASSWORD = "bench-main", "sample-data-only-1"
FRIENDS = ("Avery", "Blake", "Casey", "Devon", "Ellis", "Frankie", "Gray", "Harper")
DAYS = {
    "PUSH": (
        ("Barbell Bench Press", 60),
        ("Incline Dumbbell Press", 24),
        ("Lateral Raise", 8),
        ("Triceps Pushdown", 32),
    ),
    "LOWER": (
        ("Back Squat", 80),
        ("Romanian Deadlift", 70),
        ("Leg Press", 130),
        ("Leg Extension", 45),
    ),
    "PULL": (
        ("Lat Pulldown", 55),
        ("Seated Cable Row", 55),
        ("Face Pull", 20),
        ("Hammer Curl", 12),
    ),
    "UPPER": (
        ("Barbell Bench Press", 62),
        ("Barbell Row", 55),
        ("Overhead Press", 35),
        ("Pull-up", 0),
    ),
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--seed", type=int, default=20261216)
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
    os.environ["GYM_DATA_DIR"] = str(target)
    os.environ["GYM_DATABASE_PATH"] = str(target / "relay.db")
    os.environ["GYM_SEED_SAMPLE_DATA"] = "false"
    os.chdir(ROOT)
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"], check=True, capture_output=True
    )
    sys.path.insert(0, str(ROOT / "backend"))
    fill(random.Random(options.seed))


def fill(rng: random.Random) -> None:
    from sqlalchemy import func, select

    from app.accounts import create_user
    from app.config import get_settings
    from app.database import SessionLocal, engine
    from app.models import (
        BodyMeasurement,
        CardioSession,
        Exercise,
        Friendship,
        TrainingWorkout,
        User,
        WorkoutCategory,
        WorkoutComment,
        WorkoutMovement,
        WorkoutReaction,
        WorkoutSet,
    )
    from app.tracker import bump_workout_cache_revision
    from app.training_metrics import rebuild_personal_records

    today = date.today()
    with SessionLocal() as db:
        users = []
        for index, name in enumerate(("Bench Main", *FRIENDS)):
            username = MAIN if index == 0 else f"bench-{name.lower()}"
            account = create_user(
                db, get_settings(), username=username, display_name=name, password=PASSWORD
            )
            user = db.get(User, account.id)
            user.sex = "male" if index % 2 == 0 else "female"
            users.append(user)
            exercises = {
                item.name: item.id
                for item in db.scalars(select(Exercise).where(Exercise.user_id == user.id))
            }
            total = 372 if index == 0 else 121
            span = 730 if index == 0 else 330
            strength = rng.uniform(0.75, 1.2)
            for number in range(total):
                day = today - timedelta(days=1 + round((total - 1 - number) * span / total))
                kind = tuple(DAYS)[number % 4]
                progress = strength * (1 + 0.35 * number / total)
                workout = TrainingWorkout(
                    user_id=user.id,
                    name=f"{kind.title()} session",
                    workout_date=day,
                    category=WorkoutCategory[kind],
                    duration_minutes=rng.randint(45, 85),
                    created_at=datetime(day.year, day.month, day.day, 9),
                )
                for order, (exercise, base) in enumerate(DAYS[kind]):
                    movement = WorkoutMovement(exercise_id=exercises[exercise], order_index=order)
                    for position in range(rng.choice((3, 3, 3, 4))):
                        weight = base * progress * (0.8 if position == 0 else 1)
                        movement.sets.append(
                            WorkoutSet(
                                order_index=position,
                                reps=rng.randint(6, 12),
                                weight_kg=round(weight / 2.5) * 2.5,
                                rpe=rng.choice((7, 8, 8.5, 9)),
                                rest_seconds=120,
                                warmup=position == 0,
                                completed=True,
                            )
                        )
                    workout.movements.append(movement)
                db.add(workout)
            for back in range(0, span, 2 if index == 0 else 14):
                db.add(
                    BodyMeasurement(
                        user_id=user.id,
                        measurement_date=today - timedelta(days=back + 1),
                        weight_kg=round(82 - back / 300 + rng.uniform(-0.6, 0.6), 1),
                        body_fat_pct=round(17 + back / 400, 1),
                    )
                )
            for back in range(3, span, 9):
                db.add(
                    CardioSession(
                        user_id=user.id,
                        session_date=today - timedelta(days=back),
                        activity_type=rng.choice(("Running", "Cycling", "Incline walk")),
                        duration_minutes=rng.randint(20, 55),
                        average_heart_rate_bpm=132,
                        distance_km=round(rng.uniform(3, 9), 1),
                        qualifies_zone2=True,
                    )
                )
            db.flush()
            rebuild_personal_records(db, user.id)
            bump_workout_cache_revision(db, user.id)
            db.commit()
        main_user = users[0]
        for friend in users[1:]:
            low, high = sorted((main_user.id, friend.id))
            db.add(
                Friendship(
                    member_a_id=low,
                    member_b_id=high,
                    requested_by_id=friend.id,
                    status="accepted",
                    accepted_at=datetime.now(),
                    notification_seen=True,
                )
            )
            recent = db.scalars(
                select(TrainingWorkout.id)
                .where(TrainingWorkout.user_id == friend.id)
                .order_by(TrainingWorkout.workout_date.desc())
                .limit(6)
            ).all()
            for position, workout_id in enumerate(recent):
                db.add(
                    WorkoutReaction(
                        workout_id=workout_id,
                        user_id=main_user.id,
                        reaction="💪",
                        notification_seen=True,
                    )
                )
                if position < 2:
                    db.add(
                        WorkoutComment(
                            workout_id=workout_id,
                            user_id=main_user.id,
                            body="Strong session, nice work",
                        )
                    )
        db.commit()
        counts = [
            db.scalar(select(func.count(model.id))) for model in (TrainingWorkout, WorkoutSet)
        ]
    with engine.connect() as connection:
        connection.exec_driver_sql("PRAGMA wal_checkpoint(TRUNCATE)")
    engine.dispose()
    print(
        f"{len(users)} accounts, {counts[0]} workouts, {counts[1]} sets; "
        f"sign in as {MAIN} / {PASSWORD}"
    )


if __name__ == "__main__":
    main()
