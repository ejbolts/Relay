"""Account-owned split cycles, pinned to calendar days or following logged workouts."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from itertools import groupby, permutations
from typing import NamedTuple

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from .member_day import latest_day
from .models import ServerSetting, TrainingWorkout, UserSetting, WorkoutCategory
from .tracker_schemas import (
    RoutineDayRead,
    SplitMissedDay,
    SplitProgression,
    SplitShift,
    TrainingSplit,
    TrainingSplitRead,
    WorkoutRecommendationRead,
    WorkoutTypeRead,
)
from .training_metrics import get_setting, set_setting
from .workout_types import workout_type_catalog

TRAINING_SPLIT_KEY = "training_split"
TRAINING_SPLIT_SHIFTS_KEY = "training_split_shifts"
# Missed split days are reported for this long, enough for every month the calendar opens with.
MISSED_DAYS_LOOKBACK = timedelta(days=366)
# The server setting with the first day that _do_day may count in another order. Earlier days count
# as they always did, so a split that has moved on since stays where it is, with the same missed
# days. The app gets the day with the split, as ``any_order_from``.
ANY_ORDER_KEY = "split_any_order_from"
# Other orders are tried for up to this many workouts of one day, which is 24 orders. A day with
# more counts in the order given.
MOST_WORKOUTS_IN_ANY_ORDER = 4


def start_any_order(db: Session) -> None:
    """Store the day ANY_ORDER_KEY is for at the first start that knows it. Commits.

    It is the first day no member is in yet, so no day already begun changes. A later start, or
    another process starting at once, keeps the stored day. A new server gets one too, which only
    means its first day or two count as before.
    """
    first_day = latest_day() + timedelta(days=1)
    db.execute(
        insert(ServerSetting)
        .values(key=ANY_ORDER_KEY, value=first_day.isoformat())
        .on_conflict_do_nothing(index_elements=["key"])
    )
    db.commit()


def first_any_order_day(db: Session) -> date | None:
    stored = db.get(ServerSetting, ANY_ORDER_KEY)
    return date.fromisoformat(stored.value) if stored else None


def saved_training_split(db: Session, user_id: str) -> TrainingSplit | None:
    stored = get_setting(db, user_id, TRAINING_SPLIT_KEY, "")
    if stored:
        try:
            return TrainingSplit.model_validate_json(stored)
        except ValueError:
            pass
    return None


class StoredShifts(BaseModel):
    # The schedule the shifts were made for. A new start date, schedule or day order makes their
    # steps meaningless, so they are ignored rather than migrated.
    start_date: date
    progression: SplitProgression
    steps: list[str | None]
    shifts: list[SplitShift] = []


def _schedule(split: TrainingSplit) -> tuple[date, SplitProgression, list[str | None]]:
    return split.start_date, split.progression, [step.workout_type_id for step in split.steps]


def saved_shifts(db: Session, user_id: str, split: TrainingSplit) -> list[SplitShift]:
    """The split's skips, oldest first, if they were made for this schedule."""
    stored = get_setting(db, user_id, TRAINING_SPLIT_SHIFTS_KEY, "")
    if not stored:
        return []
    try:
        record = StoredShifts.model_validate_json(stored)
    except ValueError:
        return []
    if (record.start_date, record.progression, record.steps) != _schedule(split):
        return []
    return sorted(
        (shift for shift in record.shifts if shift.step < len(split.steps)),
        key=lambda shift: shift.from_date,
    )


def calendar_step(split: TrainingSplit, shifts: Sequence[SplitShift], day: date) -> int:
    """A calendar split's step on ``day``: counted from the latest shift by then, else the start."""
    anchor = next((shift for shift in reversed(shifts) if shift.from_date <= day), None)
    if anchor is None:
        return (day - split.start_date).days % len(split.steps)
    return (anchor.step + (day - anchor.from_date).days) % len(split.steps)


def validate_split_types(db: Session, user_id: str, split: TrainingSplit) -> None:
    types = {item.id: item for item in workout_type_catalog(db, user_id)}
    for step in split.steps:
        for type_id in step.type_ids:
            workout_type = types.get(type_id)
            if workout_type is None or (split.enabled and workout_type.archived):
                raise HTTPException(422, "Choose an active workout type for every workout day.")


@dataclass(frozen=True)
class SplitProgress:
    step: int
    # The first day the next step can happen: tomorrow once today's workout is logged.
    next_date: date
    # Past days whose planned workout was not done, with the step the split stood on.
    missed: tuple[tuple[date, int], ...] = ()


class SplitDay(NamedTuple):
    # Where the split stands after the day's workouts, how many steps on that is, and those done.
    index: int
    moved: int
    done: set[int]


def _replay(steps: list[list[str]], index: int, types: Sequence[str]) -> SplitDay:
    """A day's workouts, in this order, from a split on ``index``."""
    size = len(steps)
    moved = 0
    done: set[int] = set()
    # The other types of mixed days done, which further workouts that day complete.
    unfinished: list[str] = []
    for type_id in types:
        if type_id in unfinished:
            unfinished.remove(type_id)
            continue
        offset = next((n for n in range(size) if type_id in steps[(index + n) % size]), None)
        if offset is None:
            continue
        step = (index + offset) % size
        unfinished.extend(item for item in steps[step] if item != type_id)
        done.add(step)
        moved += offset + 1
        index = (step + 1) % size
    return SplitDay(index, moved, done)


def _names_done_day(steps: list[list[str]], day: SplitDay) -> bool:
    """Whether the split's next day has the types of one done that same day."""
    return any(steps[step] == steps[day.index] for step in day.done)


def _do_day(steps: list[list[str]], index: int, types: Sequence[str], any_order: bool) -> SplitDay:
    """A day's workouts, which count by start time and those without one first.

    That order can lead a split past the day's own work: a run without a start time takes Upper,
    Cardio, Lower past Upper, and Upper then leads round to Cardio again. So when the next day
    would be one just done, the shortest way through the split that the same workouts allow in
    another order counts, first of all one that doesn't name a day just done.
    """
    given = _replay(steps, index, types)
    if (
        not any_order
        or len(types) > MOST_WORKOUTS_IN_ANY_ORDER
        or not _names_done_day(steps, given)
    ):
        return given
    others = (_replay(steps, index, order) for order in permutations(types))
    return min(
        (day for day in others if day.moved < given.moved),
        key=lambda day: (_names_done_day(steps, day), day.moved),
        default=given,
    )


def follow_progress(
    split: TrainingSplit,
    logged: list[tuple[date, str]],
    today: date,
    shifts: Sequence[SplitShift] = (),
    any_order_from: date | None = None,
) -> SplitProgress:
    """Replay logged workouts through a split that only advances when its workouts are done.

    Each logged workout moves the split past the next day of that type. A mixed day is done by
    any one of its types; its other types logged that same day count toward it rather than
    moving the split again. A day with no split workout completes a planned rest; on a workout
    day the split waits, so its days always come in order and a planned rest is never skipped.
    The first such day off before the next planned rest counts as a rest, and further ones are
    missed. A shift puts the split on its step at the start of its day, before that day's
    workouts. From ``any_order_from`` a day's workouts can count in another order; see _do_day.
    """
    steps = [step.type_ids for step in split.steps]
    size = len(steps)
    index, rested = 0, False
    missed: list[tuple[date, int]] = []
    shift_on = {shift.from_date: shift for shift in shifts}
    by_day = {
        day: [type_id for _, type_id in items] for day, items in groupby(logged, lambda x: x[0])
    }
    day = split.start_date
    progressed = False
    while day <= today:
        progressed = False
        reached: set[int] = set()
        if (shift := shift_on.get(day)) is not None:
            index = shift.step
            reached.add(index)
        if day in by_day:
            any_order = any_order_from is not None and day >= any_order_from
            did = _do_day(steps, index, by_day[day], any_order)
            index = did.index
            reached |= {(step + 1) % size for step in did.done}
            progressed = bool(did.done)
        # Reaching a planned rest allows one more unplanned day off before days are missed.
        if any(not steps[step] for step in reached):
            rested = False
        if day < today and not progressed:
            planned = steps[index]
            if not planned:
                index = (index + 1) % size
            elif rested:
                missed.append((day, index))
            else:
                rested = True
        day += timedelta(days=1)
    # A day skipped after today's workout is logged takes effect tomorrow, where it is saved.
    if progressed and (shift := shift_on.get(today + timedelta(days=1))) is not None:
        index = shift.step
    return SplitProgress(index, today + timedelta(days=1) if progressed else today, tuple(missed))


def calendar_missed_days(
    split: TrainingSplit,
    logged: list[tuple[date, str]],
    start: date,
    today: date,
    shifts: Sequence[SplitShift] = (),
) -> list[tuple[date, int]]:
    """Days from ``start`` to yesterday that a calendar split planned but none of whose workout
    types were logged, each with its step. A mixed day counts as done by any one of its types."""
    done = set(logged)
    missed = []
    day = max(start, split.start_date)
    while day < today:
        step = calendar_step(split, shifts, day)
        planned = split.steps[step].type_ids
        if planned and not any((day, type_id) in done for type_id in planned):
            missed.append((day, step))
        day += timedelta(days=1)
    return missed


def logged_split_workouts(
    db: Session, user_id: str, start: date, end: date
) -> list[tuple[date, str]]:
    rows = db.execute(
        select(
            TrainingWorkout.workout_date,
            TrainingWorkout.workout_type_id,
            TrainingWorkout.category,
        )
        .where(
            TrainingWorkout.user_id == user_id,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date >= start,
            TrainingWorkout.workout_date <= end,
        )
        .order_by(
            TrainingWorkout.workout_date,
            TrainingWorkout.start_time,
            TrainingWorkout.created_at,
        )
    )
    return [(day, type_id or category.value) for day, type_id, category in rows]


def split_progress(
    db: Session,
    user_id: str,
    split: TrainingSplit,
    today: date,
    shifts: Sequence[SplitShift] = (),
) -> SplitProgress | None:
    if split.progression != "workouts":
        return None
    if today < split.start_date:
        return SplitProgress(0, split.start_date)
    logged = logged_split_workouts(db, user_id, split.start_date, today)
    return follow_progress(split, logged, today, shifts, first_any_order_day(db))


def split_read(
    db: Session, user_id: str, split: TrainingSplit | None, today: date
) -> TrainingSplitRead | None:
    if split is None:
        return None
    shifts = saved_shifts(db, user_id, split)
    progress = split_progress(db, user_id, split, today, shifts)
    since = today - MISSED_DAYS_LOOKBACK
    if not split.enabled:
        missed: Sequence[tuple[date, int]] = ()
    elif progress:
        missed = progress.missed
    else:
        missed = calendar_missed_days(
            split, logged_split_workouts(db, user_id, since, today), since, today, shifts
        )
    return TrainingSplitRead(
        **split.model_dump(),
        next_step=progress.step if progress else None,
        # No rest is skipped any more; older apps skip the first planned rest when this is set.
        rest_saved=False,
        next_date=progress.next_date if progress else None,
        missed_days=[
            SplitMissedDay(
                workout_date=day,
                workout_type_id=split.steps[step].type_ids[0],
                workout_type_ids=split.steps[step].type_ids,
                step=step,
            )
            for day, step in missed
            if day >= since
        ],
        shift=shifts[-1] if shifts else None,
        any_order_from=first_any_order_day(db) if progress else None,
    )


def shift_split(db: Session, user_id: str, step: int, today: date) -> TrainingSplit:
    """Save that the active split's next day is ``step``: a skip or its Undo.

    A calendar split moves from today. A workout-following split moves from its next day, which
    is tomorrow once today's workout is logged. One shift is kept per day, the latest winning.
    """
    split = saved_training_split(db, user_id)
    if split is None or not split.enabled:
        raise HTTPException(422, "Turn on a split first.")
    if step >= len(split.steps):
        raise HTTPException(422, "Choose a day in your split.")
    if today < split.start_date:
        raise HTTPException(422, "Your split hasn't started yet.")
    shifts = saved_shifts(db, user_id, split)
    if split.progression == "workouts":
        progress = split_progress(db, user_id, split, today, shifts)
        from_date = progress.next_date if progress else today
    else:
        from_date = today
    kept = [shift for shift in shifts if shift.from_date != from_date]
    kept.append(SplitShift(from_date=from_date, step=step))
    kept.sort(key=lambda shift: shift.from_date)
    # Older shifts only map days beyond the missed-day lookback, except the last one before it.
    cutoff = today - MISSED_DAYS_LOOKBACK
    older = [shift for shift in kept if shift.from_date < cutoff]
    kept = older[-1:] + [shift for shift in kept if shift.from_date >= cutoff]
    start_date, progression, steps = _schedule(split)
    record = StoredShifts(start_date=start_date, progression=progression, steps=steps, shifts=kept)
    set_setting(db, user_id, TRAINING_SPLIT_SHIFTS_KEY, record.model_dump_json())
    return split


def split_routine_days(
    db: Session, user_id: str, split: TrainingSplit | None
) -> list[RoutineDayRead]:
    """The active split's own days with their exercises, in step order; empty without a routine.

    The apps get them with Home, so that a skip shows its day at once, exercises included.
    """
    if split is None or not split.enabled or not split.routine_id:
        return []
    from .routines import PREFIX, read_routine, routine_content

    # Home still opens when the routine is gone; its days then start from their workout types.
    if db.get(UserSetting, (user_id, PREFIX + split.routine_id)) is None:
        return []
    content = routine_content(db, user_id, split.routine_id)
    return read_routine(db, user_id, split.routine_id, content).days


_UNSET = object()


def split_recommendation(
    db: Session,
    user_id: str,
    today: date,
    split: TrainingSplit | None | object = _UNSET,
    catalog: Sequence[WorkoutTypeRead] | None = None,
    routine_days: Sequence[RoutineDayRead] | None = None,
) -> WorkoutRecommendationRead | None:
    """``catalog`` and ``routine_days``, when the caller has read them already, are the account's
    workout types and ``split_routine_days``."""
    resolved_split = saved_training_split(db, user_id) if split is _UNSET else split
    if resolved_split is None or not resolved_split.enabled:
        return None
    split = resolved_split
    types = {item.id: item for item in catalog or workout_type_catalog(db, user_id)}
    scheduled_date = max(today, split.start_date)
    shifts = saved_shifts(db, user_id, split)
    progress = split_progress(db, user_id, split, today, shifts)
    index = progress.step if progress else calendar_step(split, shifts, scheduled_date)
    if routine_days is None:
        routine_days = split_routine_days(db, user_id, split)
    recommendation = _split_day(types, routine_days, split, index, scheduled_date)
    if recommendation.is_rest_day:
        # What starting a workout on the rest day trains: the next training day of the cycle.
        for ahead in range(1, len(split.steps)):
            if split.steps[(index + ahead) % len(split.steps)].workout_type_id is None:
                continue
            following = _split_day(
                types,
                routine_days,
                split,
                (index + ahead) % len(split.steps),
                scheduled_date + timedelta(days=ahead),
            )
            if not following.needs_split_update:
                recommendation.next_training_day = following
            break
    return recommendation


def _split_day(
    catalog: Mapping[str, WorkoutTypeRead],
    routine_days: Sequence[RoutineDayRead],
    split: TrainingSplit,
    index: int,
    scheduled_date: date,
) -> WorkoutRecommendationRead:
    step = split.steps[index]
    type_id = step.workout_type_id
    is_rest = type_id is None
    workout_type = catalog.get(type_id) if type_id else None
    extra_types = [catalog.get(item) for item in step.extra_workout_type_ids]
    unavailable = not is_rest and any(
        item is None or item.archived for item in [workout_type, *extra_types]
    )
    category = (
        WorkoutCategory(workout_type.id)
        if workout_type is not None and not workout_type.is_custom
        else WorkoutCategory.OTHER
    )
    if unavailable:
        name = "Update your split"
        reason = "A workout type in your split was removed. Restore it or change this day."
    elif is_rest:
        name = "Rest day"
        reason = f"Rest day in {split.name}."
    else:
        name = f"{workout_type.name} workout"
        reason = f"Day {index + 1} of your {len(split.steps)}-day {split.name} cycle."
    routine_day = None
    if not is_rest and not unavailable and index < len(routine_days):
        day = routine_days[index]
        routine_day = day if day.workout_type_id == type_id else None
    return WorkoutRecommendationRead(
        category=category,
        session_name=name,
        rotation_next=category,
        reason=reason,
        muscle_frequency=[],
        workout_type=workout_type,
        is_rest_day=is_rest,
        needs_split_update=unavailable,
        scheduled_date=scheduled_date,
        split_name=split.name,
        routine_day=routine_day,
        extra_workout_types=[] if unavailable else extra_types,
    )
