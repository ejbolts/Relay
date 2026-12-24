"""Training time totals shared by account and viewable member profiles."""

from collections import defaultdict
from datetime import date

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from .imported_entries import imported_ids
from .models import CardioSession, Exercise, ExerciseKind, TrainingWorkout, WorkoutMovement
from .tracker_schemas import TrainingTimeRead


def past_year_start(today: date) -> date:
    """The same calendar day a year earlier; 29 February falls back to the 28th."""
    try:
        return today.replace(year=today.year - 1)
    except ValueError:
        return today.replace(year=today.year - 1, day=28)


def has_strength_movement():
    """Whether a workout has a non-cardio exercise."""
    return (
        select(WorkoutMovement.id)
        .join(Exercise, WorkoutMovement.exercise_id == Exercise.id)
        .where(
            WorkoutMovement.workout_id == TrainingWorkout.id,
            Exercise.kind != ExerciseKind.CARDIO,
        )
        .exists()
    )


def is_cardio_only_workout():
    """Whether a workout logged only cardio, such as a session logged on the Cardio tab.

    Its session is in the cardio count, so a workout count shown beside that count leaves it out
    and the two add up.
    """
    has_movement = select(WorkoutMovement.id).where(
        WorkoutMovement.workout_id == TrainingWorkout.id
    )
    return and_(has_movement.exists(), ~has_strength_movement())


def logged_only_cardio(workout) -> bool:
    """``is_cardio_only_workout`` for a loaded workout."""
    return bool(workout.movements) and all(
        movement.exercise.kind == ExerciseKind.CARDIO for movement in workout.movements
    )


def training_time_totals(db: Session, user_id: str, since: date | None = None) -> TrainingTimeRead:
    """Exclude sample records and count cardio inside each workout once in Combined.

    The ``imported_`` totals are the part of each total brought in by CSV import.

    ``since`` limits the totals to workouts and cardio sessions dated on or after it.
    """
    has_strength = has_strength_movement()
    workout_query = select(
        TrainingWorkout.id,
        TrainingWorkout.duration_minutes,
        has_strength,
        TrainingWorkout.workout_date,
    ).where(TrainingWorkout.user_id == user_id, TrainingWorkout.is_sample.is_(False))
    session_query = (
        select(
            CardioSession.source_workout_id,
            CardioSession.duration_minutes,
            CardioSession.session_date,
        )
        .outerjoin(TrainingWorkout, CardioSession.source_workout_id == TrainingWorkout.id)
        .where(
            CardioSession.user_id == user_id,
            or_(TrainingWorkout.id.is_(None), TrainingWorkout.is_sample.is_(False)),
        )
    )
    if since is not None:
        workout_query = workout_query.where(TrainingWorkout.workout_date >= since)
        session_query = session_query.where(CardioSession.session_date >= since)
    workouts = db.execute(workout_query).all()
    sessions = db.execute(session_query).all()
    imported, _ = imported_ids(db, user_id)
    return _build_totals(workouts, sessions, imported)


def training_time_totals_pair(
    db: Session, user_id: str, since: date
) -> tuple[TrainingTimeRead, TrainingTimeRead]:
    """Compute all-time and ``since``-filtered training time totals in one pass."""
    has_strength = has_strength_movement()
    workouts = db.execute(
        select(
            TrainingWorkout.id,
            TrainingWorkout.duration_minutes,
            has_strength,
            TrainingWorkout.workout_date,
        ).where(TrainingWorkout.user_id == user_id, TrainingWorkout.is_sample.is_(False))
    ).all()
    sessions = db.execute(
        select(
            CardioSession.source_workout_id,
            CardioSession.duration_minutes,
            CardioSession.session_date,
        )
        .outerjoin(TrainingWorkout, CardioSession.source_workout_id == TrainingWorkout.id)
        .where(
            CardioSession.user_id == user_id,
            or_(TrainingWorkout.id.is_(None), TrainingWorkout.is_sample.is_(False)),
        )
    ).all()
    imported, _ = imported_ids(db, user_id)
    all_time = _build_totals(workouts, sessions, imported)
    recent_workouts = [row for row in workouts if row[3] >= since]
    recent_sessions = [row for row in sessions if row[2] >= since]
    past_year = _build_totals(recent_workouts, recent_sessions, imported)
    return all_time, past_year


def _build_totals(workouts: list, sessions: list, imported: set[str]) -> TrainingTimeRead:
    totals = _totals(workouts, sessions)
    shares = _totals(
        [row for row in workouts if row[0] in imported],
        [row for row in sessions if row[0] in imported],
    )
    return TrainingTimeRead(
        **totals, **{f"imported_{name}": value for name, value in shares.items()}
    )


def _totals(workouts: list, sessions: list) -> dict[str, int]:
    cardio_by_workout: defaultdict[str | None, int] = defaultdict(int)
    for workout_id, minutes, *_ in sessions:
        cardio_by_workout[workout_id] += minutes
    strength = [minutes or 0 for _, minutes, strength_workout, *_ in workouts if strength_workout]
    return {
        "workout_minutes": sum(strength),
        "workout_count": len(strength),
        "cardio_minutes": sum(minutes for _, minutes, *_ in sessions),
        "cardio_count": len(sessions),
        "total_minutes": cardio_by_workout[None]
        + sum(
            max(minutes or 0, cardio_by_workout[workout_id]) for workout_id, minutes, *_ in workouts
        ),
    }
