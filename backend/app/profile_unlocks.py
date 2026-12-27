"""Unlock celebrations: the borders and badges an account has earned but not yet seen celebrated.

Unlocks are recorded where they are worked out (profile_borders.sync_unlock_dates and
profile_badges.sync_badges). Each row is celebrated once: the app reads what is new after a save
and marks it seen as it shows it. Only unlocks dated on or after the account's celebrations day
count, so nothing earned before celebrations existed, or before the account was made, is replayed.

A border or badge whose training is deleted loses its row, so earning it again is celebrated
again. The app says which day each one it showed was earned, so word of the first that arrives late
doesn't hide one earned on another day.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import select, tuple_, update
from sqlalchemy.orm import Session

from .member_day import member_today
from .models import ProfileBadgeUnlock, ProfileBorderUnlock, User
from .profile_badges import BADGES_BY_KEY, BadgeKind, requirement_for, sync_badges
from .profile_borders import Rarity, borders_for
from .profile_history_cache import read_border_history

# Only unlocks from this many days back are celebrated: one earned long ago, say in an app
# without celebrations, is old news by the time this app opens.
CELEBRATE_DAYS = 30


class UnlockRead(BaseModel):
    kind: Literal["border", "badge"]
    key: str
    name: str
    requirement: str
    unlocked_on: date
    # Borders only.
    rarity: Rarity | None = None
    # Tiered borders and badges: the family and the tier in it.
    family: str | None = None
    tier: int | None = None
    # Badges only: a badge or a challenge.
    badge_kind: BadgeKind | None = None


class UnlocksRead(BaseModel):
    # Oldest first; the app orders them for showing.
    unlocks: list[UnlockRead]


class SeenUnlock(BaseModel):
    kind: Literal["border", "badge"]
    key: str
    unlocked_on: date


class UnlocksSeen(BaseModel):
    borders: list[str] = Field(default_factory=list, max_length=200)
    badges: list[str] = Field(default_factory=list, max_length=200)
    # The same ones with the day each was earned, which counts instead of the keys alone. Older
    # apps send only the keys, which stand for whatever the account holds now.
    unlocks: list[SeenUnlock] | None = Field(default=None, max_length=400)
    # The account that was shown them, when the app says; older apps do not. An app that is
    # closing can send this after someone else has signed in on the device.
    account: str | None = Field(default=None, max_length=64)


def first_celebration_day(today: date | None = None) -> date:
    """The celebrations day for an account made today: the day before, so a workout dated by a
    clock a little behind the server's still counts."""
    return (today or member_today()) - timedelta(days=1)


def celebrations_since(user: User) -> date:
    if user.celebrations_since is not None:
        return user.celebrations_since
    created = user.created_at
    return first_celebration_day((created.astimezone(UTC) if created.tzinfo else created).date())


def new_unlocks(db: Session, user: User, today: date | None = None) -> UnlocksRead:
    """Every border and badge the account has earned and not yet seen celebrated."""
    today = today or member_today()
    since = max(celebrations_since(user), today - timedelta(days=CELEBRATE_DAYS))
    # Reading them records anything newly earned, with the day it was earned. Both read the
    # same history, loaded once.
    history = read_border_history(db, user, today)
    borders = {
        read.key: read for read in borders_for(db, user, today, history).borders if read.unlocked
    }
    sync_badges(db, user, today, history)
    unlocks: list[UnlockRead] = []
    for key, unlocked_on in db.execute(
        select(ProfileBorderUnlock.border_key, ProfileBorderUnlock.unlocked_on).where(
            ProfileBorderUnlock.user_id == user.id,
            ProfileBorderUnlock.celebrated_at.is_(None),
            ProfileBorderUnlock.unlocked_on >= since,
        )
    ):
        if read := borders.get(key):
            unlocks.append(
                UnlockRead(
                    kind="border",
                    key=key,
                    name=read.name,
                    requirement=read.requirement,
                    unlocked_on=unlocked_on,
                    rarity=read.rarity,
                    family=read.family,
                    tier=read.tier,
                )
            )
    for key, earned_on in db.execute(
        select(ProfileBadgeUnlock.badge_key, ProfileBadgeUnlock.earned_on).where(
            ProfileBadgeUnlock.user_id == user.id,
            ProfileBadgeUnlock.celebrated_at.is_(None),
            ProfileBadgeUnlock.earned_on >= since,
        )
    ):
        if badge := BADGES_BY_KEY.get(key):
            unlocks.append(
                UnlockRead(
                    kind="badge",
                    key=key,
                    name=badge.name,
                    requirement=requirement_for(badge, user.sex),
                    unlocked_on=earned_on,
                    family=badge.family,
                    tier=badge.tier,
                    badge_kind=badge.kind,
                )
            )
    unlocks.sort(key=lambda unlock: (unlock.unlocked_on, unlock.kind, unlock.key))
    return UnlocksRead(unlocks=unlocks)


def mark_seen(db: Session, user: User, seen: UnlocksSeen) -> None:
    """Marks these unlocks celebrated, so they are not shown again."""
    border, badge = ProfileBorderUnlock, ProfileBadgeUnlock
    if seen.unlocks is None:
        shown = [
            (border, seen.borders, border.border_key.in_(seen.borders)),
            (badge, seen.badges, badge.badge_key.in_(seen.badges)),
        ]
    else:
        days = {
            kind: [(one.key, one.unlocked_on) for one in seen.unlocks if one.kind == kind]
            for kind in ("border", "badge")
        }
        shown = [
            (
                border,
                days["border"],
                tuple_(border.border_key, border.unlocked_on).in_(days["border"]),
            ),
            (badge, days["badge"], tuple_(badge.badge_key, badge.earned_on).in_(days["badge"])),
        ]
    now = datetime.now(UTC)
    for table, told, are_these in shown:
        if told:
            db.execute(
                update(table)
                .where(table.user_id == user.id, are_these, table.celebrated_at.is_(None))
                .values(celebrated_at=now)
            )
    db.commit()
