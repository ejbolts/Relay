"""Profile badges: dated moments, collected beside the borders.

A border is an account's standing: always open, tiered, and one is worn at a time. A badge is a
moment instead: the first PR, the first 5 km, the tenth workout with the same friend, or a timed
challenge the account chooses to start. A badge is earned or not and carries the day it was
earned. Like the border families, most badges come in three tiers (bronze, silver and gold),
each its own badge to earn. Up to four earned badges can be pinned under the account's name; a
pinned badge shows its family's best tier earned.

Badges are kept the way borders are: each read checks the stored badges against the history, so
deleting the training that earned a badge takes it away (the app warns first; see border_impact),
while one still earned keeps the day it was first earned. A challenge tier is checked against the
run that earned it, which is why a run that reached a tier can't be stopped: it runs to its end.

Badges count training the way borders do: sample and imported training never counts, and only
a few backdated entries a week do (see profile_borders.load_border_history). Like the lift
standards, the two lift badges, First Pull-up and Bodyweight Bar, read every set instead,
imported and backdated ones included (BorderHistory.lifts). A challenge counts only cardio
dated inside its run and logged by the day after the run's last day.

A friend deleting their account is not training the account deleted, so the badges for training
together stay (keep_former_buddies); nothing about the friend does.
"""

from __future__ import annotations

import json
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from math import floor
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import and_, delete, exists, or_, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session, aliased

from .cardio_estimates import is_on_foot
from .errors import api_error
from .member_day import latest_day, member_today
from .models import (
    ProfileBadgeUnlock,
    ProfileChallengeRun,
    TrainingWorkout,
    TrainTogetherInvite,
    TrainTogetherMember,
    TrainTogetherSession,
    User,
)
from .profile_borders import (
    AwardCardio,
    BorderHistory,
    body_weight_on,
    effort_seconds,
    load_border_history,
    reconcile_worn_border,
    unique_source,
    workout_sources,
)
from .training_metrics import set_setting
from .user_settings import stored_setting

# A challenge is started by the account and runs for set days; every other badge is earned
# along the way.
BadgeKind = Literal["badge", "challenge"]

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
    # Tiered badges share a family; tier 1 is the first to earn, in bronze, then silver and gold.
    family: str | None = None
    tier: int | None = None
    # (men, women) seconds where the standard depends on sex; see requirement_for.
    seconds: tuple[int, int] | None = None


# On-foot distances for the distance badges, in km.
FIRST_DISTANCES = {"first-5k": 5.0, "first-10k": 10.0, "first-half": 21.1}

# Workouts trained together that each Trained Together badge takes. Its tiers sit between the
# Gym Buddies ones, so someone who always trains with the same friend earns them one at a time.
TOGETHER_WORKOUTS = {"trained-together": 1, "trained-together-25": 25, "trained-together-150": 150}
# Workouts trained together with the same friend that each Gym Buddies badge takes.
BUDDY_WORKOUTS = {"gym-buddies-10": 10, "gym-buddies-50": 50, "gym-buddies-100": 100}
# The account's own setting for `keep_former_buddies`.
FORMER_BUDDIES_KEY = "former_gym_buddies"

# Bodyweight Bar: a bench press of this share of the account's body weight, as (men, women).
BODYWEIGHT_BAR_SHARE = (1.0, 0.7)
BODYWEIGHT_BAR_REQUIREMENTS = (
    "Bench press your own body weight",
    f"Bench press {BODYWEIGHT_BAR_SHARE[1]:g} × your body weight",
)

# One Year Strong: a workout this many days after the first, with this many logged by then.
YEAR_DAYS, YEAR_WORKOUTS = 365, 50

# There and Back: 3 km on foot in one go, by these times in seconds as (men, women). A longer
# effort counts at its average pace. Anything faster than FASTEST_KM_SECONDS a km is a mistake.
THERE_AND_BACK_KM = 3.0
THERE_AND_BACK_SECONDS = {
    "there-and-back": (21 * 60, 24 * 60),
    "there-and-back-2": (18 * 60, 20 * 60 + 30),
    "there-and-back-3": (15 * 60, 17 * 60 + 30),
}
FASTEST_KM_SECONDS = 150
# The Long Way Up: climb (m) and distance (km) on foot over the run, for each tier.
LONG_WAY_UP = {
    "long-way-up": (300, 10.0),
    "long-way-up-2": (800, 25.0),
    "long-way-up-3": (2000, 40.0),
}
CHALLENGE_DAYS = 7

NUMERALS = ("I", "II", "III")


def _clock(seconds: int) -> str:
    return f"{seconds // 60}:{seconds % 60:02d}"


BADGES: tuple[Badge, ...] = (
    *(
        Badge(
            key,
            f"There and Back {NUMERALS[tier - 1]}",
            "challenge",
            f"Run or walk 3 km in {_clock(men)} (men) or {_clock(women)} (women) or faster",
            days=CHALLENGE_DAYS,
            family="there-and-back",
            tier=tier,
            seconds=(men, women),
        )
        for tier, (key, (men, women)) in enumerate(THERE_AND_BACK_SECONDS.items(), 1)
    ),
    *(
        Badge(
            key,
            f"The Long Way Up {NUMERALS[tier - 1]}",
            "challenge",
            f"Climb {climb:,} m and cover {km:g} km on foot, over any number of walks, hikes or"
            " runs",
            days=CHALLENGE_DAYS,
            family="long-way-up",
            tier=tier,
        )
        for tier, (key, (climb, km)) in enumerate(LONG_WAY_UP.items(), 1)
    ),
    Badge("first-pr", "First PR", "badge", "Set your first personal record"),
    Badge("first-pull-up", "First Pull-up", "badge", "Do a pull-up or chin-up, with no assistance"),
    Badge(
        "bodyweight-bar",
        "Bodyweight Bar",
        "badge",
        f"Bench press your own body weight (men) or {BODYWEIGHT_BAR_SHARE[1]:g} × your body weight"
        " (women)",
    ),
    *(
        Badge(
            key,
            name,
            "badge",
            f"Run or walk {FIRST_DISTANCES[key]:g} km in one session",
            family="distance",
            tier=tier,
        )
        for tier, (key, name) in enumerate(
            {
                "first-5k": "First 5 km",
                "first-10k": "First 10 km",
                "first-half": "First Half Marathon",
            }.items(),
            1,
        )
    ),
    *(
        Badge(
            key,
            "Trained Together" if count == 1 else f"Trained Together ×{count}",
            "badge",
            "Save a workout you trained together with a friend"
            if count == 1
            else f"Save {count} workouts you trained together with a friend",
            family="trained-together",
            tier=tier,
        )
        for tier, (key, count) in enumerate(TOGETHER_WORKOUTS.items(), 1)
    ),
    *(
        Badge(
            key,
            f"Gym Buddies ×{count}",
            "badge",
            f"Save {count} workouts you trained together with the same friend",
            family="gym-buddies",
            tier=tier,
        )
        for tier, (key, count) in enumerate(BUDDY_WORKOUTS.items(), 1)
    ),
    Badge(
        "one-year-strong",
        "One Year Strong",
        "badge",
        "Log a workout a year or more after your first, with 50 workouts logged",
    ),
)
BADGES_BY_KEY = {badge.key: badge for badge in BADGES}


def _families() -> dict[str, list[Badge]]:
    families: dict[str, list[Badge]] = defaultdict(list)
    for badge in BADGES:
        if badge.family:
            families[badge.family].append(badge)
    return dict(families)


# Each family's badges, easiest first.
FAMILIES = _families()
# A challenge's tiers share one run, kept under the family's name.
CHALLENGE_FAMILIES = {
    family: tiers for family, tiers in FAMILIES.items() if tiers[0].kind == "challenge"
}


def family_of(badge: Badge) -> list[Badge]:
    return FAMILIES[badge.family] if badge.family else [badge]


def requirement_for(badge: Badge, sex: str | None) -> str:
    """The badge's requirement at the account's standard, or both standards when it has none."""
    if sex not in ("male", "female"):
        return badge.requirement
    if badge.key == "bodyweight-bar":
        return BODYWEIGHT_BAR_REQUIREMENTS[sex == "female"]
    if badge.seconds is None:
        return badge.requirement
    return f"Run or walk 3 km in {_clock(badge.seconds[sex == 'female'])} or faster"


def target_seconds(badge: Badge, sex: str | None) -> int:
    """A timed badge's target: the women's for a woman, else the men's, which never makes it
    easier for an account that hasn't said."""
    assert badge.seconds is not None
    return badge.seconds[sex == "female"]


class BadgeGoal(BaseModel):
    label: str
    current: float
    target: float
    unit: str = ""
    # "time" for seconds, where less is better; amounts otherwise.
    kind: Literal["time"] | None = None


class ChallengeRunRead(BaseModel):
    started_on: date
    ends_on: date
    status: Literal["active", "ended"]
    # Including today while the run is on; 0 once it has ended.
    days_left: int
    # Tiers this run has reached; a run that reached one can't be stopped.
    tiers_reached: int = 0
    goals: list[BadgeGoal] = []
    # What to do next, when goals alone don't say it.
    note: str | None = None


class BadgeRead(BaseModel):
    key: str
    name: str
    kind: BadgeKind
    requirement: str
    days: int | None = None
    family: str | None = None
    tier: int | None = None
    earned_on: date | None = None
    # The counted workout saved last on the day it was earned, when there was one.
    earned_workout_id: str | None = None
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
    requirement: str | None = None
    family: str | None = None
    tier: int | None = None
    # Left out where the viewer may not see the profile's details.
    earned_on: date | None = None


# Badges earned along the way.


def _first_day(days: Iterable[date]) -> date | None:
    return min(days, default=None)


@dataclass
class Together:
    """The account's saved workouts from Train Together sessions another member joined."""

    # Each workout's day, in order.
    days: list[date] = field(default_factory=list)
    # The same, for each friend who was a member of the workout's session: by id, or by number for
    # one whose account is gone (see `keep_former_buddies`).
    with_friend: dict[str | int, list[date]] = field(default_factory=dict)

    def most_with_one_friend(self) -> int:
        return max(map(len, self.with_friend.values()), default=0)


def trained_together(db: Session, user_id: str, eligible: set[str] | None = None) -> Together:
    """The account's saved workouts trained together, overall and with each friend.

    A workout counts once overall and once for each friend, however many times either of them
    left and rejoined its session. Use the same eligibility as other awards. Friends whose
    accounts are gone still count: see `keep_former_buddies`.
    """
    partner = aliased(TrainTogetherMember)
    # A friend who made the session, or used a code for it, and has since deleted their account.
    friend_gone = or_(
        TrainTogetherSession.created_by.is_(None),
        exists().where(
            TrainTogetherInvite.session_id == TrainTogetherSession.id,
            TrainTogetherInvite.used_at.is_not(None),
            TrainTogetherInvite.used_by.is_(None),
        ),
    )
    query = (
        select(TrainingWorkout.id, TrainingWorkout.workout_date, partner.user_id, friend_gone)
        .join(TrainTogetherMember, TrainTogetherMember.workout_id == TrainingWorkout.id)
        .join(TrainTogetherSession, TrainTogetherSession.id == TrainTogetherMember.session_id)
        .outerjoin(
            partner,
            and_(partner.session_id == TrainTogetherSession.id, partner.user_id != user_id),
        )
        .where(TrainTogetherMember.user_id == user_id, TrainingWorkout.is_sample.is_(False))
        .distinct()
    )
    if eligible is None:
        user = db.get(User, user_id)
        if not user:
            return Together()
        eligible = {
            wid for _, _, wid in load_border_history(db, user, member_today()).counted_workouts
        }
    former: dict[str, list[int]] = defaultdict(list)
    for number, shared in enumerate(former_buddies(db, user_id)):
        for workout_id in shared:
            former[workout_id].append(number)
    workouts: dict[str, date] = {}
    with_friend: dict[str | int, dict[str, date]] = defaultdict(dict)
    for workout_id, day, friend, gone in db.execute(query):
        friends = [*former.get(workout_id, ()), *([friend] if friend else ())]
        if workout_id not in eligible or not (friends or gone):
            continue
        workouts[workout_id] = day
        for one in friends:
            with_friend[one][workout_id] = day
    return Together(
        sorted(workouts.values()),
        {friend: sorted(days.values()) for friend, days in with_friend.items()},
    )


def former_buddies(db: Session, user_id: str) -> list[list[str]]:
    """For each friend who has since deleted their account, the account's own workouts from the
    sessions the two shared."""
    stored = stored_setting(db, user_id, FORMER_BUDDIES_KEY)
    return json.loads(stored) if stored else []


def keep_former_buddies(db: Session, user_id: str) -> None:
    """Before an account is deleted: let everyone it trained with keep the badges that came of it.

    Badges are worked out from the training they stand for, and the deleted account's side of it
    goes. What stays is on the friend's own account and names only their own workouts: these were
    all with the same friend. Not with whom. They count as a living friend's do, so deleting one
    still lowers the count. No commit.
    """
    mine, theirs = aliased(TrainTogetherMember), aliased(TrainTogetherMember)
    shared: dict[str, set[str]] = defaultdict(set)
    for friend, workout_id in db.execute(
        select(theirs.user_id, theirs.workout_id)
        .join(mine, mine.session_id == theirs.session_id)
        .where(mine.user_id == user_id, theirs.user_id != user_id, theirs.workout_id.is_not(None))
        .distinct()
    ):
        shared[friend].add(workout_id)
    for friend, workouts in shared.items():
        kept = [*former_buddies(db, friend), sorted(workouts)]
        set_setting(db, friend, FORMER_BUDDIES_KEY, json.dumps(kept))


def bodyweight_bench_days(history: BorderHistory, sex: str | None = None) -> list[date]:
    """Days of bench press sets at or above the account's body weight that day, or 0.7 of it for
    a woman. An account that hasn't said is held to the men's standard. These are lift sets, so
    imported and backdated ones count.

    Body weight is read as Pound for Pound reads it (see profile_borders.body_weight_on): a
    weight recorded on that day's sets, else the latest weigh-in up to 30 days before. A day
    with neither counts for nothing.
    """
    share = BODYWEIGHT_BAR_SHARE[sex == "female"]
    return sorted(
        best.day
        for best in history.lifts
        if best.lift == "bench"
        and (body := body_weight_on(history, best.day))
        and best.kg + 1e-9 >= body * share
    )


def one_year_strong_day(workout_days: Iterable[date]) -> date | None:
    """The first workout day a year or more after the first, with YEAR_WORKOUTS logged by then."""
    days = sorted(workout_days)
    return next(
        (
            day
            for count, day in enumerate(days, 1)
            if count >= YEAR_WORKOUTS and day >= days[0] + timedelta(days=YEAR_DAYS)
        ),
        None,
    )


def history_days(
    history: BorderHistory, together: Together, bodyweight_bench: Iterable[date] = ()
) -> dict[str, date]:
    """The day each badge other than a challenge was earned, for the ones the history has."""
    on_foot = [
        (session.session_date, session.distance_km or 0)
        for session in history.cardio
        if is_on_foot(session.activity_type)
    ]
    found = {
        "first-pr": _first_day(day for day, _ in history.pr_sources),
        # Assisted sets carry no movement.
        "first-pull-up": _first_day(
            best.day for best in history.lifts if best.movement == "pull-ups"
        ),
        "bodyweight-bar": _first_day(bodyweight_bench),
        **{
            key: _first_day(day for day, km in on_foot if km >= distance)
            for key, distance in FIRST_DISTANCES.items()
        },
        # The day of the workout that brought the count up to the badge's number.
        **{
            key: together.days[count - 1] if len(together.days) >= count else None
            for key, count in TOGETHER_WORKOUTS.items()
        },
        # The same with one friend: whichever friend's count got there first.
        **{
            key: _first_day(
                days[count - 1] for days in together.with_friend.values() if len(days) >= count
            )
            for key, count in BUDDY_WORKOUTS.items()
        },
        "one-year-strong": one_year_strong_day(day for day, *_ in history.workouts),
    }
    return {key: day for key, day in found.items() if day is not None}


# Challenges.


@dataclass
class ChallengeProgress:
    goals: list[BadgeGoal]
    note: str | None
    # The day the challenge tier was completed, if it was.
    done: date | None


def _deadline(run: ProfileChallengeRun) -> datetime:
    # Training dated inside the run counts when it was logged by the day after the run's last.
    return datetime.combine(run.ends_on + timedelta(days=2), time())


def there_and_back(
    history: BorderHistory, run: ProfileChallengeRun, tiers: list[Badge], sex: str | None
) -> dict[str, ChallengeProgress]:
    """3 km on foot in one go inside the run, by each tier's time; a longer effort counts at its
    average pace."""
    deadline = _deadline(run)
    times = [
        (day, effort_seconds(seconds, km, THERE_AND_BACK_KM))
        for day, seconds, km, saved in history.efforts
        if run.started_on <= day <= run.ends_on and _naive(saved) < deadline
    ]
    times = [(day, s) for day, s in times if s >= FASTEST_KM_SECONDS * THERE_AND_BACK_KM]
    best = min((s for _, s in times), default=None)
    progress = {}
    for badge in tiers:
        target = target_seconds(badge, sex)
        goals = (
            [BadgeGoal(label="Best 3 km", current=best, target=target, kind="time")]
            if best is not None
            else []
        )
        progress[badge.key] = ChallengeProgress(
            goals, None, _first_day(day for day, s in times if s <= target)
        )
    return progress


def long_way_up(
    history: BorderHistory, run: ProfileChallengeRun, tiers: list[Badge], sex: str | None
) -> dict[str, ChallengeProgress]:
    """Each tier's climb and distance, on foot, over the run."""
    climbed = distance = 0.0
    totals: list[tuple[date, float, float]] = []
    for session in sorted(run_sessions(history, run), key=lambda s: s.session_date):
        if is_on_foot(session.activity_type):
            climbed += session.effective_elevation_gain_m or 0
            distance += session.distance_km or 0
            totals.append((session.session_date, climbed, distance))
    progress = {}
    for badge in tiers:
        climb_target, km_target = LONG_WAY_UP[badge.key]
        goals = [
            BadgeGoal(label="Climb", current=floor(climbed + 1e-9), target=climb_target, unit="m"),
            BadgeGoal(
                label="Distance",
                current=floor(distance * 10 + 1e-9) / 10,
                target=km_target,
                unit="km",
            ),
        ]
        done = next(
            (
                day
                for day, up, far in totals
                if up + 1e-9 >= climb_target and far + 1e-9 >= km_target
            ),
            None,
        )
        progress[badge.key] = ChallengeProgress(goals, None, done)
    return progress


ChallengeRule = Callable[
    [BorderHistory, ProfileChallengeRun, list[Badge], str | None], dict[str, ChallengeProgress]
]
CHALLENGES: dict[str, ChallengeRule] = {
    "there-and-back": there_and_back,
    "long-way-up": long_way_up,
}


def run_sessions(history: BorderHistory, run: ProfileChallengeRun) -> list[AwardCardio]:
    """Cardio dated inside the run and logged by the day after its last day."""
    deadline = _deadline(run)
    return [
        session
        for session in history.cardio
        if run.started_on <= session.session_date <= run.ends_on
        and _naive(session.created_at) < deadline
    ]


def _naive(moment: datetime) -> datetime:
    # SQLite returns naive UTC timestamps; newly flushed rows can still carry tzinfo.
    return moment if moment.tzinfo is None else moment.astimezone(UTC).replace(tzinfo=None)


def challenge_progress(
    history: BorderHistory, run: ProfileChallengeRun, sex: str | None
) -> dict[str, ChallengeProgress]:
    """Each of the run's challenge tiers, by key."""
    return CHALLENGES[run.badge_key](history, run, CHALLENGE_FAMILIES[run.badge_key], sex)


def challenge_runs(db: Session, user_id: str) -> dict[str, list[ProfileChallengeRun]]:
    """Every run of each challenge, oldest first, by family."""
    runs: dict[str, list[ProfileChallengeRun]] = defaultdict(list)
    for run in db.scalars(
        select(ProfileChallengeRun)
        .where(ProfileChallengeRun.user_id == user_id)
        .order_by(ProfileChallengeRun.started_on, ProfileChallengeRun.created_at)
    ):
        runs[run.badge_key].append(run)
    return runs


def latest_runs(db: Session, user_id: str) -> dict[str, ProfileChallengeRun]:
    """Each challenge's latest run, by family."""
    return {family: runs[-1] for family, runs in challenge_runs(db, user_id).items()}


@dataclass
class FoundBadges:
    """Every badge the history earns, with the challenge runs it read."""

    # The day each badge was first earned.
    days: dict[str, date]
    together: Together
    # Each challenge's latest run, its tiers' progress, and how many tiers it has reached.
    runs: dict[str, ProfileChallengeRun]
    progress: dict[str, ChallengeProgress]
    reached: dict[str, int]


def found_badges(
    db: Session, user: User, history: BorderHistory, without: str | None = None
) -> FoundBadges:
    """Every badge the account's history earns: the badges along the way from the history, and
    each challenge tier from whichever of its runs reached it first.

    `history` and `without` read it as if a workout were deleted (see border_impact).
    """
    together = trained_together(
        db, user.id, {wid for _, _, wid in history.counted_workouts if wid != without}
    )
    days = history_days(history, together, bodyweight_bench_days(history, user.sex))
    runs: dict[str, ProfileChallengeRun] = {}
    progress: dict[str, ChallengeProgress] = {}
    reached: dict[str, int] = {}
    for family, family_runs in challenge_runs(db, user.id).items():
        if family not in CHALLENGES:
            continue
        for run in family_runs:
            results = challenge_progress(history, run, user.sex)
            for key, result in results.items():
                if result.done and (key not in days or result.done < days[key]):
                    days[key] = result.done
        # The loop ends on the latest run, which is the one shown.
        runs[family] = run
        progress.update(results)
        reached[family] = sum(1 for result in results.values() if result.done)
    return FoundBadges(days, together, runs, progress, reached)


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
    # Workouts trained together with the friend the account has trained with most.
    with_one_friend: int = 0
    # Tiers each challenge's latest run has reached, by family.
    reached: dict[str, int] = field(default_factory=dict)


def reconcile_profile_awards(db: Session, user: User) -> None:
    """Keep public awards current in the same transaction as a training edit or deletion."""
    if not user.profile_border and not user.profile_badges:
        return
    db.flush()
    today = member_today()
    history = load_border_history(db, user, today)
    reconcile_awards_with(db, user, history, today)


def reconcile_awards_with(db: Session, user: User, history: BorderHistory, today: date) -> None:
    """Keep public awards current, given the account's history to `today` after the change."""
    reconcile_worn_border(db, user, history)
    if user.profile_badges:
        sync_badges(db, user, today, history, commit=False)


def sync_badges(
    db: Session,
    user: User,
    today: date | None = None,
    history: BorderHistory | None = None,
    *,
    commit: bool = True,
) -> BadgeState:
    """Record every badge the account has newly earned, drop any its history no longer earns,
    and read its challenge runs.

    A badge still earned keeps the day it was first recorded; one lost and earned again records
    a new day (and is celebrated again). A caller that already loaded the account's history to
    `today` can pass it in.
    """
    today = today or member_today()
    history = history or load_border_history(db, user, today)
    earned = earned_days(db, [user.id]).get(user.id, {})
    found = found_badges(db, user, history)
    lost = [key for key in earned if key not in found.days]
    reached = found.reached
    if lost:
        # Another device, or a friend abroad, can be in a later day already: see still_earned.
        later = found_badges(db, user, load_border_history(db, user, latest_day()))
        lost = [key for key in lost if key not in later.days]
        reached = later.reached
    if lost:
        db.execute(
            delete(ProfileBadgeUnlock).where(
                ProfileBadgeUnlock.user_id == user.id, ProfileBadgeUnlock.badge_key.in_(lost)
            )
        )
    new = {key: day for key, day in found.days.items() if key not in earned}
    if new:
        # Two devices can read at once; the first to record a badge keeps its row.
        db.execute(
            insert(ProfileBadgeUnlock)
            .values(
                [
                    {"user_id": user.id, "badge_key": key, "earned_on": day}
                    for key, day in new.items()
                ]
            )
            .on_conflict_do_nothing(index_elements=["user_id", "badge_key"])
        )
    if lost or new:
        if commit:
            db.commit()
        earned = earned_days(db, [user.id]).get(user.id, {})
    return BadgeState(
        earned,
        found.runs,
        {key: result for key, result in found.progress.items() if key not in earned},
        len(found.together.days),
        found.together.most_with_one_friend(),
        reached,
    )


def shown_tier(key: str, earned: dict[str, date]) -> str:
    """The best tier earned in the badge's family; a badge without one stands for itself."""
    family = family_of(BADGES_BY_KEY[key])
    return next((badge.key for badge in reversed(family) if badge.key in earned), key)


def pinned_keys(user: User, earned: dict[str, date]) -> list[str]:
    """The account's pinned badges that it still has, in order, each as its family's best tier
    earned (a pinned tier I shows as tier II once that is earned)."""
    keys = user.profile_badges if isinstance(user.profile_badges, list) else []
    shown: list[str] = []
    for key in keys:
        if key in earned and key in BADGES_BY_KEY and (top := shown_tier(key, earned)) not in shown:
            shown.append(top)
    return shown[:MAX_PINNED]


def _run_read(
    run: ProfileChallengeRun, result: ChallengeProgress, today: date, reached: int
) -> ChallengeRunRead:
    active = today <= run.ends_on
    return ChallengeRunRead(
        started_on=run.started_on,
        ends_on=run.ends_on,
        status="active" if active else "ended",
        days_left=(run.ends_on - today).days + 1 if active else 0,
        tiers_reached=reached,
        goals=result.goals,
        note=result.note,
    )


def _badge_progress(badge: Badge, state: BadgeState, longest_km: float) -> BadgeGoal | None:
    if badge.key in FIRST_DISTANCES:
        return BadgeGoal(
            label="Best session", current=longest_km, target=FIRST_DISTANCES[badge.key], unit="km"
        )
    if badge.key in BUDDY_WORKOUTS:
        target = BUDDY_WORKOUTS[badge.key]
        return BadgeGoal(
            label="Same friend", current=state.with_one_friend, target=target, unit="workouts"
        )
    target = TOGETHER_WORKOUTS.get(badge.key)
    if target is None:
        return None
    return BadgeGoal(label="Together", current=state.together, target=target, unit="workouts")


def badge_source(
    history: BorderHistory, sources: dict[date, list[str]], badge: Badge, day: date, sex: str | None
) -> str | None:
    if badge.key == "first-pr":
        return unique_source(wid for d, wid in history.pr_sources if d == day)
    if badge.key in FIRST_DISTANCES:
        return unique_source(
            c.source_workout_id
            for c in history.cardio
            if c.session_date == day
            and is_on_foot(c.activity_type)
            and (c.distance_km or 0) >= FIRST_DISTANCES[badge.key]
        )
    if badge.key in ("first-pull-up", "bodyweight-bar"):
        body = body_weight_on(history, day)
        return unique_source(
            best.workout_id
            for best in history.lifts
            if best.day == day
            and (
                best.movement == "pull-ups"
                if badge.key == "first-pull-up"
                else best.lift == "bench"
                and body
                and best.kg + 1e-9 >= body * BODYWEIGHT_BAR_SHARE[sex == "female"]
            )
        )
    if badge.kind == "challenge":
        return unique_source(
            c.source_workout_id
            for c in history.cardio
            if c.session_date == day and is_on_foot(c.activity_type)
        )
    return unique_source(sources.get(day, []))


def badges_for(
    db: Session, user: User, today: date | None = None, history: BorderHistory | None = None
) -> BadgesRead:
    """Every badge, for the account's collection. A caller that already loaded the account's
    history to `today` can pass it in."""
    today = today or member_today()
    history = history or load_border_history(db, user, today)
    state = sync_badges(db, user, today, history)
    sources = workout_sources(history)
    pinned = pinned_keys(user, state.earned)
    longest_km = max(
        (
            session.distance_km or 0
            for session in history.cardio
            if is_on_foot(session.activity_type)
        ),
        default=0,
    )
    reads = []
    for badge in BADGES:
        earned_on = state.earned.get(badge.key)
        run = state.runs.get(badge.family or badge.key)
        result = state.progress.get(badge.key)
        reads.append(
            BadgeRead(
                key=badge.key,
                name=badge.name,
                kind=badge.kind,
                requirement=requirement_for(badge, user.sex),
                days=badge.days,
                family=badge.family,
                tier=badge.tier,
                earned_on=earned_on,
                earned_workout_id=badge_source(history, sources, badge, earned_on, user.sex)
                if earned_on
                else None,
                pinned=badge.key in pinned,
                run=_run_read(run, result, today, state.reached.get(run.badge_key, 0))
                if run and result and not earned_on
                else None,
                progress=_badge_progress(badge, state, longest_km) if not earned_on else None,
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
                requirement=requirement_for(BADGES_BY_KEY[key], user.sex),
                family=BADGES_BY_KEY[key].family,
                tier=BADGES_BY_KEY[key].tier,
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
    today = today or member_today()
    badge = _badge(key)
    if badge.kind != "challenge" or badge.days is None:
        raise api_error(400, "not_a_challenge", "Only challenges can be started.")
    # One run counts towards every tier of the challenge.
    family = badge.family or badge.key
    state = sync_badges(db, user, today)
    if all(tier.key in state.earned for tier in family_of(badge)):
        raise api_error(409, "badge_earned", "You have already earned every tier of this badge.")
    run = state.runs.get(family)
    if run is not None and today <= run.ends_on:
        raise api_error(409, "challenge_running", "This challenge is already running.")
    db.add(
        ProfileChallengeRun(
            user_id=user.id,
            badge_key=family,
            started_on=today,
            ends_on=today + timedelta(days=badge.days - 1),
        )
    )
    db.commit()
    return badges_for(db, user, today)


def stop_challenge(db: Session, user: User, key: str, today: date | None = None) -> BadgesRead:
    """Give up a running challenge; it can be started again from day one. A run that has
    reached a tier runs to its end instead, as the tier is checked against it."""
    today = today or member_today()
    badge = _badge(key)
    run = latest_runs(db, user.id).get(badge.family or badge.key)
    if run is None or run.ends_on < today:
        raise api_error(404, "challenge_not_running", "This challenge is not running.")
    # A tier reached on another device's later day counts too (see member_day).
    history = load_border_history(db, user, max(today, latest_day()))
    if any(result.done for result in challenge_progress(history, run, user.sex).values()):
        raise api_error(
            409, "challenge_tier_reached", "This run has reached a tier, so it runs to its end."
        )
    earned = sync_badges(db, user, today).earned
    if all(tier.key in earned for tier in family_of(badge)):
        raise api_error(409, "badge_earned", "You have already earned every tier of this badge.")
    db.delete(run)
    db.commit()
    return badges_for(db, user, today)
