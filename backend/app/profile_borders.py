"""Profile borders: frames around an account's photo, earned from its own training.

Each border is one challenge with a single number to reach. The numbers come from the account's
whole history (its best streak, its heaviest lift, its biggest cardio week), so a border stays
earned for as long as the training behind it is logged. Sample workouts never count, and
neither does anything brought in by a CSV import: borders are earned by logging in Relay. Late
logging is fine, but only two backdated entries a week (saved more than two days after their
date) count towards borders.

Strength borders have a standard for each sex. That is why an account's sex is fixed once it is
chosen: it decides which standard the account is measured against. Strength is also where the
rarest look, mythic, lives: effort alone (more minutes, more sessions) tops out lower.

Yearly event borders can only be earned while their window is open:
training logged after the window closes does not count, but a border earned in time stays earned.
"""

from __future__ import annotations

import calendar
import re
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from functools import cache
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import delete, func, or_, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from .cardio_estimates import is_on_foot
from .exercise_aliases import canonical_exercise_name
from .imported_entries import imported_ids
from .models import (
    BodyMeasurement,
    CardioSession,
    Exercise,
    ExerciseKind,
    PersonalRecord,
    PersonalRecordType,
    ProfileBorderUnlock,
    SetType,
    TrainingWorkout,
    User,
    WorkoutMovement,
    WorkoutSet,
)
from .profile_sex import Sex
from .relative_strength import BodyweightHistory
from .training_metrics import KG_TO_LB, get_setting, preferred_weight_unit, start_of_week

Rarity = Literal["common", "rare", "epic", "legendary", "mythic"]
Status = Literal["active", "upcoming", "ended"]

# Workouts that start from 4 am up to 7 am are early; from 9 pm until 4 am they are late.
EARLY_FROM, EARLY_UNTIL, LATE_FROM = time(4), time(7), time(21)
# Four Seasons counts months with at least this many training days.
DAYS_IN_A_TRAINED_MONTH = 4
# The Specialist counts workouts of at least this many exercises ("three or more").
SPECIALIST_EXERCISES = 3
# Old Rival counts a weight PR that beats a best this many days old.
OLD_RIVAL_DAYS = 90
# Clockwork's hours have to be spread over at least this many workouts.
CLOCKWORK_WORKOUTS = 500

# The barbell lifts the strength borders read, by canonical exercise name.
LIFT_NAMES = {
    "bench": {"barbell bench press"},
    "squat": {"back squat"},
    "deadlift": {"deadlift", "conventional deadlift", "sumo deadlift"},
}


@dataclass(frozen=True)
class Metric:
    """One of an account's numbers that borders are earned against; see border_stats."""

    group: str
    # The challenge, where {target} stands for the number to reach.
    requirement: str
    unit: str = ""
    # A weight is kept in kg and shown in the account's own unit.
    weight: bool = False


PERCENT_BW = "% BW"

# Pull-ups, chin-ups and dips, by canonical exercise name: Gravity Defier's bodyweight strength.
BODYWEIGHT_MOVES = {
    "pull-up": "pull-ups",
    "chin-up": "pull-ups",
    "weighted pull-up": "pull-ups",
    "weighted chin-up": "pull-ups",
    "dips": "dips",
    "dip": "dips",
    "weighted dips": "dips",
    "weighted dip": "dips",
}

METRICS = {
    "workouts": Metric("Consistency", "Log {target} workouts", "workouts"),
    "log_streak": Metric(
        "Consistency", "Log a workout, cardio or weigh-in {target} days in a row", "days"
    ),
    "monday_streak": Metric("Consistency", "Train on {target} Mondays in a row", "Mondays"),
    "week_streak": Metric(
        "Consistency", "Train 3 or more days a week for {target} weeks running", "weeks"
    ),
    "early_starts": Metric("Consistency", "Start {target} workouts before 7 am", "workouts"),
    "late_starts": Metric("Consistency", "Start {target} workouts after 9 pm", "workouts"),
    "months_trained": Metric(
        "Consistency",
        f"Train on {DAYS_IN_A_TRAINED_MONTH} or more days a month for {{target}} months in a row",
        "months",
    ),
    "same_workout": Metric(
        "Consistency",
        "Log {target} workouts with the same three or more exercises in the same order",
        "workouts",
    ),
    "tonnes": Metric("Volume", "Lift {target} tonnes in total", "t"),
    "training_hours": Metric("Volume", "Train for {target} hours in total", "hours"),
    "bench_kg": Metric("Strength", "Bench press {target}", weight=True),
    "squat_kg": Metric("Strength", "Squat {target}", weight=True),
    "deadlift_kg": Metric("Strength", "Deadlift {target}", weight=True),
    "bodyweight_reps": Metric("Bodyweight strength", ""),
    "bodyweight_added": Metric("Bodyweight strength", "", PERCENT_BW),
    "records_in_workout": Metric("Records", "Set {target} PRs in one workout", "PRs"),
    "records": Metric("Records", "Set {target} PRs", "PRs"),
    "old_rivals": Metric(
        "Records", f"Beat a weight PR that had stood for {OLD_RIVAL_DAYS} days or more", "PRs"
    ),
    "cardio_month_km": Metric("Cardio", "Run or walk {target} km in one calendar month", "km"),
    "cardio_week_minutes": Metric("Cardio", "Do {target} minutes of cardio in one week", "min"),
    "hybrid_weeks": Metric(
        "Cardio",
        "Lift on 3 days and do 90 minutes of cardio in the same week, {target} times",
        "weeks",
    ),
    "climbed_m": Metric("Cardio", "Climb {target} m of elevation in total", "m"),
    # Limited editions: days with a workout or cardio inside the border's window.
    "window_days": Metric("Limited", "Train on {target} days", "days"),
}


@dataclass(frozen=True)
class Window:
    """When a limited border can be earned: from `starts` to `ends`, both days included."""

    kind: Literal["event"]
    starts: date
    ends: date

    def status(self, today: date) -> Status:
        if today < self.starts:
            return "upcoming"
        return "ended" if today > self.ends else "active"

    def describe(self) -> str:
        start, end = self.starts, self.ends
        if (start.year, start.month) == (end.year, end.month) and start.day == 1:
            if end.day == calendar.monthrange(end.year, end.month)[1]:
                return f"in {end:%B} {end.year}"
        first = f"{start.day} {start:%b}" + (f" {start.year}" if start.year != end.year else "")
        return f"between {first} and {end.day} {end:%b} {end.year}"


@dataclass(frozen=True)
class Border:
    key: str
    name: str
    rarity: Rarity
    metric: str
    # One target for everyone, or (male, female) where the standard depends on sex.
    target: float | tuple[float, float]
    # Extra colour for the challenge, added after its requirement.
    note: str = ""
    # Tiered borders share a family; tier 1 is the first to earn.
    family: str | None = None
    tier: int | None = None
    # Set for a limited edition: the only dates whose training counts.
    window: Window | None = None
    dip_target: tuple[float, float] | None = None
    # A second number to reach as well, as (metric, target): the border needs both.
    also: tuple[str, float] | None = None

    @property
    def measure(self) -> Metric:
        return METRICS[self.metric]

    def target_for(self, sex: str | None) -> float | None:
        if not isinstance(self.target, tuple):
            return self.target
        return {"male": self.target[0], "female": self.target[1]}.get(sex or "")


# A border family's tiers share an idea and a metric; each tier is its own border to earn and
# wear, and later tiers are harder and look grander.
def tiers(
    family: str,
    metric: str,
    *steps: tuple[str, str, Rarity, float | tuple[float, float]]
    | tuple[str, str, Rarity, float | tuple[float, float], str],
) -> tuple[Border, ...]:
    """A family's borders from (key, name, rarity, target[, note]), easiest first."""
    return tuple(
        Border(
            step[0],
            step[1],
            step[2],
            metric,
            step[3],
            step[4] if len(step) > 4 else "",
            family=family,
            tier=index,
        )
        for index, step in enumerate(steps, start=1)
    )


STRENGTH_RARITIES: tuple[Rarity, ...] = ("common", "rare", "epic", "legendary", "mythic")
NUMERALS = ("I", "II", "III", "IV", "V")


# Metric, pull-up standards (men, women), and dip standards (men, women).
GRAVITY_DEFIER = (
    ("bodyweight_reps", (1, 1), (5, 3)),
    ("bodyweight_reps", (8, 3), (15, 8)),
    ("bodyweight_reps", (15, 6), (25, 15)),
    ("bodyweight_reps", (20, 10), (35, 22)),
    ("bodyweight_added", (40, 20), (60, 30)),
)


def five_tiers(
    family: str, metric: str, key: str, name: str, targets: Iterable[tuple[float, float]]
) -> tuple[Border, ...]:
    """A strength family of five tiers, from common to mythic, as (men, women) targets."""
    return tiers(
        family,
        metric,
        *(
            (f"{key}-{index}", f"{name} {NUMERALS[index - 1]}", rarity, target)
            for index, (rarity, target) in enumerate(
                zip(STRENGTH_RARITIES, targets, strict=True), start=1
            )
        ),
    )


# Lift standards in kg as (men, women). A 20 kg bar with 20 kg plates: one plate a side is
# 60 kg, two is 100 kg, three is 140 kg, four is 180 kg, five is 220 kg and so on. Tier V of a
# lift is elite, which is why it is the only route to mythic.
# In the order the app lists them: by group, then roughly by how long each takes to earn.
BORDERS: tuple[Border, ...] = (
    *tiers(
        "streak",
        "log_streak",
        ("seven-straight", "Seven Straight", "common", 7),
        ("locked-in", "Locked In", "rare", 60),
        ("hundred-days", "Hundred Days", "epic", 100),
        ("unbreakable", "Unbreakable", "epic", 600),
    ),
    *tiers(
        "workouts",
        "workouts",
        ("first-steps", "First Steps", "common", 5),
        ("regular", "Regular", "common", 50),
        ("centurion", "Centurion", "epic", 100),
        ("iron-legion", "Iron Legion", "legendary", 500),
    ),
    Border("monday-club", "Never Miss a Monday", "rare", "monday_streak", 12),
    Border("dawn-patrol", "Dawn Patrol", "rare", "early_starts", 25),
    Border("night-shift", "Night Shift", "rare", "late_starts", 25),
    Border("specialist", "The Specialist", "rare", "same_workout", 25),
    Border("iron-habit", "Iron Habit", "epic", "week_streak", 16),
    Border("four-seasons", "Four Seasons", "epic", "months_trained", 12),
    *tiers(
        "tonnes",
        "tonnes",
        ("whale-lifter", "Whale Lifter", "rare", 200, "the weight of a blue whale"),
        ("million-kilo", "Million Kilo Club", "epic", 1000, "a million kilos"),
    ),
    *tiers(
        "hours",
        "training_hours",
        ("hundred-hours", "Hundred Hours", "common", 100),
        ("time-under-tension", "Time Under Tension", "rare", 600),
        ("thousand-hours", "Thousand Hours", "epic", 1000),
    ),
    # Hours spread over many workouts: someone in short sessions keeps going until both are met.
    Border(
        "clockwork",
        "Clockwork",
        "legendary",
        "training_hours",
        1000,
        family="hours",
        tier=4,
        also=("workouts", CLOCKWORK_WORKOUTS),
    ),
    *five_tiers(
        "bench",
        "bench_kg",
        "bench-club",
        "Bench Club",
        ((40, 25), (60, 35), (100, 50), (120, 65), (140, 80)),
    ),
    *five_tiers(
        "squat",
        "squat_kg",
        "squat-club",
        "Squat Club",
        ((60, 40), (100, 60), (140, 90), (180, 120), (220, 140)),
    ),
    *five_tiers(
        "deadlift",
        "deadlift_kg",
        "deadlift-club",
        "Deadlift Club",
        ((100, 60), (140, 100), (180, 120), (220, 140), (260, 180)),
    ),
    # Bodyweight strength, on pull-ups, chin-ups and dips: reps in one set first, then weight
    # added as a share of the body weight logged nearest the set.
    *(
        Border(
            f"gravity-defier-{index}",
            f"Gravity Defier {NUMERALS[index - 1]}",
            rarity,
            metric,
            target,
            family="bodyweight",
            tier=index,
            dip_target=dip_target,
        )
        for index, (rarity, (metric, target, dip_target)) in enumerate(
            zip(STRENGTH_RARITIES, GRAVITY_DEFIER, strict=True), start=1
        )
    ),
    Border("hat-trick", "Hat-trick", "common", "records_in_workout", 3),
    Border("old-rival", "Old Rival", "rare", "old_rivals", 1),
    *tiers(
        "records",
        "records",
        ("record-breaker-1", "Record Breaker I", "common", 50),
        ("record-breaker-2", "Record Breaker II", "rare", 300),
        ("record-breaker-3", "Record Breaker III", "epic", 1200),
    ),
    Border("marathon-month", "Marathon Month", "rare", "cardio_month_km", 42.2),
    # Minutes alone are effort anyone can put in, so this family stops at epic.
    *tiers(
        "cardio-week",
        "cardio_week_minutes",
        ("cardiomaniac-1", "Cardiomaniac I", "common", 150),
        ("cardiomaniac-2", "Cardiomaniac II", "rare", 360),
        ("cardiomaniac-3", "Cardiomaniac III", "epic", 720),
    ),
    Border("hybrid", "Hybrid Athlete", "epic", "hybrid_weeks", 10),
    Border("everest", "Everest", "legendary", "climbed_m", 8849),
)

BORDERS_BY_KEY = {border.key: border for border in BORDERS}

# Single lifts, whose targets also read as plates on the bar.
PLATE_LIFTS = {"bench_kg", "squat_kg", "deadlift_kg"}


@dataclass(frozen=True)
class Event:
    """A yearly limited edition, open from the first of `first_month` to the end of `last_month`.

    Winter follows the southern hemisphere, where Relay started.
    """

    slug: str
    name: str
    rarity: Rarity
    days: int
    first_month: int
    last_month: int

    def window(self, year: int) -> Window:
        end_year = year + (self.last_month < self.first_month)
        last_day = calendar.monthrange(end_year, self.last_month)[1]
        return Window(
            "event", date(year, self.first_month, 1), date(end_year, self.last_month, last_day)
        )

    def title(self, year: int) -> str:
        if self.last_month < self.first_month:
            return f"{self.name} {year}–{str(year + 1)[-2:]}"
        return f"{self.name} {year}"


EVENTS = (
    Event("new-year", "New Year", "common", 16, 1, 1),
    Event("winter", "Winter", "common", 36, 6, 8),
    Event("halloween", "Halloween", "common", 13, 10, 10),
    Event("christmas", "Christmas", "common", 12, 12, 12),
)
EVENTS_BY_SLUG = {event.slug: event for event in EVENTS}
# Events open from Christmas 2026; earlier windows were never offered.
EVENTS_FROM = date(2026, 12, 1)
# How far ahead an event shows as coming soon.
UPCOMING_DAYS = 30
EVENT_KEY = re.compile(r"^([a-z-]+)-(\d{4})$")


def event_border(event: Event, year: int) -> Border:
    window = event.window(year)
    return Border(
        f"{event.slug}-{year}",
        event.title(year),
        event.rarity,
        "window_days",
        event.days,
        window.describe(),
        window=window,
    )


def limited_borders(today: date) -> tuple[Border, ...]:
    """Every limited border offered up to today, plus events opening within UPCOMING_DAYS."""
    events = [
        event_border(event, year)
        for year in range(EVENTS_FROM.year, today.year + 1)
        for event in EVENTS
        if EVENTS_FROM <= event.window(year).starts <= today + timedelta(days=UPCOMING_DAYS)
    ]
    return tuple(events)


def find_border(key: str | None, today: date | None = None) -> Border | None:
    """The border with this key, if the app offers it: always, or once its window is near."""
    if key is None:
        return None
    if key in BORDERS_BY_KEY:
        return BORDERS_BY_KEY[key]
    today = today or date.today()
    if (match := EVENT_KEY.match(key)) and (event := EVENTS_BY_SLUG.get(match[1])):
        year = int(match[2])
        starts = event.window(year).starts
        if EVENTS_FROM <= starts <= today + timedelta(days=UPCOMING_DAYS):
            return event_border(event, year)
    return None


class BorderProgress(BaseModel):
    current: float
    target: float
    unit: str


StreakUnit = Literal["days", "Mondays", "weeks"]


class BorderStreak(BaseModel):
    unit: StreakUnit
    current: int = 0
    current_start: date | None = None
    current_end: date | None = None
    active: bool = False
    broken_on: date | None = None
    best: int = 0
    best_start: date | None = None
    best_end: date | None = None


class BorderRead(BaseModel):
    key: str
    name: str
    group: str
    rarity: Rarity
    requirement: str
    unlocked: bool
    unlocked_on: date | None = None
    # Missing only for a strength border while the account has not set its sex.
    progress: BorderProgress | None = None
    needs_sex: bool = False
    streak: BorderStreak | None = None
    # A tiered border's family and its place in it, from 1; both are None for a single border.
    family: str | None = None
    tier: int | None = None
    # Limited editions only: an event, its window, and whether it is open.
    kind: Literal["event"] | None = None
    status: Status | None = None
    starts_on: date | None = None
    ends_on: date | None = None
    # Days left including today while open, or days until it opens while upcoming.
    days_left: int | None = None


class BordersRead(BaseModel):
    selected: str | None
    sex: Sex | None
    borders: list[BorderRead]


def worn_border(user: User) -> str | None:
    """The border shown around the account's photo, if it is still one the app knows."""
    return user.profile_border if find_border(user.profile_border) else None


def worn_border_name(user: User) -> str | None:
    border = find_border(user.profile_border)
    return border.name if border else None


def longest_run(days: Iterable[date], step: int = 1) -> int:
    """The most dates in a row that are each ``step`` days after the one before."""
    return max((length for length, _, _ in streak_runs(days, step)), default=0)


def streak_runs(days: Iterable[date], step: int) -> Iterable[tuple[int, date, date]]:
    start = end = None
    length = 0
    for day in sorted(set(days)):
        if end is None or (day - end).days != step:
            if start is not None and end is not None:
                yield length, start, end
            start = day
            length = 0
        length += 1
        end = day
    if start is not None and end is not None:
        yield length, start, end


def streak_details(
    days: Iterable[date], unit: StreakUnit, step: int, active_since: date
) -> BorderStreak:
    streak = BorderStreak(unit=unit)
    for length, start, end in streak_runs(days, step):
        streak.current = length
        streak.current_start = start
        streak.current_end = end
        if length >= streak.best:
            streak.best = length
            streak.best_start = start
            streak.best_end = end
    if streak.current_end is not None:
        streak.active = streak.current_end >= active_since
        if not streak.active:
            streak.broken_on = streak.current_end + timedelta(days=step)
    return streak


def lift_of(exercise_name: str) -> str | None:
    name = canonical_exercise_name(exercise_name).casefold()
    return next((lift for lift, names in LIFT_NAMES.items() if name in names), None)


@dataclass
class Stats:
    """An account's numbers, plus the dated activity the limited editions are counted from."""

    values: dict[str, float]
    # (day trained, when it was logged), for every workout and cardio session.
    activity: list[tuple[date, datetime]]
    streaks: dict[str, BorderStreak] = field(default_factory=dict)


def _naive_utc(moment: datetime) -> datetime:
    # SQLite returns naive UTC timestamps; newly flushed rows can still carry tzinfo.
    return moment if moment.tzinfo is None else moment.astimezone(UTC).replace(tzinfo=None)


def window_days(activity: list[tuple[date, datetime]], window: Window) -> int:
    """Days trained inside the window, logged by the day after it ends.

    The extra day lets the last day's training be logged late; anything logged after that is a
    backfill, which a closed window does not accept.
    """
    deadline = datetime.combine(window.ends + timedelta(days=2), time())
    return len(
        {
            day
            for day, logged in activity
            if window.starts <= day <= window.ends and _naive_utc(logged) < deadline
        }
    )


# An entry saved more than this many days after its date is backdated.
BACKDATE_GRACE_DAYS = 2
# Backdated entries that still count towards borders, per week they were saved in.
BACKDATES_PER_WEEK = 2


def counted_entries(
    entries: Iterable[tuple[str, date, datetime | None]], week_of: Callable[[date], date]
) -> set[str]:
    """The (key, day, saved) entries that count: saved on time, or within the weekly allowance.

    Logging late is allowed, but only a few backdated entries a week earn border progress, in
    the order they were saved. The rest stay in the account and count for nothing here.
    """
    counted: set[str] = set()
    used: dict[date, int] = defaultdict(int)
    dated: list[tuple[str, date, datetime]] = []
    for key, day, saved in entries:
        if saved is None:
            counted.add(key)
        else:
            dated.append((key, day, _naive_utc(saved)))
    for key, day, saved in sorted(dated, key=lambda entry: entry[2]):
        if (saved.date() - day).days <= BACKDATE_GRACE_DAYS:
            counted.add(key)
            continue
        week = week_of(saved.date())
        if used[week] < BACKDATES_PER_WEEK:
            used[week] += 1
            counted.add(key)
    return counted


def border_stats(db: Session, user: User, today: date | None = None) -> Stats:
    """The account's number for every border metric, from the history it logged in Relay."""
    today = today or date.today()
    return load_border_history(db, user, today).stats_on(today)


@dataclass
class BorderHistory:
    week_of: Callable[[date], date]
    workouts: list[tuple[date, time | None, int | None, datetime]]
    cardio: list[CardioSession]
    weigh_in_days: list[date]
    # (day, lift, weight, reps, Gravity Defier movement, weight added as % of body weight)
    sets: list[tuple[date, str | None, float, int, str | None, float]]
    records: list[tuple[date, int]]
    # Each workout's exercises in order, when it has enough of them for The Specialist.
    routines: list[tuple[date, tuple[str, ...]]] = field(default_factory=list)
    # Days of weight PRs that beat a best at least OLD_RIVAL_DAYS old.
    rival_days: list[date] = field(default_factory=list)

    def stats_on(self, day: date) -> Stats:
        return compute_border_stats(self, day)

    def dates(self) -> list[date]:
        return sorted(
            {day for day, *_ in self.workouts}
            | {session.session_date for session in self.cardio}
            | set(self.weigh_in_days)
        )


def load_border_history(db: Session, user: User, today: date) -> BorderHistory:
    imported_workouts, imported_measurements = imported_ids(db, user.id)
    week_start = get_setting(db, user.id, "week_start", "monday")

    def week_of(day: date) -> date:
        return start_of_week(day, week_start)

    workout_rows = [
        row
        for row in db.execute(
            select(
                TrainingWorkout.id,
                TrainingWorkout.workout_date,
                TrainingWorkout.start_time,
                TrainingWorkout.duration_minutes,
                TrainingWorkout.created_at,
            ).where(
                TrainingWorkout.user_id == user.id,
                TrainingWorkout.is_sample.is_(False),
                TrainingWorkout.workout_date <= today,
            )
        )
        if row.id not in imported_workouts
    ]
    all_cardio = db.scalars(
        select(CardioSession)
        .outerjoin(TrainingWorkout, TrainingWorkout.id == CardioSession.source_workout_id)
        .where(
            CardioSession.user_id == user.id,
            CardioSession.session_date <= today,
            or_(
                CardioSession.source_workout_id.is_(None),
                TrainingWorkout.is_sample.is_(False),
            ),
        )
    ).all()
    weigh_in_rows = [
        row
        for row in db.execute(
            select(
                BodyMeasurement.id, BodyMeasurement.measurement_date, BodyMeasurement.created_at
            ).where(
                BodyMeasurement.user_id == user.id,
                BodyMeasurement.is_sample.is_(False),
                BodyMeasurement.measurement_date <= today,
            )
        )
        if row.id not in imported_measurements
    ]
    # Workouts, cardio of its own and weigh-ins share the weekly allowance for backdated entries.
    counted = counted_entries(
        [
            *((f"w{row.id}", row.workout_date, row.created_at) for row in workout_rows),
            *(
                (f"c{session.id}", session.session_date, session.created_at)
                for session in all_cardio
                if session.source_workout_id is None
            ),
            *((f"m{row.id}", row.measurement_date, row.created_at) for row in weigh_in_rows),
        ],
        week_of,
    )
    skipped_workouts = imported_workouts | {
        row.id for row in workout_rows if f"w{row.id}" not in counted
    }
    workouts = [
        (row.workout_date, row.start_time, row.duration_minutes, row.created_at)
        for row in workout_rows
        if row.id not in skipped_workouts
    ]
    # Cardio a skipped workout created earns nothing; cardio of its own needs its own place.
    cardio = [
        session
        for session in all_cardio
        if (
            session.source_workout_id not in skipped_workouts
            if session.source_workout_id
            else f"c{session.id}" in counted
        )
    ]
    weigh_in_days = [row.measurement_date for row in weigh_in_rows if f"m{row.id}" in counted]
    # Completed working sets of strength exercises: what counts as lifting.
    sets = db.execute(
        select(
            TrainingWorkout.id,
            TrainingWorkout.workout_date,
            Exercise.name,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
            WorkoutSet.bodyweight_kg,
        )
        .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
        .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        .where(
            TrainingWorkout.user_id == user.id,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
            Exercise.kind == ExerciseKind.STRENGTH,
            WorkoutSet.completed.is_(True),
            WorkoutSet.warmup.is_(False),
            WorkoutSet.set_type != SetType.WARMUP,
            WorkoutSet.failed.is_(False),
            WorkoutSet.reps >= 1,
        )
    ).all()
    body_weights = None
    prepared_sets = []
    lift_for_name = cache(lift_of)

    @cache
    def bodyweight_move(name: str) -> str | None:
        return BODYWEIGHT_MOVES.get(canonical_exercise_name(name).casefold())

    for workout_id, day, name, weight, reps, set_body_weight in sets:
        if workout_id in skipped_workouts:
            continue
        # Assisted sets (negative weight) earn no Gravity Defier reps.
        movement = bodyweight_move(name) if weight is None or weight >= 0 else None
        added_percent = 0.0
        if movement and reps >= 5 and weight and weight > 0:
            if body_weights is None:
                body_weights = BodyweightHistory(db, user.id)
            # The body weight saved with the set, else the latest weigh-in by that day, as
            # relative strength reads it; the nearest later weigh-in only when there is none.
            body_weight = body_weights.on(day, set_body_weight or None) or body_weights.nearest(day)
            if body_weight:
                added_percent = weight / body_weight * 100
        prepared_sets.append(
            (day, lift_for_name(name), max(weight or 0, 0), reps, movement, added_percent)
        )

    records = db.execute(
        select(
            PersonalRecord.workout_id, TrainingWorkout.workout_date, func.count(PersonalRecord.id)
        )
        .join(TrainingWorkout, TrainingWorkout.id == PersonalRecord.workout_id)
        .where(
            PersonalRecord.user_id == user.id,
            PersonalRecord.value > 0,
            PersonalRecord.record_type.in_(
                [PersonalRecordType.WEIGHT, PersonalRecordType.REPS_AT_WEIGHT]
            ),
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
        )
        .group_by(PersonalRecord.workout_id, TrainingWorkout.workout_date)
    ).all()
    completed_movements = select(WorkoutSet.movement_id).where(WorkoutSet.completed.is_(True))
    movement_rows = db.execute(
        select(
            TrainingWorkout.id,
            TrainingWorkout.workout_date,
            WorkoutMovement.exercise_id,
            Exercise.name,
        )
        .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
        .where(
            TrainingWorkout.user_id == user.id,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
            WorkoutMovement.id.in_(completed_movements),
        )
        .order_by(TrainingWorkout.id, WorkoutMovement.order_index)
    ).all()
    weight_records = db.execute(
        select(PersonalRecord.exercise_id, PersonalRecord.workout_id, TrainingWorkout.workout_date)
        .join(TrainingWorkout, TrainingWorkout.id == PersonalRecord.workout_id)
        .where(
            PersonalRecord.user_id == user.id,
            PersonalRecord.value > 0,
            PersonalRecord.record_type == PersonalRecordType.WEIGHT,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
        )
    ).all()
    return BorderHistory(
        week_of,
        workouts,
        cardio,
        weigh_in_days,
        prepared_sets,
        [(day, count) for workout_id, day, count in records if workout_id not in skipped_workouts],
        workout_routines(movement_rows, skipped_workouts),
        old_rival_days(movement_rows, weight_records, skipped_workouts),
    )


def workout_routines(
    rows: Iterable[tuple[str, date, str, str]], skipped: set[str]
) -> list[tuple[date, tuple[str, ...]]]:
    """Each workout's exercises in order, from (workout, day, exercise id, name) rows in order.

    Only workouts long enough for The Specialist are kept.
    """
    days: dict[str, date] = {}
    names: dict[str, list[str]] = defaultdict(list)
    for workout_id, day, _, name in rows:
        if workout_id not in skipped:
            days[workout_id] = day
            names[workout_id].append(canonical_exercise_name(name).casefold())
    return [
        (days[workout_id], tuple(order))
        for workout_id, order in names.items()
        if len(order) >= SPECIALIST_EXERCISES
    ]


def old_rival_days(
    movements: Iterable[tuple[str, date, str, str]],
    records: Iterable[tuple[str, str, date]],
    skipped: set[str],
) -> list[date]:
    """Days of weight PRs that beat a best at least OLD_RIVAL_DAYS old.

    A best dates from the exercise's previous weight PR, or from the first day it was logged when
    this is its first PR. Imported and backdated workouts still set the best to beat; only the PR
    itself has to be logged in Relay.
    """
    first_logged: dict[str, date] = {}
    for _, day, exercise_id, _ in movements:
        first_logged[exercise_id] = min(day, first_logged.get(exercise_id, day))
    by_exercise: dict[str, list[tuple[date, str]]] = defaultdict(list)
    for exercise_id, workout_id, day in records:
        by_exercise[exercise_id].append((day, workout_id))
    days = []
    for exercise_id, rows in by_exercise.items():
        best_since = first_logged.get(exercise_id)
        for day, workout_id in sorted(rows):
            stood = best_since is not None and (day - best_since).days >= OLD_RIVAL_DAYS
            if stood and workout_id not in skipped:
                days.append(day)
            best_since = day
    return days


def longest_month_run(months: Iterable[tuple[int, int]]) -> int:
    """The most (year, month) pairs in a row, with no month missing between them."""
    best = run = 0
    previous = None
    for index in sorted(year * 12 + month for year, month in months):
        run = run + 1 if previous == index - 1 else 1
        best = max(best, run)
        previous = index
    return best


def compute_border_stats(history: BorderHistory, through: date) -> Stats:
    week_of = history.week_of
    workouts = [row for row in history.workouts if row[0] <= through]
    cardio = [session for session in history.cardio if session.session_date <= through]
    weigh_in_days = [day for day in history.weigh_in_days if day <= through]
    training_days = {day for day, _, _, _ in workouts}
    starts = [start for _, start, _, _ in workouts if start is not None]
    lifted_kg = 0.0
    lifting_days: set[date] = set()
    best_lift = {lift: 0.0 for lift in LIFT_NAMES}
    bodyweight_reps = {"pull-ups": 0, "dips": 0}
    bodyweight_added = {"pull-ups": 0.0, "dips": 0.0}
    for day, lift, weight, reps, movement, added_percent in history.sets:
        if day > through:
            continue
        lifting_days.add(day)
        lifted_kg += weight * reps
        if movement:
            bodyweight_reps[movement] = max(bodyweight_reps[movement], reps)
            bodyweight_added[movement] = max(bodyweight_added[movement], added_percent)
        if lift is not None:
            best_lift[lift] = max(best_lift[lift], weight)

    cardio_week_minutes: dict[date, int] = defaultdict(int)
    cardio_month_km: dict[tuple[int, int], float] = defaultdict(float)
    climbed_m = 0.0
    for session in cardio:
        day = session.session_date
        cardio_week_minutes[week_of(day)] += session.duration_minutes or 0
        # Marathon Month is distance on foot: a 42 km bike ride is a single outing.
        if is_on_foot(session.activity_type):
            cardio_month_km[(day.year, day.month)] += session.distance_km or 0
        climbed_m += session.effective_elevation_gain_m or 0

    record_counts = [count for day, count in history.records if day <= through]

    days_per_week: dict[date, int] = defaultdict(int)
    days_per_month: dict[tuple[int, int], int] = defaultdict(int)
    for day in training_days:
        days_per_week[week_of(day)] += 1
        days_per_month[(day.year, day.month)] += 1
    routines = Counter(routine for day, routine in history.routines if day <= through)
    lifting_days_per_week: dict[date, int] = defaultdict(int)
    for day in lifting_days:
        lifting_days_per_week[week_of(day)] += 1

    monday = through - timedelta(days=through.weekday())
    if through == monday:
        monday -= timedelta(weeks=1)
    streaks = {
        "log_streak": streak_details(
            [*training_days, *(session.session_date for session in cardio), *weigh_in_days],
            "days",
            1,
            through - timedelta(days=1),
        ),
        "monday_streak": streak_details(
            (day for day in training_days if day.weekday() == 0), "Mondays", 7, monday
        ),
        "week_streak": streak_details(
            (week for week, days in days_per_week.items() if days >= 3),
            "weeks",
            7,
            week_of(through) - timedelta(weeks=1),
        ),
    }
    # A run of weeks ends on the last day of its last week, or today while that week is on.
    weeks = streaks["week_streak"]
    for end in ("current_end", "best_end"):
        if (last := getattr(weeks, end)) is not None:
            setattr(weeks, end, min(last + timedelta(days=6), through))
    values = {
        "workouts": len(workouts),
        **{metric: streak.best for metric, streak in streaks.items()},
        "early_starts": sum(EARLY_FROM <= start < EARLY_UNTIL for start in starts),
        "late_starts": sum(start >= LATE_FROM or start < EARLY_FROM for start in starts),
        "months_trained": longest_month_run(
            month for month, days in days_per_month.items() if days >= DAYS_IN_A_TRAINED_MONTH
        ),
        "same_workout": max(routines.values(), default=0),
        "tonnes": lifted_kg / 1000,
        "training_hours": sum(minutes or 0 for _, _, minutes, _ in workouts) / 60,
        "bench_kg": best_lift["bench"],
        "squat_kg": best_lift["squat"],
        "deadlift_kg": best_lift["deadlift"],
        "bodyweight_reps": bodyweight_reps["pull-ups"],
        "dip_reps": bodyweight_reps["dips"],
        "bodyweight_added": bodyweight_added["pull-ups"],
        "dip_added": bodyweight_added["dips"],
        "records": sum(record_counts),
        "records_in_workout": max(record_counts, default=0),
        "old_rivals": sum(day <= through for day in history.rival_days),
        "cardio_week_minutes": max(cardio_week_minutes.values(), default=0),
        "cardio_month_km": max(cardio_month_km.values(), default=0.0),
        "climbed_m": climbed_m,
        "hybrid_weeks": sum(
            days >= 3 and cardio_week_minutes.get(week, 0) >= 90
            for week, days in lifting_days_per_week.items()
        ),
    }
    activity = [(day, created) for day, _, _, created in workouts] + [
        (session.session_date, session.created_at) for session in cardio
    ]
    return Stats(values, activity, streaks=streaks)


def value_of(border: Border, stats: Stats) -> float:
    if border.window is not None:
        return window_days(stats.activity, border.window)
    return stats.values[border.metric]


def _number(value: float, places: int = 1) -> str:
    text = f"{value:,.{places}f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def _shown(border: Border, value: float, unit: str) -> float:
    """A stored number as the account reads it: weights in its unit, to one decimal."""
    if border.measure.weight and unit == "lb":
        value *= KG_TO_LB
    return round(value, 1)


def plates(target_kg: float) -> int | None:
    """How many 20 kg plates a side load a 20 kg bar to this weight, when it is a whole number."""
    count = (target_kg - 20) / 40
    return int(count) if count >= 1 and count.is_integer() else None


def _target_text(border: Border, target: float, unit: str) -> str:
    if border.measure.weight:
        # A whole number of the account's unit: 100 kg reads as 220 lb.
        text = f"{_number(round(_shown(border, target, unit)))} {unit}"
        count = plates(target) if border.metric in PLATE_LIFTS else None
        return f"{text} · {count} plate{'s' if count > 1 else ''}" if count else text
    return _number(target)


def _requirement(border: Border, target: str) -> str:
    text = border.measure.requirement.format(target=target)
    if border.also is not None:
        # "Log 500 workouts and train for 1,000 hours in total"
        metric, also = border.also
        first = METRICS[metric].requirement.format(target=_number(also))
        text = f"{first} and {text[0].lower()}{text[1:]}"
    if not border.note:
        return text
    # A window reads as part of the sentence: "Train on 12 days in December 2026".
    return f"{text} {border.note}" if border.window else f"{text}, {border.note}"


def _pull_ups(count: float) -> str:
    return (
        f"{_number(count)} pull-up{'' if count == 1 else 's'} or chin-up{'' if count == 1 else 's'}"
    )


def _gravity_requirement(border: Border, target: float, dips: float) -> str:
    if border.metric == "bodyweight_added":
        return (
            f"Do 5 pull-ups or chin-ups with {_number(target)}% of your body weight added, "
            f"or 5 dips with {_number(dips)}%"
        )
    return f"Do {_pull_ups(target)}, or {_number(dips)} dips, in one set"


def _gravity_requirement_by_sex(border: Border) -> str:
    """Both standards in one sentence, for an account that has not set its sex."""
    assert isinstance(border.target, tuple) and border.dip_target is not None
    (men, women), (men_dips, women_dips) = border.target, border.dip_target
    if border.metric == "bodyweight_added":
        return (
            f"Do 5 pull-ups or chin-ups with {_number(men)}% of your body weight added, or 5 "
            f"dips with {_number(men_dips)}% (men), or {_number(women)}% and "
            f"{_number(women_dips)}% (women)"
        )
    return (
        f"Do {_pull_ups(men)}, or {_number(men_dips)} dips (men), or {_pull_ups(women)}, "
        f"or {_number(women_dips)} dips (women), in one set"
    )


def _gravity_progress(border: Border, stats: Stats, sex: str, target: float) -> BorderProgress:
    assert border.dip_target is not None
    weighted = border.metric == "bodyweight_added"
    dip_target = border.dip_target[sex == "female"]
    pull_ups = value_of(border, stats)
    dips = stats.values["dip_added" if weighted else "dip_reps"]
    if dips / dip_target > pull_ups / target:
        return BorderProgress(
            current=dips, target=dip_target, unit=PERCENT_BW if weighted else "dips"
        )
    return BorderProgress(
        current=pull_ups, target=target, unit=PERCENT_BW if weighted else "pull-ups"
    )


def _also_met(border: Border, stats: Stats) -> bool:
    if border.also is None:
        return True
    metric, target = border.also
    return stats.values[metric] + 1e-9 >= target


def is_unlocked(border: Border, stats: Stats, sex: str | None) -> bool:
    if not _also_met(border, stats):
        return False
    target = border.target_for(sex)
    if border.dip_target is not None and target is not None and sex is not None:
        progress = _gravity_progress(border, stats, sex, target)
        return progress.current + 1e-9 >= progress.target
    # A float sum can land a hair under a target it has reached.
    return target is not None and value_of(border, stats) + 1e-9 >= target


def _read(border: Border, stats: Stats, sex: str | None, unit: str, today: date) -> BorderRead:
    measure = border.measure
    read = BorderRead(
        key=border.key,
        name=border.name,
        group=measure.group,
        rarity=border.rarity,
        requirement="",
        unlocked=is_unlocked(border, stats, sex),
        family=border.family,
        tier=border.tier,
        streak=stats.streaks.get(border.metric),
    )
    target = border.target_for(sex)
    if border.dip_target is not None:
        assert isinstance(border.target, tuple)
        if target is None or sex is None:
            read.requirement = _gravity_requirement_by_sex(border)
            read.needs_sex = True
        else:
            read.requirement = _gravity_requirement(
                border, target, border.dip_target[sex == "female"]
            )
            read.progress = _gravity_progress(border, stats, sex, target)
            read.progress.current = round(read.progress.current, 1)
    elif target is None:
        assert isinstance(border.target, tuple)
        male, female = (_target_text(border, value, unit) for value in border.target)
        read.requirement = _requirement(border, f"{male} (men) or {female} (women)")
        read.needs_sex = True
    else:
        shown_target = _shown(border, target, unit)
        read.requirement = _requirement(border, _target_text(border, target, unit))
        progress_value = value_of(border, stats)
        if read.streak is not None and not read.unlocked:
            progress_value = read.streak.current if read.streak.active else 0
        read.progress = BorderProgress(
            current=_shown(border, progress_value, unit),
            target=round(shown_target) if measure.weight else shown_target,
            unit=unit if measure.weight else measure.unit,
        )
        # With two targets, progress follows the one that is further from done.
        if border.also is not None and not read.unlocked:
            metric, also_target = border.also
            also_value = stats.values[metric]
            if also_value / also_target < progress_value / target:
                read.progress = BorderProgress(
                    current=round(also_value, 1), target=also_target, unit=METRICS[metric].unit
                )
    if window := border.window:
        status = window.status(today)
        read.kind = window.kind
        read.status = status
        read.starts_on, read.ends_on = window.starts, window.ends
        if status == "active":
            read.days_left = (window.ends - today).days + 1
        elif status == "upcoming":
            read.days_left = (window.starts - today).days
            # Nothing counts before it opens.
            read.unlocked = False
            if read.progress:
                read.progress.current = 0
    return read


def sync_unlock_dates(
    db: Session,
    user: User,
    history: BorderHistory,
    unlocked: list[Border],
    checked_keys: set[str] | None = None,
) -> dict[str, date]:
    stored = {
        row.border_key: row.unlocked_on
        for row in db.scalars(
            select(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id == user.id)
        )
    }
    unlocked_keys = {border.key for border in unlocked}
    stale = (
        stored.keys() if checked_keys is None else stored.keys() & checked_keys
    ) - unlocked_keys
    missing = [border for border in unlocked if border.key not in stored]
    if missing:
        # Every border that can be unlocked needs logged activity; today covers the rest.
        dates = history.dates() or [date.today()]
        stats_on = cache(history.stats_on)
        for border in missing:
            low, high = 0, len(dates) - 1
            while low < high:
                middle = (low + high) // 2
                if is_unlocked(border, stats_on(dates[middle]), user.sex):
                    high = middle
                else:
                    low = middle + 1
            stored[border.key] = dates[low]
        db.execute(
            insert(ProfileBorderUnlock)
            .values(
                [
                    {
                        "user_id": user.id,
                        "border_key": border.key,
                        "unlocked_on": stored[border.key],
                    }
                    for border in missing
                ]
            )
            .on_conflict_do_nothing(index_elements=["user_id", "border_key"])
        )
        # A simultaneous request may have recorded the unlock first.
        stored.update(
            db.execute(
                select(ProfileBorderUnlock.border_key, ProfileBorderUnlock.unlocked_on).where(
                    ProfileBorderUnlock.user_id == user.id,
                    ProfileBorderUnlock.border_key.in_([border.key for border in missing]),
                )
            ).all()
        )
    if stale:
        db.execute(
            delete(ProfileBorderUnlock).where(
                ProfileBorderUnlock.user_id == user.id, ProfileBorderUnlock.border_key.in_(stale)
            )
        )
    if missing or stale:
        db.commit()
    return {key: stored[key] for key in unlocked_keys}


def borders_for(db: Session, user: User, today: date | None = None) -> BordersRead:
    """Every border to show the account, in the order the app lists them.

    First come events that are open or about to open, then the permanent
    borders. Limited editions whose window has closed are listed only where they were earned.
    """
    today = today or date.today()
    history = load_border_history(db, user, today)
    stats = history.stats_on(today)
    unit = preferred_weight_unit(db, user.id)
    events, permanent, past = [], [], []
    catalogue = (*limited_borders(today), *BORDERS)
    reads = [_read(border, stats, user.sex, unit, today) for border in catalogue]
    dates = sync_unlock_dates(
        db,
        user,
        history,
        [border for border, read in zip(catalogue, reads, strict=True) if read.unlocked],
    )
    for border, read in zip(catalogue, reads, strict=True):
        read.unlocked_on = dates.get(border.key)
        if border.window is None:
            permanent.append(read)
        elif read.status == "ended":
            if read.unlocked:
                past.append(read.model_copy(update={"group": "Past events"}))
        else:
            events.append(read.model_copy(update={"group": "Events"}))
    return BordersRead(
        selected=worn_border(user), sex=user.sex, borders=[*events, *permanent, *past]
    )


def can_wear(db: Session, user: User, key: str, today: date | None = None) -> bool:
    border = find_border(key, today)
    if border is None:
        return False
    today = today or date.today()
    if border.window and border.window.status(today) == "upcoming":
        return False
    history = load_border_history(db, user, today)
    unlocked = is_unlocked(border, history.stats_on(today), user.sex)
    sync_unlock_dates(db, user, history, [border] if unlocked else [], {key})
    return unlocked
