"""Profile badges: dated moments, collected beside the borders.

A border is an account's standing: always open, tiered, and one is worn at a time. A badge is a
moment instead: a first (the first PR, the first 5 km), a milestone (the tenth workout trained
together) or a timed challenge the account chooses to start. A badge is earned or not, carries
the day it was earned and is never taken back. Up to four earned badges can be pinned under the
account's name.

Badges count training the way borders do: sample and imported training never counts, and only
a few backdated entries a week do (see profile_borders.load_border_history). A challenge counts
only cardio dated inside its run and logged by the day after the run's last day.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import exists, select
from sqlalchemy.orm import Session, aliased

from .cardio_estimates import is_on_foot
from .errors import api_error
from .models import (
    CardioSession,
    ProfileBadgeUnlock,
    ProfileChallengeRun,
    TrainingWorkout,
    TrainTogetherMember,
    User,
)
from .profile_borders import BorderHistory, load_border_history

BadgeKind = Literal["first", "milestone", "challenge"]

# Badges shown under the account's name.
MAX_PINNED = 4


@dataclass(frozen=True)
class Badge:
    key: str
    name: str
    kind: BadgeKind
    requirement: str
    # Challenges only: how many days a run lasts, from the day it starts.
    days: int | None = None


# On-foot distances for the distance firsts, in km.
FIRST_DISTANCES = {"first-5k": 5.0, "first-10k": 10.0, "first-half": 21.1}

# Workouts trained together that each Trained Together badge takes.
TOGETHER_WORKOUTS = {"trained-together": 1, "trained-together-10": 10, "trained-together-100": 100}

# There and Back's first session must be at least this long, in km.
THERE_AND_BACK_KM = 3.0
# The Long Way Up's climb (m) and distance (km), on foot.
LONG_WAY_UP_M, LONG_WAY_UP_KM = 300, 10.0

BADGES: tuple[Badge, ...] = (
    Badge("first-pr", "First PR", "first", "Set your first personal record"),
    Badge("first-5k", "First 5 km", "first", "Run or walk 5 km in one session"),
    Badge("first-10k", "First 10 km", "first", "Run or walk 10 km in one session"),
    Badge("first-half", "First Half Marathon", "first", "Run or walk 21.1 km in one session"),
    Badge(
        "trained-together",
        "Trained Together",
        "first",
        "Save a workout you trained together with a friend",
    ),
    *(
        Badge(
            key,
            f"Trained Together ×{count}",
            "milestone",
            f"Save {count} workouts you trained together with a friend",
        )
        for key, count in TOGETHER_WORKOUTS.items()
        if count > 1
    ),
    Badge(
        "there-and-back",
        "There and Back",
        "challenge",
        "Log 3 km or more, then cover at least that distance in less time on a later day, in the"
        " same activity",
        days=7,
    ),
    Badge(
        "long-way-up",
        "The Long Way Up",
        "challenge",
        "Climb 300 m and cover 10 km on foot, over any number of walks, hikes or runs",
        days=7,
    ),
)
BADGES_BY_KEY = {badge.key: badge for badge in BADGES}


class BadgeGoal(BaseModel):
    label: str
    current: float
    target: float
    unit: str = ""


class ChallengeRunRead(BaseModel):
    started_on: date
    ends_on: date
    status: Literal["active", "ended"]
    # Including today while the run is on; 0 once it has ended.
    days_left: int
    goals: list[BadgeGoal] = []
    # What to do next, when goals alone don't say it.
    note: str | None = None


class BadgeRead(BaseModel):
    key: str
    name: str
    kind: BadgeKind
    requirement: str
    days: int | None = None
    earned_on: date | None = None
    pinned: bool = False
    # A challenge's latest run while the badge is not earned yet.
    run: ChallengeRunRead | None = None
    # How far a counted badge is, while it is not earned yet.
    progress: BadgeGoal | None = None


class BadgesRead(BaseModel):
    badges: list[BadgeRead]
    # The pinned badges' keys, in the order they are shown.
    pinned: list[str]


class PinnedBadge(BaseModel):
    key: str
    name: str
    kind: BadgeKind
    # Left out where the viewer may not see the profile's details.
    earned_on: date | None = None


# Firsts.


def _first_day(days: Iterable[date]) -> date | None:
    return min(days, default=None)


def trained_together_days(db: Session, user_id: str) -> list[date]:
    """The days of the account's saved workouts from sessions another member joined, in order.

    A workout counts once, however many times the account left and rejoined its session.
    """
    partner = aliased(TrainTogetherMember)
    rows = db.execute(
        select(TrainingWorkout.id, TrainingWorkout.workout_date)
        .join(TrainTogetherMember, TrainTogetherMember.workout_id == TrainingWorkout.id)
        .where(
            TrainTogetherMember.user_id == user_id,
            TrainingWorkout.is_sample.is_(False),
            exists().where(
                partner.session_id == TrainTogetherMember.session_id,
                partner.user_id != user_id,
            ),
        )
        .distinct()
    )
    return sorted(day for _, day in rows)


def history_days(history: BorderHistory, together: list[date]) -> dict[str, date]:
    """The day each first or milestone badge was earned, for the ones the history has earned."""
    on_foot = [
        (session.session_date, session.distance_km or 0)
        for session in history.cardio
        if is_on_foot(session.activity_type)
    ]
    found = {
        "first-pr": _first_day(day for day, _ in history.records),
        **{
            key: _first_day(day for day, km in on_foot if km >= distance)
            for key, distance in FIRST_DISTANCES.items()
        },
        # The day of the workout that brought the count up to the badge's number.
        **{
            key: together[count - 1] if len(together) >= count else None
            for key, count in TOGETHER_WORKOUTS.items()
        },
    }
    return {key: day for key, day in found.items() if day is not None}


# Challenges.


@dataclass
class ChallengeProgress:
    goals: list[BadgeGoal]
    note: str | None
    # The day the challenge was completed, if it was.
    done: date | None


def _km(value: float) -> str:
    return f"{value:.1f}".rstrip("0").rstrip(".")


def there_and_back(sessions: list[CardioSession]) -> ChallengeProgress:
    """A session of 3 km or more, then at least that distance in less time on a later day."""
    timed = sorted(
        (s for s in sessions if (s.distance_km or 0) > 0 and s.duration_minutes),
        key=lambda s: (s.session_date, _naive(s.created_at)),
    )
    # Any earlier session can be beaten; the latest is the one to suggest.
    target = next((s for s in reversed(timed) if s.distance_km >= THERE_AND_BACK_KM), None)
    done = _first_day(
        later.session_date
        for earlier in timed
        if earlier.distance_km >= THERE_AND_BACK_KM
        for later in timed
        if later.session_date > earlier.session_date
        and later.activity_type.casefold() == earlier.activity_type.casefold()
        and later.distance_km >= earlier.distance_km
        and later.duration_minutes < earlier.duration_minutes
    )
    if done:
        note = None
    elif target:
        note = (
            f"Target: {target.activity_type} {_km(target.distance_km)} km in under"
            f" {target.duration_minutes} min, on a later day"
        )
    else:
        note = f"Log {_km(THERE_AND_BACK_KM)} km or more to set your target"
    return ChallengeProgress([], note, done)


def long_way_up(sessions: list[CardioSession]) -> ChallengeProgress:
    """300 m of climbing and 10 km of distance, on foot, over the run."""
    climbed = distance = 0.0
    done = None
    for session in sorted(sessions, key=lambda s: s.session_date):
        if not is_on_foot(session.activity_type):
            continue
        climbed += session.effective_elevation_gain_m or 0
        distance += session.distance_km or 0
        if done is None and climbed >= LONG_WAY_UP_M and distance >= LONG_WAY_UP_KM:
            done = session.session_date
    goals = [
        BadgeGoal(label="Climb", current=round(climbed), target=LONG_WAY_UP_M, unit="m"),
        BadgeGoal(label="Distance", current=round(distance, 1), target=LONG_WAY_UP_KM, unit="km"),
    ]
    return ChallengeProgress(goals, None, done)


CHALLENGES: dict[str, Callable[[list[CardioSession]], ChallengeProgress]] = {
    "there-and-back": there_and_back,
    "long-way-up": long_way_up,
}


def run_sessions(history: BorderHistory, run: ProfileChallengeRun) -> list[CardioSession]:
    """Cardio dated inside the run and logged by the day after its last day."""
    deadline = datetime.combine(run.ends_on + timedelta(days=2), time())
    return [
        session
        for session in history.cardio
        if run.started_on <= session.session_date <= run.ends_on
        and _naive(session.created_at) < deadline
    ]


def _naive(moment: datetime) -> datetime:
    # SQLite returns naive UTC timestamps; newly flushed rows can still carry tzinfo.
    return moment if moment.tzinfo is None else moment.astimezone(UTC).replace(tzinfo=None)


def challenge_progress(history: BorderHistory, run: ProfileChallengeRun) -> ChallengeProgress:
    return CHALLENGES[run.badge_key](run_sessions(history, run))


def latest_runs(db: Session, user_id: str) -> dict[str, ProfileChallengeRun]:
    runs: dict[str, ProfileChallengeRun] = {}
    for run in db.scalars(
        select(ProfileChallengeRun)
        .where(ProfileChallengeRun.user_id == user_id)
        .order_by(ProfileChallengeRun.started_on, ProfileChallengeRun.created_at)
    ):
        runs[run.badge_key] = run
    return runs


# Reading and saving.


def earned_days(db: Session, user_ids: Iterable[str]) -> dict[str, dict[str, date]]:
    earned: dict[str, dict[str, date]] = {}
    for row in db.scalars(
        select(ProfileBadgeUnlock).where(ProfileBadgeUnlock.user_id.in_(list(user_ids)))
    ):
        if row.badge_key in BADGES_BY_KEY:
            earned.setdefault(row.user_id, {})[row.badge_key] = row.earned_on
    return earned


@dataclass
class BadgeState:
    earned: dict[str, date]
    runs: dict[str, ProfileChallengeRun]
    progress: dict[str, ChallengeProgress]
    # Workouts trained together so far.
    together: int = 0


def sync_badges(db: Session, user: User, today: date | None = None) -> BadgeState:
    """Record every badge the account has newly earned, and read its challenge runs."""
    today = today or date.today()
    history = load_border_history(db, user, today)
    earned = earned_days(db, [user.id]).get(user.id, {})
    together = trained_together_days(db, user.id)
    found = history_days(history, together)
    runs = latest_runs(db, user.id)
    progress = {
        key: challenge_progress(history, run)
        for key, run in runs.items()
        if key not in earned and key in CHALLENGES
    }
    found.update({key: result.done for key, result in progress.items() if result.done})
    new = {key: day for key, day in found.items() if key not in earned}
    if new:
        db.add_all(
            ProfileBadgeUnlock(user_id=user.id, badge_key=key, earned_on=day)
            for key, day in new.items()
        )
        db.commit()
        earned = {**earned, **new}
    return BadgeState(earned, runs, progress, len(together))


def pinned_keys(user: User, earned: dict[str, date]) -> list[str]:
    """The account's pinned badges that it still has, in order."""
    keys = user.profile_badges if isinstance(user.profile_badges, list) else []
    return [key for key in keys if key in earned][:MAX_PINNED]


def _run_read(run: ProfileChallengeRun, result: ChallengeProgress, today: date) -> ChallengeRunRead:
    active = today <= run.ends_on
    return ChallengeRunRead(
        started_on=run.started_on,
        ends_on=run.ends_on,
        status="active" if active else "ended",
        days_left=(run.ends_on - today).days + 1 if active else 0,
        goals=result.goals,
        note=result.note,
    )


def _count_progress(badge: Badge, state: BadgeState) -> BadgeGoal | None:
    """Workouts together towards a Trained Together badge that takes more than one."""
    target = TOGETHER_WORKOUTS.get(badge.key, 1)
    if target <= 1:
        return None
    return BadgeGoal(label="Together", current=state.together, target=target, unit="workouts")


def badges_for(db: Session, user: User, today: date | None = None) -> BadgesRead:
    today = today or date.today()
    state = sync_badges(db, user, today)
    pinned = pinned_keys(user, state.earned)
    reads = []
    for badge in BADGES:
        earned_on = state.earned.get(badge.key)
        run = state.runs.get(badge.key)
        result = state.progress.get(badge.key)
        reads.append(
            BadgeRead(
                key=badge.key,
                name=badge.name,
                kind=badge.kind,
                requirement=badge.requirement,
                days=badge.days,
                earned_on=earned_on,
                pinned=badge.key in pinned,
                run=_run_read(run, result, today) if run and result and not earned_on else None,
                progress=_count_progress(badge, state) if not earned_on else None,
            )
        )
    return BadgesRead(badges=reads, pinned=pinned)


def pinned_badges(
    db: Session, users: Iterable[User], dated: bool = True
) -> dict[str, list[PinnedBadge]]:
    """Each account's pinned badges, from what it has earned, for showing on profiles."""
    users = [user for user in users if user.profile_badges]
    earned = earned_days(db, (user.id for user in users)) if users else {}
    return {
        user.id: [
            PinnedBadge(
                key=key,
                name=BADGES_BY_KEY[key].name,
                kind=BADGES_BY_KEY[key].kind,
                earned_on=earned[user.id][key] if dated else None,
            )
            for key in pinned_keys(user, earned.get(user.id, {}))
        ]
        for user in users
    }


def _badge(key: str) -> Badge:
    badge = BADGES_BY_KEY.get(key)
    if badge is None:
        raise api_error(404, "badge_not_found", "That badge is not available.")
    return badge


def pin_badges(db: Session, user: User, keys: list[str]) -> BadgesRead:
    if len(keys) > MAX_PINNED:
        raise api_error(400, "too_many_badges", f"Pin up to {MAX_PINNED} badges.")
    if len(set(keys)) != len(keys):
        raise api_error(400, "badge_repeated", "Pin each badge once.")
    for key in keys:
        _badge(key)
    earned = sync_badges(db, user).earned
    if any(key not in earned for key in keys):
        raise api_error(403, "badge_locked", "Earn this badge before you pin it.")
    user.profile_badges = keys
    db.commit()
    return badges_for(db, user)


def start_challenge(db: Session, user: User, key: str, today: date | None = None) -> BadgesRead:
    today = today or date.today()
    badge = _badge(key)
    if badge.kind != "challenge" or badge.days is None:
        raise api_error(400, "not_a_challenge", "Only challenges can be started.")
    state = sync_badges(db, user, today)
    if key in state.earned:
        raise api_error(409, "badge_earned", "You have already earned this badge.")
    run = state.runs.get(key)
    if run is not None and today <= run.ends_on:
        raise api_error(409, "challenge_running", "This challenge is already running.")
    db.add(
        ProfileChallengeRun(
            user_id=user.id,
            badge_key=key,
            started_on=today,
            ends_on=today + timedelta(days=badge.days - 1),
        )
    )
    db.commit()
    return badges_for(db, user, today)


def stop_challenge(db: Session, user: User, key: str, today: date | None = None) -> BadgesRead:
    """Give up a running challenge; it can be started again from day one."""
    today = today or date.today()
    _badge(key)
    run = latest_runs(db, user.id).get(key)
    if run is None or run.ends_on < today:
        raise api_error(404, "challenge_not_running", "This challenge is not running.")
    if key in sync_badges(db, user, today).earned:
        raise api_error(409, "badge_earned", "You have already earned this badge.")
    db.delete(run)
    db.commit()
    return badges_for(db, user, today)
