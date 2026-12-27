"""The account's collection in one read, and what moved in it over a week.

The Collection lists borders and badges together, so it reads both from one load of the
account's history. The weekly review asks what changed between two days: the borders and badges
earned in that range, and each border family's next tier that moved closer.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel
from sqlalchemy.orm import Session

from .errors import api_error
from .member_day import member_today
from .models import User
from .profile_badges import BADGES, BadgeKind, BadgesRead, badges_for, sync_badges
from .profile_borders import (
    BORDERS,
    INCL_CARDIO,
    Border,
    BorderProgress,
    BordersRead,
    Rarity,
    _read,
    borders_for,
    limited_borders,
    says_cardio_counts,
    value_of,
)
from .profile_history_cache import read_border_history
from .training_metrics import preferred_weight_unit

# The longest range the weekly review can ask about, in days, both ends included.
MAX_PROGRESS_DAYS = 31
# Training can't be logged before this year, and earlier dates would underflow date arithmetic.
EARLIEST_YEAR = 1900


class ProfileCollectionRead(BaseModel):
    borders: BordersRead
    badges: BadgesRead


def collection_for(db: Session, user: User, today: date | None = None) -> ProfileCollectionRead:
    """The bodies of GET /api/profile/borders and /badges, from one load of the history."""
    today = today or member_today()
    history = read_border_history(db, user, today)
    return ProfileCollectionRead(
        borders=borders_for(db, user, today, history),
        badges=badges_for(db, user, today, history),
    )


class CollectionEarned(BaseModel):
    type: Literal["border", "badge"]
    key: str
    name: str
    # Borders only.
    rarity: Rarity | None = None
    # A tiered border's or badge's family and its place in it.
    family: str | None = None
    tier: int | None = None
    # Badges only.
    badge_kind: BadgeKind | None = None
    earned_on: date


class CollectionProgressItem(BaseModel):
    key: str
    name: str
    group: str
    rarity: Rarity
    family: str | None = None
    tier: int | None = None
    # Progress read the day before the range, and at its end, in the account's units.
    before: float
    current: float
    target: float
    unit: str
    # "time": seconds, where less is better and 0 is no time yet.
    kind: Literal["time"] | None = None


class CollectionProgressRead(BaseModel):
    start: date
    end: date
    earned: list[CollectionEarned]
    # Closest to unlocking first.
    progressed: list[CollectionProgressItem]


def progress_range(start: str | None, end: str | None) -> tuple[date, date]:
    """The range asked for, as dates; a 400 when it is missing, malformed or too long."""
    try:
        first, last = date.fromisoformat(start or ""), date.fromisoformat(end or "")
    except ValueError as error:
        raise api_error(
            400, "invalid_date", "Give start and end as dates like 2026-12-07."
        ) from error
    if first.year < EARLIEST_YEAR:
        raise api_error(400, "invalid_date", "Give start and end as dates like 2026-12-07.")
    if first > last:
        raise api_error(400, "invalid_range", "The start comes after the end.")
    if (last - first).days + 1 > MAX_PROGRESS_DAYS:
        raise api_error(
            400, "range_too_long", f"Ask about {MAX_PROGRESS_DAYS} days or fewer at a time."
        )
    return first, last


def _moved(kind: str | None, before: float, current: float) -> bool:
    if kind == "time":
        return current > 0 and (before == 0 or current < before)
    return current > before + 1e-9


def _closeness(item: CollectionProgressItem) -> float:
    if item.kind == "time":
        return item.target / item.current if item.current else 0
    return item.current / item.target if item.target else 0


def _open_during(border: Border, start: date, end: date) -> bool:
    window = border.window
    return window is None or (window.starts <= end and window.ends >= start)


def collection_progress(
    db: Session, user: User, start: date, end: date, today: date | None = None
) -> CollectionProgressRead:
    """The borders and badges earned from `start` to `end`, and each border family's next tier
    that moved closer between the day before `start` and `end`.

    An end after today is read as today; a range wholly after today has nothing in it.
    """
    today = today or member_today()
    if start > today:
        return CollectionProgressRead(start=start, end=end, earned=[], progressed=[])
    through = min(end, today)
    history = read_border_history(db, user, today)
    # Reading the collection records anything newly earned first, with the day it was earned.
    collection = borders_for(db, user, today, history)
    badges = sync_badges(db, user, today, history).earned
    order = {border.key: index for index, border in enumerate(BORDERS)}
    earned = [
        CollectionEarned(
            type="border",
            key=read.key,
            name=read.name,
            rarity=read.rarity,
            family=read.family,
            tier=read.tier,
            earned_on=read.unlocked_on,
        )
        for read in collection.borders
        if read.unlocked_on is not None and start <= read.unlocked_on <= through
    ]
    earned += [
        CollectionEarned(
            type="badge",
            key=badge.key,
            name=badge.name,
            family=badge.family,
            tier=badge.tier,
            badge_kind=badge.kind,
            earned_on=badges[badge.key],
        )
        for badge in BADGES
        if badge.key in badges and start <= badges[badge.key] <= through
    ]
    earned.sort(key=lambda item: (item.earned_on, item.type != "border", order.get(item.key, -1)))

    unit = preferred_weight_unit(db, user.id)
    day_before = start - timedelta(days=1)
    now, then = history.stats_on(through), history.stats_on(day_before)
    reads = [
        (border, _read(border, now, user.sex, unit, through))
        for border in (*limited_borders(through), *BORDERS)
        if _open_during(border, start, through)
    ]
    earned_tier = {border.family: border.tier for border, read in reads if read.unlocked}
    seen: set[str] = set()
    progressed: list[CollectionProgressItem] = []
    for border, current in reads:
        family = border.family or border.key
        if family in seen or current.unlocked:
            continue
        # A tier can be earned without the ones below it: Eight Seasons without Four.
        if border.family and border.tier < earned_tier.get(family, 0):
            continue
        # The family's lowest locked tier above those is the one to show, moved or not.
        seen.add(family)
        progress = current.progress
        if progress is None or current.needs_sex:
            continue
        before = _read(border, then, user.sex, unit, day_before).progress
        if before is None:
            continue
        if border.dip_target is not None and before.unit != progress.unit:
            # Gravity Defier shows whichever movement is closer; compare the same one.
            reps = then.values["dip_reps"] if progress.unit == "dips" else value_of(border, then)
            before = BorderProgress(current=round(reps, 1), target=progress.target, unit="")
        kind = getattr(progress, "kind", None)
        if not _moved(kind, before.current, progress.current):
            continue
        progressed.append(
            CollectionProgressItem(
                key=border.key,
                name=border.name,
                group="Events" if border.window else border.measure.group,
                rarity=border.rarity,
                family=border.family,
                tier=border.tier,
                before=before.current,
                current=progress.current,
                target=progress.target,
                unit=INCL_CARDIO if says_cardio_counts(border, history) else progress.unit,
                kind=kind,
            )
        )
    progressed.sort(key=_closeness, reverse=True)
    return CollectionProgressRead(start=start, end=end, earned=earned, progressed=progressed)
