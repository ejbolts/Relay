"""Account-local exercise merges, including references in saved splits and old drafts."""

import json
import re
from collections.abc import Callable

from fastapi import HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .models import (
    CardioSession,
    Exercise,
    MachinePhoto,
    PersonalRecord,
    TrainingWorkout,
    UserSetting,
    WorkoutMovement,
)
from .repeated_exercises import join_planned_exercise, join_repeated_movements, with_exercises_once
from .tracker_schemas import TrainingWorkoutCreate
from .training_metrics import (
    MUSCLE_GROUP_ALIASES,
    muscle_credits,
    rebuild_personal_records,
    set_setting,
)

ALIAS_PREFIX = "exercise_merge:"

EQUIPMENT_GROUPS = (
    ("barbell", "bb", "barbells"),
    ("dumbbell", "db", "dumbbells"),
    ("cable", "cables"),
    ("machine", "machines"),
    ("smith machine", "smith"),
    ("ez bar", "ez curl bar"),
    ("trap bar", "hex bar"),
    ("kettlebell", "kb", "kettlebells"),
    ("resistance band", "band", "bands", "resistance bands"),
    ("bodyweight", "body weight"),
)
EQUIPMENT_ALIASES = {alias: group[0] for group in EQUIPMENT_GROUPS for alias in group}


def merge_equipment(exercise: Exercise) -> str:
    value = " ".join(re.sub(r"[-_]", " ", exercise.equipment or "").split()).casefold()
    return EQUIPMENT_ALIASES.get(value, value or "unspecified")


def merge_muscles(exercise: Exercise) -> set[str]:
    # Use the full configured muscle list, independent of weekly partial-set toggles.
    names = [name for name, _ in muscle_credits(exercise, include_partial=True)]
    aliases = {key.casefold(): value.casefold() for key, value in MUSCLE_GROUP_ALIASES.items()}
    cleaned = {" ".join(name.split()).casefold() for name in names or [exercise.muscle_group]}
    return {aliases.get(name, name) for name in cleaned}


def exercise_aliases(db: Session, user_id: str) -> dict[str, str]:
    return {
        row.key[len(ALIAS_PREFIX) :]: row.value
        for row in db.scalars(
            select(UserSetting).where(
                UserSetting.user_id == user_id, UserSetting.key.startswith(ALIAS_PREFIX)
            )
        )
    }


def resolve_exercise_id(db: Session, user_id: str, exercise_id: str) -> str:
    return exercise_aliases(db, user_id).get(exercise_id, exercise_id)


def exercises_once(
    db: Session, user_id: str, payload: TrainingWorkoutCreate
) -> TrainingWorkoutCreate:
    """A workout to save as it is kept: exercises merged since, and each of them once."""
    return with_exercises_once(payload, exercise_aliases(db, user_id))


def _move_planned(movements: list[dict], source_id: str, target_id: str) -> bool:
    """Point a saved plan's entries at the exercise that stays; whether there were any."""
    moved = [movement for movement in movements if movement["exercise_id"] == source_id]
    for movement in moved:
        movement["exercise_id"] = target_id
    return bool(moved)


def merge_exercise(
    db: Session,
    user_id: str,
    source_id: str,
    target_id: str,
    on_joined: Callable[[Session, TrainingWorkout], None],
) -> Exercise:
    # Serialize with imports and other merges before reading either exercise.
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    source, target = db.get(Exercise, source_id), db.get(Exercise, target_id)
    if any(item is None or item.user_id != user_id for item in (source, target)):
        raise HTTPException(404, "Exercise was not found.")
    if source.id == target.id:
        raise HTTPException(422, "Choose two different exercises.")
    if not source.is_custom:
        raise HTTPException(422, "Only a custom exercise can be merged into another exercise.")
    if source.kind != target.kind:
        raise HTTPException(422, "Choose two strength exercises or two cardio exercises.")
    if merge_equipment(source) != merge_equipment(target):
        raise HTTPException(422, "Exercises must use the same equipment to merge.")
    if merge_muscles(source) != merge_muscles(target):
        raise HTTPException(422, "Exercises must have the same muscle groups to merge.")

    target.is_favorite = target.is_favorite or source.is_favorite
    target.extra_reps_enabled = target.extra_reps_enabled or source.extra_reps_enabled
    # Keep movement rows, sets, supersets, notes, photos and historical machine-setting
    # snapshots intact. A workout with both exercises gets one entry with all sets below.
    for model in (WorkoutMovement, MachinePhoto):
        db.execute(
            update(model).where(model.exercise_id == source.id).values(exercise_id=target.id)
        )
    db.execute(
        update(CardioSession)
        .where(CardioSession.user_id == user_id, CardioSession.source_exercise_id == source.id)
        .values(source_exercise_id=target.id, activity_type=target.name)
    )
    rows = list(db.scalars(select(UserSetting).where(UserSetting.user_id == user_id)))
    by_key = {row.key: row for row in rows}
    for row in rows:
        if row.key.startswith("routine:"):
            content = json.loads(row.value)
            for day in content["days"]:
                if _move_planned(day["movements"], source.id, target.id):
                    day["movements"] = join_planned_exercise(day["movements"], target.id)
            row.value = json.dumps(content)
        elif row.key.startswith("type_exercises:"):
            content = json.loads(row.value)
            if _move_planned(content["movements"], source.id, target.id):
                content["movements"] = join_planned_exercise(content["movements"], target.id)
            row.value = json.dumps(content)
        elif row.key.startswith(f"machine_settings:{source.id}"):
            # Photo-specific settings move with their photos. The destination's
            # exercise-wide defaults win; use source defaults only if absent.
            key = row.key.replace(
                f"machine_settings:{source.id}", f"machine_settings:{target.id}", 1
            )
            if key not in by_key:
                set_setting(db, user_id, key, row.value)
            db.delete(row)
        elif row.key == f"weight_mapping:{source.id}":
            # Different reference machines cannot safely share conversion ratios.
            # Retain the destination mapping, or move the complete source mapping.
            key = f"weight_mapping:{target.id}"
            if key not in by_key:
                set_setting(db, user_id, key, row.value)
            db.delete(row)
        elif row.key.startswith(ALIAS_PREFIX) and row.value == source.id:
            row.value = target.id
    set_setting(db, user_id, ALIAS_PREFIX + source.id, target.id)
    db.execute(delete(PersonalRecord).where(PersonalRecord.exercise_id == source.id))
    db.flush()
    # Bulk deletion avoids ORM delete-orphan cascades on transferred machine photos.
    db.execute(delete(Exercise).where(Exercise.id == source.id))
    db.flush()
    db.expire_all()
    join_repeated_movements(db, user_id, target_id, on_joined)
    rebuild_personal_records(db, user_id)
    return db.get(Exercise, target_id)
