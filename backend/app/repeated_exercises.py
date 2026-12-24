"""An exercise that is in a workout or a planned day twice.

Merging two exercises of one workout, or saving a workout that was started before a merge,
brings two entries of one exercise together. They become one entry with all the sets, at the
place of the first, when that entry can hold everything of both. Otherwise they stay two, and
the workout can be saved like that:

- cardio, where every entry is a session of its own. Climb is worked out per session, and the
  distance of one run, its pace and its zone count for records, borders and badges, so one longer
  session would take some away and give others that nobody earned;
- a set without a machine beside a machine: apps give such a set the only one its exercise has,
  and don't save the workout until every set has one when there are several;
- a machine setting with two values, or two supersets with other exercises;
- more sets, or longer notes, than an exercise may have.
"""

from collections import Counter, defaultdict
from collections.abc import Collection, Iterable, Mapping, Sequence
from typing import Any, NamedTuple

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased, selectinload

from .account_limits import load_account_limits
from .config import Settings
from .models import CardioSession, Exercise, ExerciseKind, SupersetGroup, WorkoutMovement
from .tracker_schemas import (
    RoutineMovement,
    TrainingWorkoutCreate,
    WorkoutMovementCreate,
    WorkoutSetCreate,
)


def _longest(model: type, name: str) -> int:
    metadata = model.model_fields[name].metadata
    return next(item.max_length for item in metadata if hasattr(item, "max_length"))


SETS = _longest(WorkoutMovementCreate, "sets")
NOTE_CHARACTERS = _longest(WorkoutMovementCreate, "notes")
MACHINE_PHOTOS = _longest(WorkoutMovementCreate, "machine_photo_ids")
MACHINE_SETTINGS = _longest(WorkoutMovementCreate, "machine_settings")
PLANNED_SETS = _longest(RoutineMovement, "sets")

# Typed on a cardio session; the workout's sets may not have them.
CARDIO_METRICS = (
    "calories_kcal",
    "average_heart_rate_bpm",
    "average_power_watts",
    "average_mets",
    "elevation_gain_m",
)


class JoinRules(NamedTuple):
    """What a save needs to know to bring an exercise's entries together."""

    # The exercise that stayed, by the id of the one merged into it.
    merged: Mapping[str, str]
    cardio: Collection[str] = ()
    # The account's limit for one exercise's notes.
    note_characters: int = NOTE_CHARACTERS


def join_rules(
    db: Session, settings: Settings, merged: Mapping[str, str], payload: TrainingWorkoutCreate
) -> JoinRules:
    times = Counter(merged.get(item.exercise_id, item.exercise_id) for item in payload.movements)
    repeated = [exercise_id for exercise_id, count in times.items() if count > 1]
    if not repeated:
        return JoinRules(merged)
    cardio = select(Exercise.id).where(
        Exercise.id.in_(repeated), Exercise.kind == ExerciseKind.CARDIO
    )
    return JoinRules(
        merged,
        cardio=set(db.scalars(cardio)),
        note_characters=load_account_limits(db, settings).exercise_note_characters,
    )


class _Entry(NamedTuple):
    """An exercise's entry apart from its sets, as it is stored or as an app sent it."""

    sets: int
    notes: str | None
    machine_photos: list[Any]
    # Whether a set of it was done without a machine, or doesn't say on which.
    without_machine: bool
    machine_settings: dict[str, Any]
    superset: Any


def _together(first: _Entry, second: _Entry, note_characters: int) -> _Entry | None:
    """Both in one, or None when one entry can't hold everything."""
    settings = {**first.machine_settings, **second.machine_settings}
    both = _Entry(
        sets=first.sets + second.sets,
        notes="\n".join(dict.fromkeys(filter(None, (first.notes, second.notes)))) or None,
        machine_photos=list(dict.fromkeys([*first.machine_photos, *second.machine_photos])),
        without_machine=first.without_machine or second.without_machine,
        machine_settings=settings,
        superset=first.superset or second.superset,
    )
    if (
        (both.machine_photos and both.without_machine)
        or any(settings[name] != value for name, value in first.machine_settings.items())
        or (second.superset is not None and second.superset != both.superset)
        or both.sets > SETS
        or len(both.notes or "") > min(note_characters, NOTE_CHARACTERS)
        or len(both.machine_photos) > MACHINE_PHOTOS
        or len(settings) > MACHINE_SETTINGS
    ):
        return None
    return both


def _sent(movement: WorkoutMovementCreate) -> _Entry:
    return _Entry(
        sets=len(movement.sets),
        notes=movement.notes,
        machine_photos=movement.machine_photo_ids,
        without_machine=any(item.machine_photo_id is None for item in _sets_with_machine(movement)),
        machine_settings={item.name: item for item in movement.machine_settings},
        superset=movement.superset_key,
    )


def _stored(movement: WorkoutMovement) -> _Entry:
    return _Entry(
        sets=len(movement.sets),
        notes=movement.notes,
        machine_photos=movement.machine_photos,
        without_machine=any(item.machine_photo_id is None for item in movement.sets),
        machine_settings={item["name"]: item for item in movement.machine_settings or []},
        superset=movement.superset_group,
    )


def _sets_with_machine(movement: WorkoutMovementCreate) -> list[WorkoutSetCreate]:
    """The sets, each saying which machine it was done on.

    An older app leaves that out, and the save then reads the exercise's only pin. Beside
    another entry's pins that would no longer be clear. A set sent without a machine has none.
    """
    own = movement.machine_photo_ids[0] if len(movement.machine_photo_ids) == 1 else None
    return [
        item
        if "machine_photo_id" in item.model_fields_set
        else item.model_copy(update={"machine_photo_id": own})
        for item in movement.sets
    ]


def with_exercises_once(payload: TrainingWorkoutCreate, rules: JoinRules) -> TrainingWorkoutCreate:
    """The workout to save with merged exercises looked up and each exercise once, if it can be."""
    movements: list[WorkoutMovementCreate] = []
    places: dict[str, int] = {}
    joined = False
    for movement in payload.movements:
        exercise_id = rules.merged.get(movement.exercise_id, movement.exercise_id)
        if exercise_id != movement.exercise_id:
            movement = movement.model_copy(update={"exercise_id": exercise_id})
        place = places.get(exercise_id)
        both = None
        if place is not None and exercise_id not in rules.cardio:
            first = movements[place]
            both = _together(_sent(first), _sent(movement), rules.note_characters)
        if both is None:
            # A later entry can only join this one, so the sets stay in their order.
            places[exercise_id] = len(movements)
            movements.append(movement)
            continue
        movements[place] = first.model_copy(
            update={
                "sets": [*_sets_with_machine(first), *_sets_with_machine(movement)],
                "notes": both.notes,
                "machine_photo_ids": both.machine_photos,
                "machine_settings": list(both.machine_settings.values()),
                "superset_key": both.superset,
            }
        )
        joined = True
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
    """A saved split day's or workout type's exercises (as stored) with this strength exercise
    once. Two entries with a rep range of their own, such as heavy and light, stay two."""
    result: list[dict] = []
    first: dict | None = None
    for movement in movements:
        if movement["exercise_id"] == exercise_id:
            if first is not None:
                ranges = [item["rep_range"] for item in (first, movement) if item.get("rep_range")]
                sets = [*first["sets"], *movement["sets"]]
                if len(sets) <= PLANNED_SETS and ranges[:1] * len(ranges) == ranges:
                    first.update(sets=sets, rep_range=next(iter(ranges), None))
                    continue
            first = first or movement
        result.append(movement)
    return result


def workouts_with_both(db: Session, exercise_id: str, other_id: str) -> list[str]:
    other = aliased(WorkoutMovement)
    return list(
        db.scalars(
            select(WorkoutMovement.workout_id)
            .join(other, other.workout_id == WorkoutMovement.workout_id)
            .where(WorkoutMovement.exercise_id == exercise_id, other.exercise_id == other_id)
            .distinct()
        )
    )


def join_in_workouts(
    db: Session, workout_ids: Collection[str], exercise_id: str, note_characters: int
) -> None:
    """Give saved workouts one entry of a strength exercise they have twice, if it can be.

    The entries that are left keep their order numbers, so cardio sessions stay linked to theirs.
    Sets keep their ids. Personal records are left to the caller.
    """
    entries: dict[str, list[WorkoutMovement]] = defaultdict(list)
    for movement in db.scalars(
        select(WorkoutMovement)
        .where(
            WorkoutMovement.workout_id.in_(workout_ids),
            WorkoutMovement.exercise_id == exercise_id,
        )
        .options(
            selectinload(WorkoutMovement.sets),
            selectinload(WorkoutMovement.machine_photos),
            selectinload(WorkoutMovement.superset_group).selectinload(SupersetGroup.movements),
        )
        .order_by(WorkoutMovement.workout_id, WorkoutMovement.order_index)
        .execution_options(populate_existing=True)
    ):
        entries[movement.workout_id].append(movement)
    for first, *others in entries.values():
        for other in others:
            both = _together(_stored(first), _stored(other), note_characters)
            if both is None:
                first = other
            else:
                _join(db, first, other, both)
    db.flush()


def _join(db: Session, first: WorkoutMovement, other: WorkoutMovement, both: _Entry) -> None:
    following = 1 + max((item.order_index for item in first.sets), default=-1)
    for offset, item in enumerate(list(other.sets)):
        item.order_index = following + offset
        first.sets.append(item)
    first.notes = both.notes
    first.machine_settings = list(both.machine_settings.values())
    first.machine_photos = both.machine_photos
    group = both.superset
    other.superset_group = None
    first.superset_group = group
    if group is not None and len(group.movements) < 2:
        group.movements.clear()
        db.delete(group)
    db.delete(other)


def own_cardio_metrics(
    sessions: Iterable[CardioSession], movements: Sequence[WorkoutMovement]
) -> dict[int, dict[str, dict[str, float | None]]]:
    """What was typed on a workout's cardio sessions, by the place of the entry that goes on
    with it and then by exercise.

    An entry goes on with its exercise's session wherever the exercise was moved to. After a
    merge an exercise can be there twice. Each entry then goes on with the session of its own
    time and distance, and otherwise with the next one left, so none gets the other's numbers.
    """
    left: dict[str | None, list[tuple[int, float, dict[str, float | None]]]] = defaultdict(list)
    for session in sorted(sessions, key=lambda item: item.source_movement_index or 0):
        metrics = {name: getattr(session, name) for name in CARDIO_METRICS}
        length = (session.duration_minutes, round(session.distance_km or 0, 2))
        left[session.source_exercise_id].append((*length, metrics))
    entries = []
    for movement in movements:
        done = [item for item in movement.sets if item.completed]
        minutes = sum(item.duration_seconds or 0 for item in done) // 60
        if movement.exercise.kind == ExerciseKind.CARDIO and minutes:
            entries.append((movement, (minutes, round(sum(i.distance_km or 0 for i in done), 2))))
    found: dict[int, dict[str, dict[str, float | None]]] = {}
    for same_length in (True, False):
        for movement, length in entries:
            if movement.order_index in found:
                continue
            for item in left[movement.exercise_id]:
                if not same_length or item[:2] == length:
                    left[movement.exercise_id].remove(item)
                    found[movement.order_index] = {movement.exercise_id: item[2]}
                    break
    return found
