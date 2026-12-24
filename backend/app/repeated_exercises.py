"""One entry per exercise in a workout and in a planned day.

Merging two exercises, or saving a workout that was started before a merge, brings two entries
of one exercise together. Their sets become one exercise, in order, at the place of the first,
with the notes, machines and machine settings of both.
"""

from collections import Counter, defaultdict
from collections.abc import Callable, Collection

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .models import CardioSession, ExerciseKind, SupersetGroup, TrainingWorkout, WorkoutMovement
from .tracker_schemas import (
    RoutineMovement,
    TrainingWorkoutCreate,
    WorkoutMovementCreate,
    WorkoutSetCreate,
)

# Entries that are too long together stay apart: a workout with both can still be saved.
MOVEMENT_LIMITS = {
    name: next(item.max_length for item in field.metadata if hasattr(item, "max_length"))
    for name, field in WorkoutMovementCreate.model_fields.items()
    if name in ("sets", "notes", "machine_photo_ids", "machine_settings")
}
PLANNED_SETS = next(
    item.max_length
    for item in RoutineMovement.model_fields["sets"].metadata
    if hasattr(item, "max_length")
)


# Kept on a cardio session rather than on its sets, with the decimals of an average.
CARDIO_METRICS: dict[str, int | None] = {
    "calories_kcal": None,
    "average_heart_rate_bpm": None,
    "average_power_watts": None,
    "average_mets": 1,
    "elevation_gain_m": None,
}


def joined_notes(*notes: str | None) -> str | None:
    return "\n".join(dict.fromkeys(note for note in notes if note)) or None


def joined_settings(first: Collection, second: Collection, name: Callable) -> list:
    """Both exercises' machine settings; the first one's value counts where both have one."""
    known = {name(item) for item in first}
    return [*first, *(item for item in second if name(item) not in known)]


def fits(sets: int, notes: str | None, machine_photos: int, settings: int) -> bool:
    return (
        sets <= MOVEMENT_LIMITS["sets"]
        and len(notes or "") <= MOVEMENT_LIMITS["notes"]
        and machine_photos <= MOVEMENT_LIMITS["machine_photo_ids"]
        and settings <= MOVEMENT_LIMITS["machine_settings"]
    )


def _sets_with_machine(movement: WorkoutMovementCreate, pins: list[str]) -> list[WorkoutSetCreate]:
    """The sets with the machine they get from their exercise's only pin written on them.

    Beside another exercise's pins it would no longer be clear. With several machines every set
    names its own.
    """
    own = movement.machine_photo_ids[0] if len(movement.machine_photo_ids) == 1 else None
    return [
        item.model_copy(update={"machine_photo_id": own})
        if item.machine_photo_id is None
        and (len(pins) > 1 or "machine_photo_id" not in item.model_fields_set)
        else item
        for item in movement.sets
    ]


def _join(first: WorkoutMovementCreate, second: WorkoutMovementCreate) -> WorkoutMovementCreate:
    pins = list(dict.fromkeys([*first.machine_photo_ids, *second.machine_photo_ids]))
    return first.model_copy(
        update={
            "sets": [*_sets_with_machine(first, pins), *_sets_with_machine(second, pins)],
            "notes": joined_notes(first.notes, second.notes),
            "machine_photo_ids": pins,
            "machine_settings": joined_settings(
                first.machine_settings, second.machine_settings, lambda item: item.name
            ),
            "superset_key": first.superset_key or second.superset_key,
        }
    )


def with_exercises_once(
    payload: TrainingWorkoutCreate, merged: dict[str, str]
) -> TrainingWorkoutCreate:
    """The workout to save with merged exercises looked up and each exercise in it once."""
    movements: list[WorkoutMovementCreate] = []
    places: dict[str, int] = {}
    joined = False
    for movement in payload.movements:
        exercise_id = merged.get(movement.exercise_id, movement.exercise_id)
        if exercise_id != movement.exercise_id:
            movement = movement.model_copy(update={"exercise_id": exercise_id})
        if (place := places.get(exercise_id)) is not None:
            both = _join(movements[place], movement)
            if fits(
                len(both.sets),
                both.notes,
                len(both.machine_photo_ids),
                len(both.machine_settings),
            ):
                movements[place] = both
                joined = True
                continue
        places.setdefault(exercise_id, len(movements))
        movements.append(movement)
    if joined:
        # A superset of the two exercises that are one now is no superset any more.
        members = Counter(movement.superset_key for movement in movements)
        movements = [
            movement.model_copy(update={"superset_key": None})
            if movement.superset_key and members[movement.superset_key] < 2
            else movement
            for movement in movements
        ]
    return payload.model_copy(update={"movements": movements})


def join_planned_exercise(movements: list[dict], exercise_id: str) -> list[dict]:
    """A saved split day or workout type's exercises (as stored) with one exercise in it once."""
    result: list[dict] = []
    first: dict | None = None
    for movement in movements:
        if movement["exercise_id"] == exercise_id:
            if first is not None and len(first["sets"]) + len(movement["sets"]) <= PLANNED_SETS:
                first["sets"] = [*first["sets"], *movement["sets"]]
                first["rep_range"] = first.get("rep_range") or movement.get("rep_range")
                continue
            first = first or movement
        result.append(movement)
    return result


def combined_cardio_metrics(sessions: Collection[CardioSession]) -> dict[str, float | None]:
    """What was typed for the cardio sessions of one exercise in a workout, as one session."""
    if len(sessions) == 1:
        return {field: getattr(item, field) for item in sessions for field in CARDIO_METRICS}
    metrics: dict[str, float | None] = {}
    for field, digits in CARDIO_METRICS.items():
        known = [item for item in sessions if getattr(item, field) is not None]
        minutes = sum(item.duration_minutes for item in known)
        if field in ("calories_kcal", "elevation_gain_m"):
            metrics[field] = sum(getattr(item, field) for item in known) if known else None
        elif minutes:
            total = sum(getattr(item, field) * item.duration_minutes for item in known)
            metrics[field] = round(total / minutes, digits)
        else:
            metrics[field] = None
    return metrics


def join_repeated_movements(
    db: Session,
    user_id: str,
    on_joined: Callable[[Session, TrainingWorkout], None],
    exercise_id: str | None = None,
) -> bool:
    """Give the saved workouts of an account one entry per exercise; whether any had two.

    Only looks at `exercise_id` if there is one. The movements that are left keep their order
    numbers, so cardio sessions stay linked to theirs; `on_joined` works out a joined cardio
    exercise's session again. Personal records are left to the caller.
    """
    statement = (
        select(WorkoutMovement.workout_id, WorkoutMovement.exercise_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .where(TrainingWorkout.user_id == user_id)
        .group_by(WorkoutMovement.workout_id, WorkoutMovement.exercise_id)
        .having(func.count(WorkoutMovement.id) > 1)
    )
    if exercise_id is not None:
        statement = statement.where(WorkoutMovement.exercise_id == exercise_id)
    repeated: dict[str, list[str]] = defaultdict(list)
    for workout_id, repeated_id in db.execute(statement):
        repeated[workout_id].append(repeated_id)
    if not repeated:
        return False
    workouts = db.scalars(
        select(TrainingWorkout)
        .where(TrainingWorkout.id.in_(repeated))
        .options(
            selectinload(TrainingWorkout.movements).options(
                selectinload(WorkoutMovement.sets),
                selectinload(WorkoutMovement.machine_photos),
                selectinload(WorkoutMovement.exercise),
            ),
            selectinload(TrainingWorkout.superset_groups).selectinload(SupersetGroup.movements),
        )
        .execution_options(populate_existing=True)
    ).all()
    for workout in workouts:
        cardio = False
        for repeated_id in repeated[workout.id]:
            entries = [item for item in workout.movements if item.exercise_id == repeated_id]
            _join_entries(workout, *entries)
            cardio = cardio or entries[0].exercise.kind == ExerciseKind.CARDIO
        for group in list(workout.superset_groups):
            if len(group.movements) < 2:
                group.movements.clear()
                workout.superset_groups.remove(group)
        db.flush()
        if cardio:
            on_joined(db, workout)
    db.flush()
    return True


def _join_entries(
    workout: TrainingWorkout, first: WorkoutMovement, *others: WorkoutMovement
) -> None:
    for other in others:
        notes = joined_notes(first.notes, other.notes)
        settings = joined_settings(
            first.machine_settings, other.machine_settings, lambda item: item["name"]
        )
        photos = list(dict.fromkeys([*first.machine_photos, *other.machine_photos]))
        if not fits(len(first.sets) + len(other.sets), notes, len(photos), len(settings)):
            continue
        if len(photos) > 1:
            # With several machines every set names its own.
            for movement in (first, other):
                if len(movement.machine_photos) == 1:
                    for item in movement.sets:
                        item.machine_photo_id = (
                            item.machine_photo_id or movement.machine_photos[0].id
                        )
        following = 1 + max((item.order_index for item in first.sets), default=-1)
        for offset, item in enumerate(list(other.sets)):
            item.order_index = following + offset
            first.sets.append(item)
        first.notes, first.machine_settings, first.machine_photos = notes, settings, photos
        first.superset_group = first.superset_group or other.superset_group
        other.superset_group = None
        workout.movements.remove(other)
