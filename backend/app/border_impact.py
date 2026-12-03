"""What deleting a workout would cost: the borders and badges no longer earned without it.

Borders and badges are checked against the account's whole history each time they are read, so
deleting a workout takes away any its training was holding up: a lift reached only in it, a
first that happened only in it, or a streak, count or total that drops below its target without
it. The app warns before the delete.

The account's history is read twice, as it is and as if the workout were gone. Deleting a workout
rebuilds the personal records too (a later workout can become a PR, or stop being one), so when
a record border is at stake the records of the workout's exercises are worked out again without
it. Nothing is written.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import (
    ExerciseKind,
    PersonalRecord,
    TrainingWorkout,
    User,
    WorkoutMovement,
)
from .profile_badges import BADGES, BadgeKind, found_badges, pinned_keys
from .profile_borders import (
    BORDERS,
    STRENGTH_RECORDS,
    Border,
    Rarity,
    RecordRows,
    Stats,
    is_unlocked,
    limited_borders,
    load_border_history,
)
from .relative_strength import BodyweightHistory
from .training_metrics import (
    personal_record_events,
    preferred_weight_unit,
    record_reading,
    workout_query,
)
from .weight_factors import normalising_factors

# Border metrics read from personal records.
RECORD_METRICS = {"records", "records_in_workout", "old_rivals"}


class LostBorder(BaseModel):
    key: str
    name: str
    rarity: Rarity
    # The border the account wears around its photo.
    worn: bool = False


class LostBadge(BaseModel):
    key: str
    name: str
    kind: BadgeKind
    family: str | None = None
    tier: int | None = None
    # Pinned under the account's name.
    pinned: bool = False


class BorderImpactRead(BaseModel):
    # Each in the order the app lists them.
    borders: list[LostBorder]
    badges: list[LostBadge] = []


def held_borders(catalogue: tuple[Border, ...], stats: Stats, user: User, today: date) -> set[str]:
    """The borders these numbers unlock, as the collection reads them."""
    return {
        border.key
        for border in catalogue
        if is_unlocked(border, stats, user.sex)
        # An event that has not opened yet is not earned, whatever the numbers say.
        and not (border.window and border.window.status(today) == "upcoming")
    }


def records_without(
    db: Session, user_id: str, workout: TrainingWorkout, exercises: set[str], today: date
) -> RecordRows:
    """The strength PRs as they would be rebuilt after deleting the workout.

    Only the workout's own exercises can change: each exercise's records are worked out from its
    own sets in order (see training_metrics.personal_record_events). Every other exercise keeps
    the records it has.
    """
    unit = preferred_weight_unit(db, user_id)
    factors = normalising_factors(db, user_id)
    # The body weights the stored records were worked out with (see rebuild_personal_records).
    bodyweights = BodyweightHistory(db, user_id)
    others = db.scalars(
        workout_query(user_id).where(
            TrainingWorkout.id != workout.id,
            TrainingWorkout.id.in_(
                select(WorkoutMovement.workout_id).where(WorkoutMovement.exercise_id.in_(exercises))
            ),
        )
    ).all()
    # (exercise id, workout id, day, sample) for each counted record.
    rows = [
        (
            event.movement.exercise_id,
            event.workout.id,
            event.workout.workout_date,
            event.workout.is_sample,
        )
        for event in personal_record_events(list(others), bodyweights, factors)
        if event.movement.exercise_id in exercises
        and event.record_type in STRENGTH_RECORDS
        and record_reading(
            event, unit, bodyweights.on(event.workout.workout_date, event.item.bodyweight_kg)
        ).value
        > 0
    ]
    rows += db.execute(
        select(
            PersonalRecord.exercise_id,
            PersonalRecord.workout_id,
            TrainingWorkout.workout_date,
            TrainingWorkout.is_sample,
        )
        .join(TrainingWorkout, TrainingWorkout.id == PersonalRecord.workout_id)
        .where(
            PersonalRecord.user_id == user_id,
            PersonalRecord.value > 0,
            PersonalRecord.record_type.in_(STRENGTH_RECORDS),
            PersonalRecord.exercise_id.not_in(exercises),
        )
    ).all()
    per_workout: dict[tuple[str, date], set[str]] = defaultdict(set)
    strength: list[tuple[str, str, date]] = []
    for exercise_id, workout_id, day, sample in rows:
        if sample or day > today:
            continue
        per_workout[(workout_id, day)].add(exercise_id)
        strength.append((exercise_id, workout_id, day))
    counts = [(workout_id, day, len(ids)) for (workout_id, day), ids in per_workout.items()]
    return counts, strength


def border_impact(
    db: Session, user: User, workout: TrainingWorkout, today: date | None = None
) -> BorderImpactRead:
    """The borders and badges the account has now and would not have once this workout is
    deleted."""
    today = today or date.today()
    # A workout dated after today counts for nothing yet and comes after every record.
    if workout.workout_date > today:
        return BorderImpactRead(borders=[])
    catalogue = (*limited_borders(today), *BORDERS)
    before = load_border_history(db, user, today)
    held = held_borders(catalogue, before.stats_on(today), user, today)
    badges = found_badges(db, user, before).days
    if not held and not badges:
        return BorderImpactRead(borders=[])
    exercises = {
        movement.exercise_id
        for movement in workout.movements
        if movement.exercise.kind == ExerciseKind.STRENGTH
    }
    records = None
    if exercises and (
        "first-pr" in badges
        or any(border.metric in RECORD_METRICS for border in catalogue if border.key in held)
    ):
        records = records_without(db, user.id, workout, exercises, today)
    after = load_border_history(db, user, today, without=workout.id, records=records)
    kept = held_borders(catalogue, after.stats_on(today), user, today)
    kept_badges = found_badges(db, user, after, without=workout.id).days
    pinned = set(pinned_keys(user, badges))
    return BorderImpactRead(
        borders=[
            LostBorder(
                key=border.key,
                name=border.name,
                rarity=border.rarity,
                worn=user.profile_border == border.key,
            )
            for border in catalogue
            if border.key in held - kept
        ],
        badges=[
            LostBadge(
                key=badge.key,
                name=badge.name,
                kind=badge.kind,
                family=badge.family,
                tier=badge.tier,
                pinned=badge.key in pinned,
            )
            for badge in BADGES
            if badge.key in badges and badge.key not in kept_badges
        ],
    )
