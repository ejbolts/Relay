"""Records as they were worked out before 1.5.0, for the awards an account already had.

1.5.0 changed which sets can be a record: more help on an assisted lift no longer is one, and an
empty weight on a bodyweight lift reads as 0 (see relative_strength.body_load). Either can take a
record away, and with it a border or badge earned by setting records. Those are kept: for awards
alone, training saved before the server first ran 1.5.0 also counts the records it held then.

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
from .relative_strength import BodyLoad, BodyweightHistory, carries_bodyweight, is_assisted
from .training_metrics import personal_record_events, replay_workouts
from .weight_factors import normalising_factors

# When this server first ran the present rule. Training saved earlier was logged under the former.
RULE_SINCE_KEY = "record_rule_since"


class FormerLoad(BodyLoad):
    """Help read as load, and a set with an empty weight left out."""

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
    """The account's exercises whose records can differ between the two rules."""
    exercises = db.execute(
        select(Exercise.id, Exercise.name, Exercise.equipment).where(
            Exercise.user_id == user_id, Exercise.kind == ExerciseKind.STRENGTH
        )
    ).all()
    changed = {row.id for row in exercises if is_assisted(row.name, row.equipment)}
    bodyweight = {row.id for row in exercises if carries_bodyweight(row.equipment)} - changed
    if bodyweight:
        changed.update(
            db.scalars(
                select(WorkoutMovement.exercise_id)
                .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
                .where(
                    WorkoutMovement.exercise_id.in_(bodyweight),
                    WorkoutSet.weight_kg.is_(None),
                    WorkoutSet.reps > 0,
                )
                .distinct()
            )
        )
    return changed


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
