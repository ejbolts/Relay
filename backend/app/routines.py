"""Saved routines and independent copies, scoped to the profile's existing audience."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .account_limits import limit_save_rate
from .accounts import no_store
from .auth import CurrentUser, get_current_user
from .client_versions import ClientVersion, preserve_day_types, preserve_rep_ranges
from .database import begin_write, get_db
from .errors import not_in_library
from .exercise_merge import exercise_aliases
from .member_day import member_today
from .models import Exercise, ExerciseMuscleContribution, UserSetting, WorkoutType
from .sharing import viewable_member
from .tracker import bump_workout_cache_revision, workouts_between
from .tracker_schemas import (
    ExerciseRead,
    RoutineActivation,
    RoutineDay,
    RoutineDayRead,
    RoutineInput,
    RoutineMovement,
    RoutineMovementRead,
    RoutineRead,
    RoutineSaveInput,
    RoutineSchedule,
    RoutineSet,
    TrainingSplit,
    TrainingSplitRead,
    WorkoutTypeRead,
)
from .training_metrics import set_setting
from .training_split import TRAINING_SPLIT_KEY, saved_training_split, split_read
from .workout_types import MAX_CUSTOM_TYPES, workout_type_catalog

PREFIX = "routine:"
MAX_ROUTINES = 20
Db = Annotated[Session, Depends(get_db)]
router = APIRouter(
    prefix="/api/routines",
    tags=["routines"],
    dependencies=[Depends(no_store), Depends(get_current_user), Depends(limit_save_rate)],
)


def routine_rows(db: Session, user_id: str) -> list[UserSetting]:
    return list(
        db.scalars(
            select(UserSetting)
            .where(UserSetting.user_id == user_id, UserSetting.key.startswith(PREFIX))
            .order_by(UserSetting.key)
        )
    )


def routine_content(db: Session, user_id: str, routine_id: str) -> RoutineInput:
    row = db.get(UserSetting, (user_id, PREFIX + routine_id))
    if row is None:
        raise HTTPException(404, "Split not found.")
    return RoutineInput.model_validate_json(row.value)


def usable_content(db: Session, user_id: str, routine_id: str) -> RoutineInput:
    """A saved split as ``read_routine`` shows it: without exercises the account no longer has."""
    content = routine_content(db, user_id, routine_id)
    owned = set(db.scalars(select(Exercise.id).where(Exercise.user_id == user_id)))
    for day in content.days:
        day.movements = [item for item in day.movements if item.exercise_id in owned]
    return content


@dataclass
class RoutineContext:
    """An account's workout types and the exercises its routines use, each read once."""

    types: dict[str, WorkoutTypeRead]
    exercises: dict[str, ExerciseRead]


def routine_context(db: Session, user_id: str, contents: Iterable[RoutineInput]) -> RoutineContext:
    used = {
        movement.exercise_id
        for content in contents
        for day in content.days
        for movement in day.movements
    }
    exercises = (
        db.scalars(
            select(Exercise)
            .where(Exercise.user_id == user_id, Exercise.id.in_(used))
            .options(selectinload(Exercise.muscle_contributions))
        )
        if used
        else ()
    )
    return RoutineContext(
        types={item.id: item for item in workout_type_catalog(db, user_id)},
        exercises={
            item.id: ExerciseRead.model_validate(item).model_copy(update={"is_favorite": False})
            for item in exercises
        },
    )


def read_routine(
    db: Session,
    user_id: str,
    routine_id: str,
    content: RoutineInput,
    context: RoutineContext | None = None,
) -> RoutineRead:
    """A split with its workout types and exercises filled in.

    Undoing an import used to delete exercises a split still used, and only their ids are left in
    such a split. They are skipped, so that the split, Home and the profile open again; the next
    save leaves them out.
    """
    context = context or routine_context(db, user_id, [content])
    types = context.types
    return RoutineRead(
        **content.model_dump(exclude={"days"}),
        id=routine_id,
        days=[
            RoutineDayRead(
                workout_type_id=day.workout_type_id,
                workout_type=types.get(day.workout_type_id),
                extra_workout_type_ids=day.extra_workout_type_ids,
                extra_workout_types=[
                    types[item] for item in day.extra_workout_type_ids if item in types
                ],
                movements=[
                    RoutineMovementRead(
                        **movement.model_dump(),
                        exercise=context.exercises[movement.exercise_id],
                    )
                    for movement in day.movements
                    if movement.exercise_id in context.exercises
                ],
            )
            for day in content.days
        ],
    )


def validate_content(db: Session, user_id: str, content: RoutineInput) -> None:
    aliases = exercise_aliases(db, user_id)
    types = {item.id: item for item in workout_type_catalog(db, user_id)}
    ids = set(db.scalars(select(Exercise.id).where(Exercise.user_id == user_id)))
    for day in content.days:
        for movement in day.movements:
            movement.exercise_id = aliases.get(movement.exercise_id, movement.exercise_id)
        day_types = [day.workout_type_id, *day.extra_workout_type_ids]
        if any(
            type_id is not None and (type_id not in types or types[type_id].archived)
            for type_id in day_types
        ):
            raise HTTPException(422, "Choose an active workout type for every workout day.")
    lost = [
        f"day {day_number}, exercise {number}"
        for day_number, day in enumerate(content.days, 1)
        for number, movement in enumerate(day.movements, 1)
        if movement.exercise_id not in ids
    ]
    if lost:
        raise not_in_library(lost)


def split_steps(content: RoutineInput) -> list[dict]:
    """The split days a routine schedules: each day's workout types, in order."""
    return [
        {
            "workout_type_id": day.workout_type_id,
            "extra_workout_type_ids": day.extra_workout_type_ids,
        }
        for day in content.days
    ]


def save_routine(
    db: Session,
    user_id: str,
    content: RoutineInput,
    routine_id: str | None = None,
    schedule: RoutineSchedule | None = None,
) -> RoutineRead:
    """Check and save a split. The caller holds the write lock (`begin_write`), so that no
    exercise it names is merged away or removed with an undone import before it is written."""
    if routine_id is None:
        if len(routine_rows(db, user_id)) >= MAX_ROUTINES:
            raise HTTPException(422, "You can save up to 20 splits.")
        routine_id = str(uuid4())
    validate_content(db, user_id, content)
    set_setting(db, user_id, PREFIX + routine_id, content.model_dump_json())
    active = saved_training_split(db, user_id)
    if schedule is not None:
        active = TrainingSplit(
            name=content.name,
            routine_id=routine_id,
            start_date=schedule.start_date,
            enabled=schedule.enabled,
            progression=schedule.progression,
            steps=split_steps(content),
        )
        set_setting(db, user_id, TRAINING_SPLIT_KEY, active.model_dump_json())
    elif active and active.routine_id == routine_id:
        active.name = content.name
        active.steps = TrainingSplit(
            name=content.name,
            start_date=active.start_date,
            steps=split_steps(content),
        ).steps
        set_setting(db, user_id, TRAINING_SPLIT_KEY, active.model_dump_json())
    bump_workout_cache_revision(db, user_id)
    db.commit()
    return read_routine(db, user_id, routine_id, content)


def library(db: Session, user_id: str, legacy: RoutineInput | None = None) -> list[RoutineRead]:
    """The account's saved routines, after its pre-library split when given.

    Their exercises and workout types are read once for all of them.
    """
    routines = {} if legacy is None else {"current-split": legacy}
    for row in routine_rows(db, user_id):
        routines[row.key[len(PREFIX) :]] = RoutineInput.model_validate_json(row.value)
    context = routine_context(db, user_id, routines.values())
    return [
        read_routine(db, user_id, routine_id, content, context)
        for routine_id, content in routines.items()
    ]


def legacy_plan(db: Session, user_id: str) -> RoutineInput | None:
    # Pre-library schedules have no routine. Share the cycle, never infer exercises from history.
    split = saved_training_split(db, user_id)
    if not split or split.routine_id:
        return None
    return RoutineInput(
        name=split.name,
        days=[
            RoutineDay(
                workout_type_id=step.workout_type_id,
                extra_workout_type_ids=step.extra_workout_type_ids,
            )
            for step in split.steps
        ],
    )


@router.get("", response_model=list[RoutineRead])
def list_routines(db: Db, user: CurrentUser):
    return library(db, user.id)


@router.get("/profile/{user_id}", response_model=list[RoutineRead])
def profile_routines(user_id: str, db: Db, user: CurrentUser):
    viewable_member(db, user, user_id)
    return library(db, user_id, legacy_plan(db, user_id))


@router.post("", response_model=RoutineRead, status_code=201)
def create_routine(payload: RoutineSaveInput, db: Db, user: CurrentUser):
    content = RoutineInput.model_validate(payload.model_dump(exclude={"schedule"}))
    begin_write(db)
    return save_routine(db, user.id, content, schedule=payload.schedule)


@router.post("/from-split", response_model=RoutineRead, status_code=201)
def capture_split(db: Db, user: CurrentUser):
    split = saved_training_split(db, user.id)
    if split is None:
        raise HTTPException(422, "Save a training split first.")
    workouts = workouts_between(db, user.id)
    days = []
    for step in split.steps:
        type_id = step.workout_type_id
        source = (
            next(
                (
                    workout
                    for workout in workouts
                    if (
                        (workout.workout_type_id or workout.category.value) == type_id
                        and not workout.is_sample
                    )
                ),
                None,
            )
            if type_id
            else None
        )
        days.append(
            RoutineDay(
                workout_type_id=type_id,
                extra_workout_type_ids=step.extra_workout_type_ids,
                movements=[
                    RoutineMovement(
                        exercise_id=movement.exercise_id,
                        sets=[
                            RoutineSet.model_validate(item, from_attributes=True)
                            for item in movement.sets
                            if item.completed
                        ],
                    )
                    for movement in source.movements
                    if any(item.completed for item in movement.sets)
                ]
                if source
                else [],
            )
        )
    # Only now: reading a long history takes too long to keep other saves waiting for it.
    begin_write(db)
    return save_routine(db, user.id, RoutineInput(name=split.name, days=days))


@router.put("/{routine_id}", response_model=RoutineRead)
def update_routine(
    routine_id: str,
    payload: RoutineSaveInput,
    db: Db,
    user: CurrentUser,
    client_version: ClientVersion = None,
):
    begin_write(db)
    stored = usable_content(db, user.id, routine_id)
    for day, saved_day in zip(payload.days, stored.days, strict=False):
        preserve_rep_ranges(day.movements, saved_day.movements, client_version)
    preserve_day_types(payload.days, stored.days, client_version)
    content = RoutineInput.model_validate(payload.model_dump(exclude={"schedule"}))
    return save_routine(db, user.id, content, routine_id, schedule=payload.schedule)


@router.delete("/{routine_id}", status_code=204)
def delete_routine(routine_id: str, db: Db, user: CurrentUser):
    begin_write(db)
    routine_content(db, user.id, routine_id)
    db.delete(db.get(UserSetting, (user.id, PREFIX + routine_id)))
    split = saved_training_split(db, user.id)
    if split and split.routine_id == routine_id:
        if split.enabled:
            split.routine_id = None
            set_setting(db, user.id, TRAINING_SPLIT_KEY, split.model_dump_json())
        else:
            db.delete(db.get(UserSetting, (user.id, TRAINING_SPLIT_KEY)))
    bump_workout_cache_revision(db, user.id)
    db.commit()


@router.post("/{routine_id}/use", response_model=TrainingSplitRead)
def use_routine(
    routine_id: str,
    payload: RoutineActivation,
    db: Db,
    user: CurrentUser,
    on_date: date | None = None,
):
    begin_write(db)
    content = usable_content(db, user.id, routine_id)
    validate_content(db, user.id, content)
    split = TrainingSplit(
        name=content.name,
        start_date=payload.start_date,
        progression=payload.progression,
        routine_id=routine_id,
        steps=split_steps(content),
    )
    set_setting(db, user.id, TRAINING_SPLIT_KEY, split.model_dump_json())
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return split_read(db, user.id, split, on_date or member_today())


@router.post("/profile/{user_id}/{routine_id}/copy", response_model=RoutineRead, status_code=201)
def copy_routine(user_id: str, routine_id: str, db: Db, user: CurrentUser):
    # The lock first: by the time it is free, they may no longer share the split with you.
    begin_write(db)
    viewable_member(db, user, user_id)
    source = (
        legacy_plan(db, user_id)
        if routine_id == "current-split"
        else usable_content(db, user_id, routine_id)
    )
    if source is None:
        raise HTTPException(404, "Split not found.")
    if len(routine_rows(db, user.id)) >= MAX_ROUTINES:
        raise HTTPException(422, "You can save up to 20 splits.")
    copied = source.model_copy(deep=True)
    own_types = workout_type_catalog(db, user.id)
    source_types = {item.id: item for item in workout_type_catalog(db, user_id)}
    type_map: dict[str, str] = {}

    def own_type(source_id: str) -> str:
        original = source_types[source_id]
        match = next(
            (
                item
                for item in own_types
                if item.name.casefold() == original.name.casefold() and not item.archived
            ),
            None,
        )
        if original.id not in type_map:
            if match is None:
                if sum(item.is_custom for item in own_types) >= MAX_CUSTOM_TYPES:
                    raise HTTPException(
                        422, "Remove a custom workout type before copying this split."
                    )
                name = original.name
                index = 2
                while any(item.name.casefold() == name.casefold() for item in own_types):
                    name = f"{original.name[:32]} ({index})"
                    index += 1
                created = WorkoutType(user_id=user.id, name=name, color=original.color)
                db.add(created)
                db.flush()
                match = WorkoutTypeRead.model_validate(created)
                own_types.append(match)
            type_map[original.id] = match.id
        return type_map[original.id]

    for day in copied.days:
        if day.workout_type_id is not None:
            day.workout_type_id = own_type(day.workout_type_id)
        # Two of the friend's types can match one of yours by name; a day keeps each type once.
        extras = dict.fromkeys(own_type(item) for item in day.extra_workout_type_ids)
        extras.pop(day.workout_type_id, None)  # type: ignore[arg-type]
        day.extra_workout_type_ids = list(extras)
    own_exercises = list(db.scalars(select(Exercise).where(Exercise.user_id == user.id)))
    exercise_map = {}
    for day in copied.days:
        for movement in day.movements:
            original_id = movement.exercise_id
            if original_id not in exercise_map:
                original = db.scalar(
                    select(Exercise).where(Exercise.id == original_id, Exercise.user_id == user_id)
                )
                if original is None:
                    raise HTTPException(404, "An exercise in this routine is unavailable.")
                match = next(
                    (
                        item
                        for item in own_exercises
                        if item.name.casefold() == original.name.casefold()
                        and item.kind == original.kind
                    ),
                    None,
                )
                if match is None:
                    name = original.name
                    index = 2
                    while any(item.name.casefold() == name.casefold() for item in own_exercises):
                        name = f"{original.name[:150]} ({index})"
                        index += 1
                    match = Exercise(
                        user_id=user.id,
                        name=name,
                        category=original.category,
                        kind=original.kind,
                        muscle_group=original.muscle_group,
                        equipment=original.equipment,
                        is_custom=True,
                        is_favorite=False,
                        muscle_contributions=[
                            ExerciseMuscleContribution(
                                muscle_name=item.muscle_name,
                                role=item.role,
                                contribution_factor=item.contribution_factor,
                            )
                            for item in original.muscle_contributions
                        ],
                    )
                    db.add(match)
                    db.flush()
                    own_exercises.append(match)
                exercise_map[original_id] = match.id
            movement.exercise_id = exercise_map[original_id]
    return save_routine(db, user.id, copied)
