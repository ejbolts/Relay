"""Records as they were worked out before 1.5.0, for the awards an account already had.

1.5.0 changed which sets can be a record: more help on an assisted lift no longer is one, an empty
weight on a bodyweight lift reads as 0, and pounds an import rounded are the pounds typed in the app
(see relative_strength.body_load). Each can take a record away, and with it a border or badge earned
by setting records. Those are kept: for awards alone, training saved before the server first ran
1.5.0 also counts the records it held then.

They are worked out from the history rather than stored, so deleting the training that earned an
award still takes it away, and edits, merges and restored backups need nothing extra.
"""

from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import (
    Exercise,
    ExerciseKind,
    PersonalRecordType,
    ServerSetting,
    TrainingWorkout,
    WorkoutMovement,
    WorkoutSet,
    utc_now,
)
from .relative_strength import BodyLoad, BodyweightHistory, body_load, carries_bodyweight
from .training_metrics import personal_record_events, replay_workouts
from .weight_factors import normalising_factors

# When this server first ran the present rule. Training saved earlier was logged under the former.
RULE_SINCE_KEY = "record_rule_since"


class FormerLoad(BodyLoad):
    """Help read as load, an empty weight left out, and imported pounds as they were rounded."""

    __slots__ = ()

    def weight(self, logged: float | None) -> float | None:
        return logged if logged is not None and logged >= 0 else None


def former_load(_name: str, equipment: str | None) -> FormerLoad:
    return FormerLoad(carries_bodyweight(equipment), False)


def mark_record_rule(db: Session) -> None:
    """Remember when the present rule began, at the first start that has it. No commit."""
    if db.get(ServerSetting, RULE_SINCE_KEY) is None:
        db.add(ServerSetting(key=RULE_SINCE_KEY, value=utc_now().isoformat()))


def _naive(moment: datetime) -> datetime:
    return moment.astimezone(UTC).replace(tzinfo=None) if moment.tzinfo else moment


def _changed_exercises(db: Session, user_id: str) -> set[str]:
    """The account's exercises whose records can differ between the two rules: those with a weight
    the rules count differently."""
    rows = db.execute(
        select(Exercise.id, Exercise.name, Exercise.equipment, WorkoutSet.weight_kg)
        .join(WorkoutMovement, WorkoutMovement.exercise_id == Exercise.id)
        .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        .where(
            Exercise.user_id == user_id,
            Exercise.kind == ExerciseKind.STRENGTH,
            WorkoutSet.reps > 0,
        )
        .distinct()
    )
    return {
        exercise_id
        for exercise_id, name, equipment, weight in rows
        if body_load(name, equipment).weight(weight) != former_load(name, equipment).weight(weight)
    }


def former_records(
    db: Session, user_id: str, today: date, without: str | None = None
) -> list[tuple[str, str, date, PersonalRecordType]]:
    """(exercise id, workout id, day, kind) of the records the former rule gave the account's
    exercises it treated differently, as if the workout `without` were deleted."""
    since = db.get(ServerSetting, RULE_SINCE_KEY)
    if since is None or not (exercises := _changed_exercises(db, user_id)):
        return []
    until = _naive(datetime.fromisoformat(since.value))
    samples = set(
        db.scalars(
            select(TrainingWorkout.id).where(
                TrainingWorkout.user_id == user_id, TrainingWorkout.is_sample.is_(True)
            )
        )
    )
    workouts = [
        workout
        for workout in replay_workouts(db, user_id, date.min, today, exercises)
        if _naive(workout.created_at) < until and workout.id != without
    ]
    return [
        (
            event.movement.exercise_id,
            event.workout.id,
            event.workout.workout_date,
            event.record_type,
        )
        for event in personal_record_events(
            workouts, BodyweightHistory(db, user_id), normalising_factors(db, user_id), former_load
        )
        if event.workout.id not in samples
    ]
