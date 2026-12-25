"""The order of two sessions on one day: the one that started first comes first.

``created_at`` alone doesn't say. It is when a session was saved, and a morning session typed in
that evening is saved after the evening's own.

* Sessions with a start time go by it. Equal ones go by when they were saved, then by id.
* A session without one, such as a run from the cardio form, keeps the place it was saved in: the
  day's timed sessions are sorted among the places they hold. When it was done is unknown, and the
  save can't be compared with another's start, because the server doesn't know the member's time
  zone. So of one with a start time and one without, the one saved first comes first.

``frontend/src/workoutOrder.ts`` is the same rule for the apps; ``workoutOrderCases.json`` checks
both. Personal records, borders and badges don't use it: they are earned in the order sessions
were saved (``training_metrics.personal_record_events``), and stay with the session that did.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Sequence
from datetime import date, datetime, time
from typing import Protocol

from sqlalchemy import ColumnElement, Row, and_, select, true
from sqlalchemy.orm import Session, aliased

from .models import TrainingWorkout


class DatedWorkout(Protocol):
    id: str
    workout_date: date
    start_time: time | None
    created_at: datetime


# What the rule reads, for queries of plain rows.
ORDER_COLUMNS = (
    TrainingWorkout.id,
    TrainingWorkout.workout_date,
    TrainingWorkout.start_time,
    TrainingWorkout.created_at,
)
# The order in which sessions were saved: what a query can sort and page by, and `in_order` takes.
LAST_SAVED_FIRST = (
    TrainingWorkout.workout_date.desc(),
    TrainingWorkout.created_at.desc(),
    TrainingWorkout.id.desc(),
)
_SHOWN = aliased(TrainingWorkout)


def _as_saved(workout: DatedWorkout) -> tuple[date, datetime, str]:
    # SQLite returns naive UTC timestamps; newly flushed rows can still carry UTC tzinfo.
    return workout.workout_date, workout.created_at.replace(tzinfo=None), workout.id


def oldest_first[Workout: DatedWorkout](workouts: Iterable[Workout]) -> list[Workout]:
    """One account's sessions in the order they were done. Give it whole days: which of a session
    with a start time and one without comes first can depend on a third (see `some_oldest_first`).
    """
    ordered = sorted(workouts, key=_as_saved)
    timed: dict[date, list[int]] = defaultdict(list)
    for place, workout in enumerate(ordered):
        if workout.start_time is not None:
            timed[workout.workout_date].append(place)
    for places in timed.values():
        if len(places) > 1:
            started = sorted((ordered[place] for place in places), key=lambda w: w.start_time)
            for place, workout in zip(places, started, strict=True):
                ordered[place] = workout
    return ordered


def newest_first[Workout: DatedWorkout](workouts: Iterable[Workout]) -> list[Workout]:
    return oldest_first(workouts)[::-1]


def in_order(
    db: Session, workout_ids: Sequence[str], *conditions: ColumnElement[bool]
) -> list[str]:
    """The sessions that belong in the places of these, which a query sorted by LAST_SAVED_FIRST.

    For one page of a longer list, or only its newest. A session only ever trades places with
    another of its own day, so the pages together still hold each session once. ``conditions`` are
    the list's own: a session it leaves out takes no place in it.
    """
    if not workout_ids:
        return []
    days: dict[tuple[str | None, date], dict[str, Row]] = defaultdict(dict)
    for row in db.execute(
        select(TrainingWorkout.user_id, *ORDER_COLUMNS, and_(true(), *conditions).label("listed"))
        .join(
            _SHOWN,
            and_(
                _SHOWN.user_id == TrainingWorkout.user_id,
                _SHOWN.workout_date == TrainingWorkout.workout_date,
            ),
        )
        .where(_SHOWN.id.in_(workout_ids))
    ):
        days[row.user_id, row.workout_date][row.id] = row
    placed = {
        saved.id: workout.id
        for day in days.values()
        for saved, workout in zip(
            *(
                [session for session in ordered if session.listed]
                for ordered in (sorted(day.values(), key=_as_saved), oldest_first(day.values()))
            ),
            strict=True,
        )
    }
    return [placed.get(workout_id, workout_id) for workout_id in workout_ids]


def some_oldest_first[Workout: DatedWorkout](
    db: Session, workouts: Iterable[Workout]
) -> list[Workout]:
    """Some of an account's sessions, such as those with one lift, as the whole days have them."""
    ordered = oldest_first(workouts)
    kinds: dict[date, set[bool]] = defaultdict(set)
    for workout in ordered:
        kinds[workout.workout_date].add(workout.start_time is None)
    # Two with a start time, or two without, are in order whatever else the day holds.
    mixed = {workout.id: workout for workout in ordered if len(kinds[workout.workout_date]) > 1}
    if not mixed:
        return ordered
    saved = [workout.id for workout in sorted(mixed.values(), key=_as_saved)]
    placed = iter(in_order(db, saved, TrainingWorkout.id.in_(saved)))
    return [mixed[next(placed)] if workout.id in mixed else workout for workout in ordered]
