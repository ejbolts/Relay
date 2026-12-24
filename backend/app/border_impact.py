"""What deleting or correcting a workout would cost: the borders and badges no longer earned.

Borders and badges are checked against the account's whole history each time they are read, so
deleting a workout takes away any its training was holding up: a lift reached only in it, a
first that happened only in it, or a streak, count or total that drops below its target without
it. The app warns before the delete.

The account's history is read twice, as it is and as if the workout were gone. Deleting a workout
rebuilds the personal records too (a later workout can become a PR, or stop being one), so when
a record border is at stake the records of the workout's exercises are worked out again without
it. Nothing is written.

An edit is checked inside its own save instead, where the new records are already worked out
(see tracker.replace_workout). It only asks: an app that can't show the question saves as before.
"""

from __future__ import annotations

from collections.abc import Set
from datetime import date

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .errors import api_error
from .models import (
    ExerciseKind,
    PersonalRecord,
    ProfileBorderUnlock,
    TrainingWorkout,
    User,
)
from .profile_badges import BADGES, BadgeKind, earned_days, found_badges, pinned_keys
from .profile_borders import (
    AWARD_RECORDS,
    BORDERS,
    Border,
    BorderHistory,
    Rarity,
    RecordRows,
    Stats,
    is_unlocked,
    limited_borders,
    load_border_history,
    record_rows,
)
from .relative_strength import BodyweightHistory
from .training_metrics import (
    personal_record_events,
    preferred_weight_unit,
    record_reading,
    replay_workouts,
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


class AwardsAtStake(HTTPException):
    """Saving an edit would take away borders or badges; nothing was changed."""

    def __init__(self, loss: BorderImpactRead) -> None:
        refusal = api_error(
            409, "awards_at_stake", "These changes would take away a border or badge you have."
        )
        refusal.detail["error"]["awards"] = loss.model_dump(mode="json")
        super().__init__(refusal.status_code, refusal.detail)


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
    """The strength and cardio PRs as they would be rebuilt after deleting the workout.

    Only the workout's own exercises can change: each exercise's records are worked out from its
    own sets in order (see training_metrics.personal_record_events). Every other exercise keeps
    the records it has.
    """
    unit = preferred_weight_unit(db, user_id)
    factors = normalising_factors(db, user_id)
    # The body weights the stored records were worked out with (see rebuild_personal_records).
    bodyweights = BodyweightHistory(db, user_id)
    others = [
        other
        for other in replay_workouts(db, user_id, date.min, exercise_ids=exercises)
        if other.id != workout.id
    ]
    # (exercise id, workout id, day, sample, kind) for each counted record.
    rows = [
        (
            event.movement.exercise_id,
            event.workout.id,
            event.workout.workout_date,
            event.workout.is_sample,
            event.record_type,
        )
        for event in personal_record_events(others, bodyweights, factors)
        if event.record_type in AWARD_RECORDS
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
            PersonalRecord.record_type,
        )
        .join(TrainingWorkout, TrainingWorkout.id == PersonalRecord.workout_id)
        .where(
            PersonalRecord.user_id == user_id,
            PersonalRecord.value > 0,
            PersonalRecord.record_type.in_(AWARD_RECORDS),
            PersonalRecord.exercise_id.not_in(exercises),
        )
    ).all()
    return record_rows(
        (exercise, wid, day, kind)
        for exercise, wid, day, sample, kind in rows
        if not sample and day <= today
    )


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
        if movement.exercise.kind in (ExerciseKind.STRENGTH, ExerciseKind.CARDIO)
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
    return impact_read(user, today, held - kept, badges.keys() - kept_badges.keys(), badges)


def impact_read(
    user: User, today: date, borders: Set[str], badges: Set[str], earned: dict[str, date]
) -> BorderImpactRead:
    """The lost borders and badges as the app shows them; `earned` holds every badge the account
    has, for the ones it pins."""
    pinned = set(pinned_keys(user, earned))
    return BorderImpactRead(
        borders=[
            LostBorder(
                key=border.key,
                name=border.name,
                rarity=border.rarity,
                worn=user.profile_border == border.key,
            )
            for border in (*limited_borders(today), *BORDERS)
            if border.key in borders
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
            if badge.key in badges
        ],
    )


# The keys of the borders and the badges a check found.
AwardKeys = tuple[Set[str], Set[str]]


def missing_awards(db: Session, user: User, history: BorderHistory, today: date) -> AwardKeys:
    """The borders and badges stored as earned, so shown to the account, that `history` doesn't
    earn."""
    stored = {
        user.profile_border,
        *db.scalars(
            select(ProfileBorderUnlock.border_key).where(ProfileBorderUnlock.user_id == user.id)
        ),
    }
    catalogue = tuple(
        border for border in (*limited_borders(today), *BORDERS) if border.key in stored
    )
    held = held_borders(catalogue, history.stats_on(today), user, today)
    earned = earned_days(db, [user.id]).get(user.id, {})
    return (
        {border.key for border in catalogue} - held,
        earned.keys() - found_badges(db, user, history).days.keys(),
    )


def edit_impact(db: Session, user: User, missing: AwardKeys, today: date) -> BorderImpactRead:
    """The awards `missing` after an edit that the workout still holds up without it.

    Read once the edit is undone. An award can have ended earlier, with a deleted weigh-in for
    example, and stay stored until the collection is next read; this edit doesn't cost it.
    """
    borders, badges = missing_awards(db, user, load_border_history(db, user, today), today)
    return impact_read(
        user,
        today,
        missing[0] - borders,
        missing[1] - badges,
        earned_days(db, [user.id]).get(user.id, {}),
    )
