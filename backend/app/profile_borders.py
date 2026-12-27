"""Profile borders: frames around an account's photo, earned from its own training.

Each border is one challenge with a single number to reach. The numbers come from the account's
whole history (its best streak, its heaviest lift, its biggest cardio week), so a border stays
earned for as long as the training behind it is logged. Sample workouts never count. Borders
are earned by logging in Relay: nothing brought in by a CSV import counts, and while late logging
is fine, only two backdated entries a week (saved more than two days after their date) count.

The lift standards and training-hours borders are the exceptions: a lift is as heavy and a
session is as long whenever and however it was logged, so every non-sample workout counts towards
them, imported or backdated. They are the Bench, Squat, Deadlift and Press Clubs, Pound for Pound
(with the body weight recorded on those sets), Gravity Defier (see BorderHistory.lifts), and
On the Clock, Hundred Hours, Clockwork and Thousand Hours (see BorderHistory.workout_durations).
Everything else they feed (tonnes, lifting days, workout counts, regions trained) still counts
only training logged in Relay.

Strength and speed borders have a standard for each sex. That is why an account's sex is fixed
once it is chosen: it decides which standard the account is measured against. Ability, lifting
strength and 5 km speed, is also where the rarest look, mythic, lives: effort alone (more
minutes, more sessions, more kilometres) tops out lower.

Yearly event borders can only be earned while their window is open:
training logged after the window closes does not count, but a border earned in time stays earned.
"""

from __future__ import annotations

import calendar
import re
from bisect import bisect_right
from collections import Counter, defaultdict, deque
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from functools import cache
from math import ceil, floor
from typing import Literal, NamedTuple

from pydantic import BaseModel
from sqlalchemy import case, delete, exists, func, or_, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session, selectinload

from .cardio_estimates import is_on_foot
from .exercise_aliases import canonical_exercise_name
from .former_records import former_records
from .imported_entries import imported_ids
from .member_day import latest_day, member_today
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
from .runs import MONTHS_OFF, NONE_OFF, WEEKS_OFF, TimeOff, run_lengths
from .training_metrics import (
    KG_TO_LB,
    get_setting,
    muscle_credits,
    preferred_weight_unit,
    start_of_week,
)
from .training_time import is_cardio_only_workout

Rarity = Literal["common", "rare", "epic", "legendary", "mythic"]
Status = Literal["active", "upcoming", "ended"]

# Workouts that start from 4 am up to 7 am are early; from 9 pm until 4 am they are late.
EARLY_FROM, EARLY_UNTIL, LATE_FROM = time(4), time(7), time(21)
# The seasons family counts months with at least this many training days.
DAYS_IN_A_TRAINED_MONTH = 4
# Said of "Log 50 workouts" where a cardio-only session is one of them, so the count does not seem
# to contradict the number of "Workouts" beside it. The progress says "48 / 50 incl. cardio", which
# fits on one line of a phone and doesn't read as a sum of workouts and cardio sessions.
INCL_CARDIO, CARDIO_INCLUDED = "incl. cardio", ", cardio included"
# The Specialist counts workouts of at least this many exercises ("three or more").
SPECIALIST_EXERCISES = 3
# Old Rival counts a PR that beats a best this many days old.
OLD_RIVAL_DAYS = 90
# The strength PRs the record borders count: a better estimated 1RM for the account's body
# weight, or a better estimated 1RM alone when no body weight is known (see training_metrics).
STRENGTH_RECORDS = (PersonalRecordType.RELATIVE_STRENGTH, PersonalRecordType.ESTIMATED_1RM)
# Training days a week that keep each weekly streak going: Iron Habit's and Iron Legion's.
WEEK_STREAK_DAYS = {"week_streak": 4, "legion_weeks": 5}
# A Hybrid Athlete week: lifting on this many days and this many minutes of cardio.
HYBRID_LIFTING_DAYS, HYBRID_CARDIO_MINUTES = 3, 150
# Pound for Pound adds the best bench, squat and deadlift from this many days, and divides by a
# body weight from a weigh-in this many days old at most (or the set's own).
TOTAL_DAYS, BODY_WEIGHT_DAYS = 90, 30
# Everest and Seven Summits count climbing on foot inside a window of this many days. Seven
# Summits' window is at most four of Everest's: any 180 days holding its 43,313 m then have a
# 45-day stretch with a quarter of that, more than Everest's 8,849 m, so it can't be earned
# without Everest.
CLIMB_WINDOWS = {"climb_45_m": (45, "45 days"), "climb_180_m": (180, "180 days")}
# Seven Strong, Locked In and Hundred Days count the days logged inside a window of this many
# days, so rest days, illness and travel never undo them.
LOG_WINDOWS = {
    "logged_21_days": (21, "three weeks"),
    "logged_90_days": (90, "90 days"),
    "logged_200_days": (200, "200 days"),
}
# 5K Pace reads runs this long or longer, at their average pace. Anything faster than this
# many seconds for 5 km beats the world record, so it is a logging mistake.
PACE_KM, FASTEST_5K_SECONDS = 5.0, 12 * 60 + 30
# The shortest on-foot effort kept for timing: There and Back's 3 km (see profile_badges).
EFFORT_KM = 3.0

# The barbell lifts the strength borders read, by standard exercise name. Other names for these
# exercises, such as Military Press, belong in exercise_aliases, which every lift check reads.
LIFT_NAMES = {
    "bench": {"barbell bench press"},
    "squat": {"back squat"},
    "deadlift": {"deadlift", "sumo deadlift"},
    "press": {"overhead press"},
}
# The lifts Pound for Pound adds up.
TOTAL_LIFTS = ("bench", "squat", "deadlift")

# Balanced Build's five regions, by the muscles an exercise fully trains (its own muscle field
# for a custom exercise without detailed credits, so the plain names people type count too). A
# muscle can belong to two regions.
REGIONS = {
    "chest": {
        "chest",
        "pectorals",
        "pectoral",
        "pecs",
        "pec",
        "upper pectorals",
        "chest / triceps",
    },
    "back": {
        "back",
        "lats",
        "lat",
        "mid / upper back",
        "upper back",
        "lower back",
        "upper traps",
        "traps",
        "trap",
        "rhomboids",
        "spinal erectors",
        "posterior chain",
    },
    "legs": {
        "legs",
        "leg",
        "quadriceps",
        "quads",
        "quad",
        "hamstrings",
        "hamstring",
        "glutes",
        "glute",
        "calves",
        "calf",
        "adductors",
        "abductors",
        "posterior chain",
    },
    "shoulders": {
        "shoulders",
        "shoulder",
        "delts",
        "delt",
        "deltoids",
        "front delts",
        "side delts",
        "rear deltoids",
        "rear delts",
    },
    "arms": {
        "arms",
        "arm",
        "biceps",
        "bicep",
        "triceps",
        "tricep",
        "forearms",
        "forearm",
        "chest / triceps",
    },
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
    # A time is kept in seconds, shown as minutes and seconds, and less is better.
    time: bool = False
    # Decimal places the target and progress are shown to.
    places: int = 1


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
    **{
        metric: Metric(
            "Consistency",
            f"Log a workout, cardio or weigh-in on {{target}} days within any {span}",
            "days",
        )
        for metric, (_, span) in LOG_WINDOWS.items()
    },
    "monday_streak": Metric(
        "Consistency",
        "Train on {target} Mondays. "
        "Once you start, you can miss up to two of the seven before each one.",
        "Mondays",
    ),
    **{
        metric: Metric(
            "Consistency",
            f"Work out {days} or more days a week for {{target}} weeks. "
            "Once you start, up to two of the seven before each one can be lighter.",
            "weeks",
        )
        for metric, days in WEEK_STREAK_DAYS.items()
    },
    "early_starts": Metric("Consistency", "Start {target} workouts before 7 am", "workouts"),
    "late_starts": Metric("Consistency", "Start {target} workouts after 9 pm", "workouts"),
    "months_trained": Metric(
        "Consistency",
        f"Train on {DAYS_IN_A_TRAINED_MONTH} or more days a month for {{target}} months. "
        "Once you start, you can miss up to two of the eleven before each one.",
        "months",
    ),
    "months_in_all": Metric(
        "Consistency",
        f"Train on {DAYS_IN_A_TRAINED_MONTH} or more days a month for {{target}} months. "
        "Breaks never set it back.",
        "months",
    ),
    "same_workout": Metric(
        "Consistency",
        "Log {target} workouts with the same three or more exercises, in any order",
        "workouts",
    ),
    "balanced_weeks": Metric(
        "Consistency",
        "Train chest, back, legs, shoulders and arms in the same week, {target} times",
        "weeks",
    ),
    "tonnes": Metric("Volume", "Lift {target} tonnes in total", "t"),
    "training_hours": Metric("Volume", "Log {target} training hours", "hours"),
    "bench_kg": Metric("Strength", "Bench press {target}", weight=True),
    "squat_kg": Metric("Strength", "Squat {target}", weight=True),
    "deadlift_kg": Metric("Strength", "Deadlift {target}", weight=True),
    "press_kg": Metric("Strength", "Overhead press {target}", weight=True),
    "total_ratio": Metric(
        "Strength",
        "Bench, squat and deadlift a combined {target} × your body weight "
        f"within {TOTAL_DAYS} days",
        "× body weight",
        places=2,
    ),
    "bodyweight_reps": Metric("Bodyweight strength", ""),
    "records_in_workout": Metric(
        "Records", "Set strength PRs on {target} different exercises in one workout", "exercises"
    ),
    "records": Metric(
        "Records", "Set {target} strength PRs, counting one per exercise a workout", "PRs"
    ),
    "old_rivals": Metric(
        "Records", f"Beat a strength PR that had stood for {OLD_RIVAL_DAYS} days or more", "PRs"
    ),
    "cardio_month_km": Metric("Cardio", "Run or walk {target} km in one calendar month", "km"),
    "on_foot_km": Metric("Cardio", "Run or walk {target} km in total", "km"),
    "cardio_week_minutes": Metric("Cardio", "Do {target} minutes of cardio in one week", "min"),
    "best_5k_seconds": Metric("Cardio", "Run 5 km in {target} or faster", time=True),
    "hybrid_weeks": Metric(
        "Cardio",
        f"Lift on {HYBRID_LIFTING_DAYS} days and do {HYBRID_CARDIO_MINUTES} minutes of cardio "
        "in the same week, {target} times",
        "weeks",
    ),
    **{
        metric: Metric("Cardio", f"Climb {{target}} m on foot within {span}", "m")
        for metric, (_, span) in CLIMB_WINDOWS.items()
    },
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


# Reps in one set: pull-up or chin-up standards (men, women), then dip standards (men, women).
GRAVITY_DEFIER = (
    ((1, 1), (5, 3)),
    ((8, 3), (15, 8)),
    ((15, 6), (25, 15)),
    ((30, 18), (45, 28)),
    ((40, 25), (60, 38)),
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
    # One family on three measures: each tier has a longer window.
    Border(
        "seven-straight", "Seven Strong", "common", "logged_21_days", 7, family="streak", tier=1
    ),
    Border("locked-in", "Locked In", "rare", "logged_90_days", 30, family="streak", tier=2),
    Border("hundred-days", "Hundred Days", "epic", "logged_200_days", 100, family="streak", tier=3),
    *tiers(
        "workouts",
        "workouts",
        ("first-steps", "First Steps", "common", 5),
        ("regular", "Regular", "rare", 50),
        ("centurion", "Centurion", "rare", 100),
        ("veteran", "Veteran", "epic", 250),
        ("old-guard", "Old Guard", "epic", 500),
        ("living-legend", "Living Legend", "legendary", 1000),
    ),
    Border("monday-club", "Monday Club", "rare", "monday_streak", 12),
    Border("dawn-patrol", "Dawn Patrol", "rare", "early_starts", 25),
    Border("night-shift", "Night Shift", "rare", "late_starts", 25),
    Border("specialist", "The Specialist", "rare", "same_workout", 25),
    Border("balanced-build", "Balanced Build", "rare", "balanced_weeks", 16),
    # One family on two measures: four training days a week, then five for longer.
    Border("iron-habit", "Iron Habit", "epic", "week_streak", 16, family="iron", tier=1),
    Border("iron-legion", "Iron Legion", "legendary", "legion_weeks", 26, family="iron", tier=2),
    # One family on two measures: a year of months in a row, then every such month there is. Years
    # of training don't start again because of an operation or a baby.
    Border("four-seasons", "Four Seasons", "epic", "months_trained", 12, family="seasons", tier=1),
    Border("eight-seasons", "Eight Seasons", "epic", "months_in_all", 24, family="seasons", tier=2),
    Border(
        "twelve-seasons",
        "Twelve Seasons",
        "legendary",
        "months_in_all",
        36,
        family="seasons",
        tier=3,
    ),
    Border(
        "twenty-seasons",
        "Twenty Seasons",
        "legendary",
        "months_in_all",
        60,
        family="seasons",
        tier=4,
    ),
    *tiers(
        "tonnes",
        "tonnes",
        ("whale-lifter", "Whale Lifter", "rare", 200, "the weight of a blue whale"),
        ("million-kilo", "Million Kilo Club", "epic", 1000, "a million kilos"),
        ("moonshot", "Moonshot", "epic", 3000, "about the weight of a moon rocket"),
        ("iron-lady", "Iron Lady", "legendary", 7300, "all the iron in the Eiffel Tower"),
    ),
    *tiers(
        "hours",
        "training_hours",
        ("on-the-clock", "On the Clock", "common", 25),
        ("hundred-hours", "Hundred Hours", "rare", 100),
        ("clockwork", "Clockwork", "epic", 300),
        ("thousand-hours", "Thousand Hours", "legendary", 1000),
    ),
    *five_tiers(
        "bench",
        "bench_kg",
        "bench-club",
        "Bench Club",
        ((40, 20), (60, 30), (100, 50), (130, 70), (160, 90)),
    ),
    *five_tiers(
        "squat",
        "squat_kg",
        "squat-club",
        "Squat Club",
        ((60, 40), (100, 60), (140, 85), (180, 110), (220, 140)),
    ),
    *five_tiers(
        "deadlift",
        "deadlift_kg",
        "deadlift-club",
        "Deadlift Club",
        ((100, 60), (140, 90), (180, 120), (220, 145), (260, 170)),
    ),
    *five_tiers(
        "press",
        "press_kg",
        "press-club",
        "Press Club",
        ((30, 20), (50, 27.5), (65, 37.5), (85, 47.5), (100, 57.5)),
    ),
    # Lighter lifters' strength: the three lifts against body weight.
    *tiers(
        "pound-for-pound",
        "total_ratio",
        ("pound-for-pound-1", "Pound for Pound I", "rare", (4, 3)),
        ("pound-for-pound-2", "Pound for Pound II", "epic", (5, 3.75)),
        ("pound-for-pound-3", "Pound for Pound III", "legendary", (6, 4.5)),
    ),
    # Bodyweight strength: reps in one set of pull-ups or chin-ups, or of dips.
    *(
        Border(
            f"gravity-defier-{index}",
            f"Gravity Defier {NUMERALS[index - 1]}",
            rarity,
            "bodyweight_reps",
            target,
            family="bodyweight",
            tier=index,
            dip_target=dip_target,
        )
        for index, (rarity, (target, dip_target)) in enumerate(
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
        ("record-breaker-3", "Record Breaker III", "epic", 600),
        ("record-breaker-4", "Record Breaker IV", "legendary", 1000),
    ),
    Border("marathon-month", "Marathon Month", "common", "cardio_month_km", 42.2),
    *tiers(
        "long-haul",
        "on_foot_km",
        ("long-haul-1", "Long Haul I", "common", 100),
        ("long-haul-2", "Long Haul II", "rare", 500),
        ("long-haul-3", "Long Haul III", "epic", 1500),
        ("long-haul-4", "Long Haul IV", "legendary", 3500),
    ),
    # Minutes alone are effort anyone can put in, so this family stops at epic.
    *tiers(
        "cardio-week",
        "cardio_week_minutes",
        ("cardiomaniac-1", "Cardiomaniac I", "common", 150),
        ("cardiomaniac-2", "Cardiomaniac II", "rare", 360),
        ("cardiomaniac-3", "Cardiomaniac III", "epic", 720),
    ),
    # Speed is ability, like strength, so it reaches mythic. Seconds for 5 km as (men, women).
    *five_tiers(
        "pace-5k",
        "best_5k_seconds",
        "pace-5k",
        "5K Pace",
        ((1920, 2160), (1560, 1800), (1320, 1530), (1140, 1320), (1020, 1170)),
    ),
    Border("hybrid", "Hybrid Athlete", "epic", "hybrid_weeks", 20),
    # Everest's height within 45 days, then the Seven Summits' together within 180, on foot.
    Border("everest", "Everest", "epic", "climb_45_m", 8849, family="climb", tier=1),
    Border(
        "seven-summits", "Seven Summits", "legendary", "climb_180_m", 43313, family="climb", tier=2
    ),
)

BORDERS_BY_KEY = {border.key: border for border in BORDERS}

# These first asked for their number in a row, without a miss. Someone who met that by this day
# keeps the date it gave, even if they haven't opened their collection since (see
# first_rule_date). The day is safely after the release that allows time off, 1.5.0.
FIRST_RULE_BORDERS = {
    "seven-straight",
    "locked-in",
    "hundred-days",
    "monday-club",
    "iron-habit",
    "iron-legion",
    "four-seasons",
}
FIRST_RULES_UNTIL = date(2027, 3, 31)

# Single lifts, whose targets also read as plates on the bar.
PLATE_LIFTS = {"bench_kg", "squat_kg", "deadlift_kg", "press_kg"}


@dataclass(frozen=True)
class Event:
    """A yearly limited edition, open from the first of `first_month` to the end of `last_month`.

    Autumn and Winter follow the southern hemisphere, where Relay started.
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
    Event("new-year", "New Year", "common", 12, 1, 1),
    Event("autumn", "Autumn", "common", 24, 3, 5),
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
        for year in range(EVENTS_FROM.year, (today + timedelta(days=UPCOMING_DAYS)).year + 1)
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
    today = today or member_today()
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


class TimedProgress(BorderProgress):
    """Progress to a time: seconds, where less is better. Current is 0 until a first try."""

    kind: Literal["time"] = "time"


StreakUnit = Literal["days", "Mondays", "weeks", "months"]


class BorderStreak(BaseModel):
    """A run border's latest and longest run (see run_details), or the days a window border has
    now and had at best (see window_details)."""

    unit: StreakUnit
    current: int = 0
    current_start: date | None = None
    current_end: date | None = None
    # The latest run can still go on.
    active: bool = False
    # The first day of the week or month (or the Monday) whose miss ended the latest run.
    broken_on: date | None = None
    best: int = 0
    best_start: date | None = None
    best_end: date | None = None


class BorderAttempt(BaseModel):
    """Where a time-boxed border stands now; see border_attempt."""

    # "rolling": the last `days` days up to today. "period": this calendar month or week.
    kind: Literal["rolling", "period"]
    days: int
    starts_on: date
    ends_on: date
    # The total from starts_on up to today, in the border's progress unit, floored like progress.
    current: float
    # Rolling only: (day, amount) for each day in the window with an amount, oldest first.
    entries: list[tuple[date, float]] = []


class BorderRead(BaseModel):
    key: str
    name: str
    group: str
    rarity: Rarity
    requirement: str
    unlocked: bool
    unlocked_on: date | None = None
    # Missing only for a strength or speed border while the account has not set its sex.
    progress: TimedProgress | BorderProgress | None = None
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
    # A known qualifying workout only.
    unlocked_workout_id: str | None = None
    # A locked border measured over a rolling window or a calendar period: the current attempt.
    attempt: BorderAttempt | None = None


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


class RunRule(NamedTuple):
    """What a border counts in a row: Mondays, weeks or months with enough training days."""

    unit: StreakUnit
    training_days: int
    off: TimeOff


RUN_RULES = {
    "monday_streak": RunRule("Mondays", 1, WEEKS_OFF),
    **{metric: RunRule("weeks", days, WEEKS_OFF) for metric, days in WEEK_STREAK_DAYS.items()},
    "months_trained": RunRule("months", DAYS_IN_A_TRAINED_MONTH, MONTHS_OFF),
}


def run_number(unit: StreakUnit, day: date) -> int:
    """The number of this Monday, week or month, by its first day; ones in a row follow on."""
    return day.year * 12 + day.month - 1 if unit == "months" else day.toordinal() // 7


def run_day(unit: StreakUnit, first: date, count: int) -> date:
    """The first day of the week or month (or the Monday) this many after the one from `first`."""
    if unit != "months":
        return first + timedelta(weeks=count)
    number = run_number(unit, first) + count
    return date(number // 12, number % 12 + 1, 1)


def counted_days(
    training_days: Iterable[date], rule: RunRule, week_of: Callable[[date], date]
) -> dict[date, date]:
    """Each Monday, week or month trained enough, by its first day, oldest first, with the
    training day that made it enough."""
    counted: dict[date, date] = {}
    trained: Counter[date] = Counter()
    for day in sorted(training_days):
        if rule.unit == "Mondays":
            if day.weekday():
                continue
            first = day
        else:
            first = week_of(day) if rule.unit == "weeks" else day.replace(day=1)
        trained[first] += 1
        if trained[first] == rule.training_days:
            counted[first] = day
    return counted


def run_details(
    counted: Sequence[date], rule: RunRule, through: date, week_of: Callable[[date], date]
) -> BorderStreak:
    """The latest and the longest run of these Mondays, weeks or months (see counted_days)."""
    streak = BorderStreak(unit=rule.unit)
    if not counted:
        return streak
    unit = rule.unit
    numbers = [run_number(unit, first) for first in counted]
    # The next one that can still count: this week or month, or the first Monday from today.
    if unit == "Mondays":
        upcoming = run_number(unit, through + timedelta(days=-through.weekday() % 7))
    else:
        upcoming = run_number(unit, week_of(through) if unit == "weeks" else through)
    lengths = run_lengths(numbers, rule.off)

    def last_day(first: date) -> date:
        """Its last day, or today while that week or month is on."""
        if unit == "Mondays":
            return first
        return min(run_day(unit, first, 1) - timedelta(days=1), through)

    streak.best = max(lengths)
    # The latest of equally long runs.
    last = len(lengths) - 1 - lengths[::-1].index(streak.best)
    streak.best_start = counted[last - streak.best + 1]
    streak.best_end = last_day(counted[last])
    streak.current = lengths[-1]
    streak.active = True
    if upcoming > numbers[-1]:
        # The run that counting the next one would carry on, shorter once a miss too many leaves
        # its first part behind, and over once nothing is left of it.
        open_length = run_lengths([*numbers, upcoming], rule.off)[-1] - 1
        streak.active = open_length > 0
        streak.current = open_length or lengths[-1]
    streak.current_start = counted[-streak.current]
    streak.current_end = last_day(counted[-1])
    if not streak.active:
        streak.broken_on = run_day(unit, counted[-1], rule.off.missed + 1)
    return streak


def window_details(logged: Sequence[date], span: int, through: date) -> BorderStreak:
    """The days logged in the `span` days up to `through`, and the most in any such window."""
    streak = BorderStreak(unit="days")
    first = 0
    for last, day in enumerate(logged):
        while (day - logged[first]).days >= span:
            first += 1
        if last - first + 1 >= streak.best:
            streak.best = last - first + 1
            streak.best_start, streak.best_end = logged[first], day
    if recent := logged[bisect_right(logged, through - timedelta(days=span)) :]:
        streak.current = len(recent)
        streak.current_start, streak.current_end = recent[0], recent[-1]
        streak.active = True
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
    today = today or member_today()
    return load_border_history(db, user, today).stats_on(today)


class AwardCardio(NamedTuple):
    """The values used by awards, independent of the session that loaded them."""

    session_date: date
    created_at: datetime
    source_workout_id: str | None
    activity_type: str
    duration_minutes: int
    distance_km: float | None
    effective_elevation_gain_m: float | None


class LiftBest(NamedTuple):
    """What one exercise of a workout reached, when a lift standard reads it: its heaviest
    working set and its most reps in one, which can be two different sets."""

    day: date
    # Its barbell lift (see LIFT_NAMES), if it is one.
    lift: str | None
    kg: float
    reps: int
    # Its Gravity Defier movement (see BODYWEIGHT_MOVES), if it is one.
    movement: str | None
    workout_id: str


class Lifting(NamedTuple):
    """The parts of a BorderHistory that come from lifting sets; see read_lifting."""

    lifted: list[tuple[date, float]]
    region_days: list[tuple[date, frozenset[str]]]
    lifts: list[LiftBest]
    set_body_weights: dict[date, float]


@dataclass
class BorderHistory:
    week_of: Callable[[date], date]
    workouts: list[tuple[date, time | None, int | None, datetime]]
    cardio: list[AwardCardio]
    weigh_in_days: list[date]
    # (day, kg lifted) for each day with a working set in a counted workout: what counts as
    # lifting (tonnes, lifting days). A day of bodyweight sets alone is there with 0 kg.
    lifted: list[tuple[date, float]]
    records: list[tuple[date, int]]
    # Each workout's exercises, sorted, when it has enough of them for The Specialist.
    routines: list[tuple[date, tuple[str, ...]]] = field(default_factory=list)
    # Days of PRs that beat a best at least OLD_RIVAL_DAYS old.
    rival_days: list[date] = field(default_factory=list)
    # Every weigh-in's (day, kg), oldest first: the body weight Pound for Pound divides by. An
    # imported weigh-in still says what the account weighed; a sample one does not.
    body_weights: list[tuple[date, float]] = field(default_factory=list)
    # The heaviest body weight recorded on a set of the Pound for Pound lifts, by day, from the
    # lift sets.
    set_body_weights: dict[date, float] = field(default_factory=dict)
    # Balanced Build's regions trained, by day.
    region_days: list[tuple[date, frozenset[str]]] = field(default_factory=list)
    # Seconds for 5 km at each on-foot session's average pace, by day; see five_k_times.
    five_k: list[tuple[date, float]] = field(default_factory=list)
    # Each counted workout's (day, saved, id): the workouts an unlock can link to.
    counted_workouts: list[tuple[date, datetime, str]] = field(default_factory=list)
    # Each timed on-foot effort of EFFORT_KM or longer as (day, seconds, km, saved); see
    # foot_efforts.
    efforts: list[tuple[date, float, float, datetime]] = field(default_factory=list)

    # Saved sources let a specific unlock link to the right session on a busy day.
    pr_sources: list[tuple[date, str]] = field(default_factory=list)
    # What the lift standards read: the best of every barbell lift and Gravity Defier movement
    # in each non-sample workout, imported and backdated ones included.
    lifts: list[LiftBest] = field(default_factory=list)
    # Every non-sample workout's (day, duration_minutes, id) with logged time, imported and
    # backdated ones included: what counts towards training_hours.
    workout_durations: list[tuple[date, int, str]] = field(default_factory=list)
    # Whether a counted workout holds nothing but cardio. "Log 50 workouts" counts it, while every
    # number called "Workouts" leaves it to the cardio count.
    counts_cardio_only: bool = False

    # Stats already worked out, by day: one request can read the same day more than once.
    _stats: dict[date, Stats] = field(default_factory=dict, repr=False)

    def stats_on(self, day: date) -> Stats:
        if day not in self._stats:
            self._stats[day] = compute_border_stats(self, day)
        return self._stats[day]

    def dates(self) -> list[date]:
        """Every day something counted was logged: where an unlock can be dated."""
        return sorted(
            {day for day, *_ in self.workouts}
            | {session.session_date for session in self.cardio}
            | set(self.weigh_in_days)
            | {best.day for best in self.lifts}
            | {day for day, *_ in self.workout_durations}
        )


def load_border_history(
    db: Session,
    user: User,
    today: date,
    without: str | None = None,
    records: RecordRows | None = None,
) -> BorderHistory:
    """The account's history to `today`, as borders and badges count it.

    `without` reads it as if that workout were deleted, and `records` replaces the stored
    personal records with ones worked out for that (see border_impact).
    """
    imported_workouts, imported_measurements = imported_ids(db, user.id)
    week_start = get_setting(
        db, user.id, "achievement_week_start", get_setting(db, user.id, "week_start", "monday")
    )
    excluded = imported_workouts | ({without} if without else set())

    def week_of(day: date) -> date:
        return start_of_week(day, week_start)

    all_workout_rows = [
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
        if row.id != without
    ]
    workout_rows = [row for row in all_workout_rows if row.id not in imported_workouts]
    workout_durations = [
        (row.workout_date, row.duration_minutes, row.id)
        for row in all_workout_rows
        if row.duration_minutes and row.duration_minutes > 0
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
    skipped_workouts = excluded | {row.id for row in workout_rows if f"w{row.id}" not in counted}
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
    lifting = read_lifting(
        db,
        user.id,
        today,
        {row.id: (row.workout_date, row.id) for row in all_workout_rows},
        skipped_workouts,
    )
    body_weights = [
        (day, weight)
        for day, weight in db.execute(
            select(BodyMeasurement.measurement_date, BodyMeasurement.weight_kg)
            .where(
                BodyMeasurement.user_id == user.id,
                BodyMeasurement.is_sample.is_(False),
                BodyMeasurement.measurement_date <= today,
                BodyMeasurement.weight_kg > 0,
            )
            .order_by(BodyMeasurement.measurement_date, BodyMeasurement.created_at)
        )
    ]

    record_counts, strength_records, pr_sources = records or personal_record_rows(
        db, user.id, today
    )
    efforts = foot_efforts(db, user.id, today, cardio, skipped_workouts)
    # Checked per movement through the (movement, order) index; an IN list would scan every
    # account's sets.
    has_completed_set = exists().where(
        WorkoutSet.movement_id == WorkoutMovement.id, WorkoutSet.completed.is_(True)
    )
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
            has_completed_set,
        )
        .order_by(TrainingWorkout.id, WorkoutMovement.order_index)
    ).all()
    if without:
        # A deleted workout no longer dates an exercise's first log or best.
        movement_rows = [row for row in movement_rows if row[0] != without]
        strength_records = [row for row in strength_records if row[1] != without]
    rival_days = old_rival_days(movement_rows, strength_records, skipped_workouts)
    # Training from before the present record rule keeps what its records earned then, while the
    # lift is still in the workout.
    day_of = {(row[2], row[0]): row[1] for row in movement_rows}
    by_rule = [
        [(*record, day_of[record]) for record in kept if record in day_of]
        for kept in former_records(db, user.id)
    ]
    if former_strength := {record for kept in by_rule for record in kept}:
        every = {*strength_records, *former_strength}
        record_counts = [
            (wid, day, count) for (wid, day), count in Counter(row[1:] for row in every).items()
        ]
        pr_sources = sorted({*pr_sources, *((day, wid) for _, wid, day in former_strength)})
        rival_days += [
            day
            for day in {
                day
                for kept in by_rule
                for day in old_rival_days(movement_rows, kept, skipped_workouts)
            }
            if day not in rival_days
        ]
    cardio_only = set(
        db.scalars(
            select(TrainingWorkout.id).where(
                TrainingWorkout.user_id == user.id,
                TrainingWorkout.is_sample.is_(False),
                TrainingWorkout.workout_date <= today,
                is_cardio_only_workout(),
            )
        )
    )
    counted_workouts = [
        (row.workout_date, row.created_at, row.id)
        for row in workout_rows
        if row.id not in skipped_workouts
    ]
    return BorderHistory(
        week_of,
        workouts,
        [
            AwardCardio(
                session.session_date,
                session.created_at,
                session.source_workout_id,
                session.activity_type,
                session.duration_minutes,
                session.distance_km,
                session.effective_elevation_gain_m,
            )
            for session in cardio
        ],
        weigh_in_days,
        lifting.lifted,
        [
            (day, count)
            for workout_id, day, count in record_counts
            if workout_id not in skipped_workouts
        ],
        workout_routines(movement_rows, skipped_workouts),
        rival_days,
        body_weights,
        lifting.set_body_weights,
        lifting.region_days,
        five_k_times(efforts),
        counted_workouts,
        efforts,
        [(day, wid) for day, wid in pr_sources if wid not in skipped_workouts],
        lifting.lifts,
        workout_durations,
        any(workout_id in cardio_only for *_, workout_id in counted_workouts),
    )


def read_lifting(
    db: Session,
    user_id: str,
    today: date,
    workouts: dict[str, tuple[date, str]],
    skipped: set[str],
) -> Lifting:
    """The completed working sets of strength exercises, added up by the database: one row for
    each exercise of a workout, however many sets it has.

    `workouts` holds the (day, id) of every workout to read. Those in `skipped` count for the
    lift standards only.
    """
    kg = func.max(func.coalesce(WorkoutSet.weight_kg, 0), 0)
    rows = db.execute(
        select(
            WorkoutMovement.workout_id,
            WorkoutMovement.exercise_id,
            Exercise.name,
            func.sum(kg * WorkoutSet.reps),
            func.max(kg),
            # Assisted sets (negative weight) earn no Gravity Defier reps.
            func.max(case((func.coalesce(WorkoutSet.weight_kg, 0) >= 0, WorkoutSet.reps))),
            func.max(WorkoutSet.bodyweight_kg),
        )
        .select_from(TrainingWorkout)
        .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
        .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        .where(
            TrainingWorkout.user_id == user_id,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
            Exercise.kind == ExerciseKind.STRENGTH,
            WorkoutSet.completed.is_(True),
            WorkoutSet.warmup.is_(False),
            WorkoutSet.set_type != SetType.WARMUP,
            WorkoutSet.failed.is_(False),
            WorkoutSet.reps >= 1,
        )
        .group_by(WorkoutMovement.id)
    )

    @cache
    def standard(name: str) -> tuple[str | None, str | None]:
        return lift_of(name), BODYWEIGHT_MOVES.get(canonical_exercise_name(name).casefold())

    regions_of = exercise_regions(db, user_id)
    lifted: dict[date, float] = defaultdict(float)
    regions: dict[date, set[str]] = defaultdict(set)
    lifts: list[LiftBest] = []
    # Body weights recorded on Pound for Pound lift sets, by day: from counted workouts, and from
    # imported or backdated ones (used only on days without a counted Pound for Pound lift, so
    # a day an account already earned on keeps the body weight it was earned at).
    counted_body_weights: dict[date, float] = {}
    other_body_weights: dict[date, float] = {}
    counted_total_days: set[date] = set()
    for workout_id, exercise_id, name, total_kg, heaviest, most_reps, body_weight in rows:
        if workout_id not in workouts:
            continue
        # The workout's own day and id, so a long history holds each of them once.
        day, workout_id = workouts[workout_id]
        lift, movement = standard(name)
        if most_reps is None:
            movement = None
        if lift is not None or movement is not None:
            lifts.append(LiftBest(day, lift, heaviest, most_reps or 0, movement, workout_id))
        counted = workout_id not in skipped
        if lift in TOTAL_LIFTS:
            if counted:
                counted_total_days.add(day)
            if body_weight is not None and body_weight > 0:
                found = counted_body_weights if counted else other_body_weights
                found[day] = max(body_weight, found.get(day, 0))
        # Imported and backdated sets count for the lift standards only.
        if counted:
            lifted[day] += total_kg
            regions[day] |= regions_of.get(exercise_id, frozenset())
    return Lifting(
        list(lifted.items()),
        [(day, frozenset(trained)) for day, trained in regions.items()],
        lifts,
        {
            **{day: kg for day, kg in other_body_weights.items() if day not in counted_total_days},
            **counted_body_weights,
        },
    )


# Counts and Old Rival use strength PRs. First PR also includes cardio.
RecordRows = tuple[list[tuple[str, date, int]], list[tuple[str, str, date]], list[tuple[date, str]]]
AWARD_RECORDS = (
    *STRENGTH_RECORDS,
    PersonalRecordType.PACE,
    PersonalRecordType.DISTANCE,
    PersonalRecordType.DURATION,
)


def record_rows(rows: Iterable[tuple[str, str, date, PersonalRecordType]]) -> RecordRows:
    exercises: dict[tuple[str, date], set[str]] = defaultdict(set)
    strength = []
    sources = set()
    for exercise, workout, day, kind in rows:
        sources.add((day, workout))
        if kind in STRENGTH_RECORDS:
            exercises[workout, day].add(exercise)
            strength.append((exercise, workout, day))
    return (
        [(wid, day, len(ids)) for (wid, day), ids in exercises.items()],
        strength,
        sorted(sources),
    )


def personal_record_rows(db: Session, user_id: str, today: date) -> RecordRows:
    rows = db.execute(
        select(
            PersonalRecord.exercise_id,
            PersonalRecord.workout_id,
            TrainingWorkout.workout_date,
            PersonalRecord.record_type,
        )
        .join(TrainingWorkout, TrainingWorkout.id == PersonalRecord.workout_id)
        .where(
            PersonalRecord.user_id == user_id,
            PersonalRecord.value > 0,
            PersonalRecord.record_type.in_(AWARD_RECORDS),
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
        )
        .distinct()
    )
    return record_rows(tuple(row) for row in rows)


def unique_source(ids: Iterable[str | None]) -> str | None:
    sources = set(ids)
    return sources.pop() if len(sources) == 1 else None


def workout_sources(history: BorderHistory) -> dict[date, list[str]]:
    sources: dict[date, list[str]] = defaultdict(list)
    for day, _, wid in sorted(
        history.counted_workouts, key=lambda r: (r[0], _naive_utc(r[1]), r[2])
    ):
        sources[day].append(wid)
    return sources


def border_source(
    history: BorderHistory,
    sources: dict[date, list[str]],
    day: date,
    border: Border,
    sex: str | None,
) -> str | None:
    target = border.target_for(sex)
    if target is None:
        return None
    lifts = [best for best in history.lifts if best.day == day]
    if border.metric in PLATE_LIFTS:
        return unique_source(
            best.workout_id
            for best in lifts
            if best.lift == border.metric.removesuffix("_kg") and best.kg + 1e-9 >= target
        )
    if border.metric == "bodyweight_reps" and border.dip_target:
        dips = border.dip_target[sex == "female"]
        return unique_source(
            best.workout_id
            for best in lifts
            if (best.movement == "pull-ups" and best.reps >= target)
            or (best.movement == "dips" and best.reps >= dips)
        )
    if border.metric == "total_ratio":
        # The day's workouts with the three lifts; imported ones count here too.
        return unique_source(best.workout_id for best in lifts if best.lift in TOTAL_LIFTS)
    if border.metric == "training_hours":
        return unique_source(wid for d, _, wid in history.workout_durations if d == day)
    if border.metric == "workouts":
        # The session that took the count across the threshold.
        index = int(target) - 1 - sum(len(ids) for d, ids in sources.items() if d < day)
        ids = sources.get(day, [])
        return ids[index] if 0 <= index < len(ids) else None
    # A standalone activity or a second session makes the attribution uncertain.
    if day in history.weigh_in_days or any(
        c.session_date == day and not c.source_workout_id for c in history.cardio
    ):
        return None
    return unique_source(sources.get(day, []))


def exercise_regions(db: Session, user_id: str) -> dict[str, frozenset[str]]:
    """Balanced Build's regions each of the account's exercises trains, by exercise id."""
    exercises = db.scalars(
        select(Exercise)
        .where(Exercise.user_id == user_id, Exercise.kind == ExerciseKind.STRENGTH)
        .options(selectinload(Exercise.muscle_contributions))
    )
    return {
        exercise.id: frozenset(
            region
            for muscle, _ in muscle_credits(exercise, include_partial=False)
            for region, muscles in REGIONS.items()
            if muscle.casefold() in muscles
        )
        for exercise in exercises
    }


def foot_efforts(
    db: Session,
    user_id: str,
    today: date,
    cardio: list[CardioSession],
    skipped: set[str],
) -> list[tuple[date, float, float, datetime]]:
    """(day, seconds, km, saved) for each timed on-foot effort of EFFORT_KM or longer.

    A workout's cardio is read set by set, to the second: a set is one continuous effort, so
    intervals with rests between them can't add up to one long effort. Cardio logged on its own
    has whole minutes. Saved is when the workout or session was saved, for challenges that only
    count what was logged in time.
    """
    rows = db.execute(
        select(
            TrainingWorkout.id,
            TrainingWorkout.workout_date,
            TrainingWorkout.created_at,
            Exercise.name,
            WorkoutSet.duration_seconds,
            WorkoutSet.distance_km,
        )
        .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
        .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        .where(
            TrainingWorkout.user_id == user_id,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
            Exercise.kind == ExerciseKind.CARDIO,
            WorkoutSet.completed.is_(True),
            WorkoutSet.warmup.is_(False),
            WorkoutSet.set_type != SetType.WARMUP,
            WorkoutSet.distance_km >= EFFORT_KM,
            WorkoutSet.duration_seconds > 0,
        )
    ).all()
    efforts = [
        (day, float(seconds), km, saved)
        for workout_id, day, saved, name, seconds, km in rows
        if workout_id not in skipped and is_on_foot(name)
    ]
    efforts += [
        (
            session.session_date,
            float(session.duration_minutes * 60),
            session.distance_km,
            session.created_at,
        )
        for session in cardio
        if session.source_workout_id is None
        and is_on_foot(session.activity_type)
        and (session.distance_km or 0) >= EFFORT_KM
        and session.duration_minutes > 0
    ]
    return sorted(efforts, key=lambda effort: (effort[0], effort[1]))


def effort_seconds(seconds: float, km: float, over_km: float) -> int:
    """Whole seconds for `over_km` at an effort's average pace, rounded up: a time shown as the
    target has reached it."""
    return ceil(seconds * over_km / km - 1e-9)


def five_k_times(
    efforts: Iterable[tuple[date, float, float, datetime]],
) -> list[tuple[date, float]]:
    """(day, seconds for 5 km) for each on-foot effort of PACE_KM or longer, at its average pace.

    Times faster than FASTEST_5K_SECONDS are mistakes and are left out.
    """
    times = [
        (day, effort_seconds(seconds, km, PACE_KM))
        for day, seconds, km, _ in efforts
        if km >= PACE_KM
    ]
    return [(day, seconds) for day, seconds in times if seconds >= FASTEST_5K_SECONDS]


def workout_routines(
    rows: Iterable[tuple[str, date, str, str]], skipped: set[str]
) -> list[tuple[date, tuple[str, ...]]]:
    """Each workout's exercises, from (workout, day, exercise id, name) rows.

    The Specialist matches the same exercises in any order, so they are kept sorted and once
    each. Only workouts with enough different exercises are kept.
    """
    days: dict[str, date] = {}
    names: dict[str, set[str]] = defaultdict(set)
    # Once per name: a long history then holds each name once too.
    matched = cache(lambda name: canonical_exercise_name(name).casefold())
    for workout_id, day, _, name in rows:
        if workout_id not in skipped:
            days[workout_id] = day
            names[workout_id].add(matched(name))
    return [
        (days[workout_id], tuple(sorted(exercises)))
        for workout_id, exercises in names.items()
        if len(exercises) >= SPECIALIST_EXERCISES
    ]


def old_rival_days(
    movements: Iterable[tuple[str, date, str, str]],
    records: Iterable[tuple[str, str, date]],
    skipped: set[str],
) -> list[date]:
    """Days of PRs that beat a best at least OLD_RIVAL_DAYS old.

    A best dates from the exercise's previous PR, or from the first day it was logged when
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
    # The heaviest set of each Pound for Pound lift, by day.
    total_days: dict[date, dict[str, float]] = defaultdict(dict)
    bodyweight_reps = {"pull-ups": 0, "dips": 0}
    for day, kg in history.lifted:
        if day <= through:
            lifting_days.add(day)
            lifted_kg += kg
    # The lift standards read every lift, imported and backdated ones included.
    for day, lift, weight, reps, movement, _ in history.lifts:
        if day > through:
            continue
        if movement:
            bodyweight_reps[movement] = max(bodyweight_reps[movement], reps)
        if lift is not None:
            best_lift[lift] = max(best_lift[lift], weight)
            if lift in TOTAL_LIFTS:
                total_days[day][lift] = max(weight, total_days[day].get(lift, 0))

    cardio_week_minutes: dict[date, int] = defaultdict(int)
    cardio_month_km: dict[tuple[int, int], float] = defaultdict(float)
    on_foot_km = 0.0
    climbs: list[tuple[date, float]] = []
    for session in cardio:
        day = session.session_date
        cardio_week_minutes[week_of(day)] += session.duration_minutes or 0
        # Distance and climbing count on foot: a 42 km bike ride is a single outing.
        if is_on_foot(session.activity_type):
            cardio_month_km[(day.year, day.month)] += session.distance_km or 0
            on_foot_km += session.distance_km or 0
            climbs.append((day, session.effective_elevation_gain_m or 0))
    best_5k = min((seconds for day, seconds in history.five_k if day <= through), default=0.0)

    record_counts = [count for day, count in history.records if day <= through]

    routines = Counter(routine for day, routine in history.routines if day <= through)
    lifting_days_per_week: dict[date, int] = defaultdict(int)
    for day in lifting_days:
        lifting_days_per_week[week_of(day)] += 1
    regions_per_week: dict[date, set[str]] = defaultdict(set)
    for day, regions in history.region_days:
        if day <= through:
            regions_per_week[week_of(day)] |= regions

    logged = sorted({*training_days, *(session.session_date for session in cardio), *weigh_in_days})
    counted = {
        metric: list(counted_days(training_days, rule, week_of))
        for metric, rule in RUN_RULES.items()
    }
    streaks = {
        **{
            metric: window_details(logged, days, through)
            for metric, (days, _) in LOG_WINDOWS.items()
        },
        **{
            metric: run_details(counted[metric], rule, through, week_of)
            for metric, rule in RUN_RULES.items()
        },
    }
    values = {
        "workouts": len(workouts),
        **{metric: streak.best for metric, streak in streaks.items()},
        "months_in_all": len(counted["months_trained"]),
        "early_starts": sum(EARLY_FROM <= start < EARLY_UNTIL for start in starts),
        "late_starts": sum(start >= LATE_FROM or start < EARLY_FROM for start in starts),
        "same_workout": max(routines.values(), default=0),
        # To the gram: a sum of many sets can end a hair either side of the kilos it adds up to.
        "tonnes": round(lifted_kg, 3) / 1000,
        "training_hours": sum(
            minutes for day, minutes, _ in history.workout_durations if day <= through
        )
        / 60,
        "bench_kg": best_lift["bench"],
        "squat_kg": best_lift["squat"],
        "deadlift_kg": best_lift["deadlift"],
        "press_kg": best_lift["press"],
        "total_ratio": best_total_ratio(history, total_days),
        "bodyweight_reps": bodyweight_reps["pull-ups"],
        "dip_reps": bodyweight_reps["dips"],
        "records": sum(record_counts),
        "records_in_workout": max(record_counts, default=0),
        "old_rivals": sum(day <= through for day in history.rival_days),
        "cardio_week_minutes": max(cardio_week_minutes.values(), default=0),
        "cardio_month_km": max(cardio_month_km.values(), default=0.0),
        **{metric: best_window_total(climbs, days) for metric, (days, _) in CLIMB_WINDOWS.items()},
        "on_foot_km": on_foot_km,
        "best_5k_seconds": best_5k,
        "hybrid_weeks": sum(
            days >= HYBRID_LIFTING_DAYS
            and cardio_week_minutes.get(week, 0) >= HYBRID_CARDIO_MINUTES
            for week, days in lifting_days_per_week.items()
        ),
        "balanced_weeks": sum(
            len(regions) == len(REGIONS) for regions in regions_per_week.values()
        ),
    }
    activity = [(day, created) for day, _, _, created in workouts] + [
        (session.session_date, session.created_at) for session in cardio
    ]
    return Stats(values, activity, streaks=streaks)


def best_window_total(entries: list[tuple[date, float]], days: int) -> float:
    """The most the (day, amount) entries add up to inside any run of this many days."""
    entries = sorted(entries)
    best = total = 0.0
    start = 0
    for day, amount in entries:
        total += amount
        while (day - entries[start][0]).days >= days:
            total -= entries[start][1]
            start += 1
        best = max(best, total)
    return best


def body_weight_on(history: BorderHistory, day: date) -> float | None:
    """What the account weighed on a lifting day: a weight recorded on that day's sets, else
    the latest weigh-in from the BODY_WEIGHT_DAYS up to it."""
    if recorded := history.set_body_weights.get(day):
        return recorded
    index = bisect_right(history.body_weights, (day, float("inf")))
    if index and (day - history.body_weights[index - 1][0]).days <= BODY_WEIGHT_DAYS:
        return history.body_weights[index - 1][1]
    return None


def best_total_ratio(history: BorderHistory, total_days: dict[date, dict[str, float]]) -> float:
    """Pound for Pound's best: on each day of the three lifts, the best of each from the
    TOTAL_DAYS up to it, added up and divided by that day's body weight.

    The window keeps old bests from meeting a much lighter body weight years later.
    """
    # Each lift's (day, weight) inside the window, heaviest first: its best is at the front.
    windows: dict[str, deque[tuple[date, float]]] = {lift: deque() for lift in TOTAL_LIFTS}
    best = 0.0
    for day in sorted(total_days):
        start = day - timedelta(days=TOTAL_DAYS - 1)
        for lift, window in windows.items():
            if (weight := total_days[day].get(lift)) is not None:
                while window and window[-1][1] <= weight:
                    window.pop()
                window.append((day, weight))
            while window and window[0][0] < start:
                window.popleft()
        if all(window and window[0][1] > 0 for window in windows.values()):
            if body := body_weight_on(history, day):
                best = max(best, sum(window[0][1] for window in windows.values()) / body)
    return best


def value_of(border: Border, stats: Stats) -> float:
    if border.window is not None:
        return window_days(stats.activity, border.window)
    return stats.values[border.metric]


def _number(value: float, places: int = 1) -> str:
    text = f"{value:,.{places}f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def _shown(border: Border, value: float, unit: str) -> float:
    """A stored number as the account reads it: weights in its unit, times in whole seconds,
    the rest to the metric's decimal places."""
    if border.measure.weight and unit == "lb":
        value *= KG_TO_LB
    if border.measure.time:
        return round(value)
    return round(value, border.measure.places)


def _weight_target(kg: float, unit: str) -> float:
    # Round up directly from kg, before any display rounding can hide a shortfall.
    return ceil(kg * KG_TO_LB * 10) / 10 if unit == "lb" else kg


def _progress_shown(border: Border, value: float, unit: str) -> float:
    """Progress as the account reads it, never rounded up to a target it has not reached."""
    if border.measure.weight and unit == "lb":
        value *= KG_TO_LB
    if border.measure.time:
        return ceil(value - 1e-9)
    scale = 10**border.measure.places
    return floor(value * scale + 1e-9) / scale


def _clock(seconds: float) -> str:
    """Seconds as minutes and seconds: 1530 reads as 25:30."""
    minutes, rest = divmod(round(seconds), 60)
    return f"{minutes}:{rest:02d}"


def plates(target_kg: float) -> int | None:
    """How many 20 kg plates a side load a 20 kg bar to this weight, when it is a whole number."""
    count = (target_kg - 20) / 40
    return int(count) if count >= 1 and count.is_integer() else None


def _target_text(border: Border, target: float, unit: str) -> str:
    if border.measure.weight:
        text = f"{_number(_weight_target(target, unit))} {unit}"
        count = plates(target) if border.metric in PLATE_LIFTS else None
        return f"{text} · {count} plate{'s' if count > 1 else ''}" if count else text
    if border.measure.time:
        return _clock(target)
    return _number(target, border.measure.places)


def _requirement(border: Border, target: str) -> str:
    text = border.measure.requirement.format(target=target)
    if not border.note:
        return text
    # A window reads as part of the sentence: "Train on 12 days in December 2026".
    return f"{text} {border.note}" if border.window else f"{text}, {border.note}"


def _pull_ups(count: float) -> str:
    return (
        f"{_number(count)} pull-up{'' if count == 1 else 's'} or chin-up{'' if count == 1 else 's'}"
    )


def _gravity_requirement(target: float, dips: float) -> str:
    return f"Do {_pull_ups(target)}, or {_number(dips)} dips, in one set"


def _gravity_requirement_by_sex(border: Border) -> str:
    """Both standards in one sentence, for an account that has not set its sex."""
    assert isinstance(border.target, tuple) and border.dip_target is not None
    (men, women), (men_dips, women_dips) = border.target, border.dip_target
    return (
        f"Do {_pull_ups(men)}, or {_number(men_dips)} dips (men), or {_pull_ups(women)}, "
        f"or {_number(women_dips)} dips (women), in one set"
    )


def _gravity_progress(border: Border, stats: Stats, sex: str, target: float) -> BorderProgress:
    assert border.dip_target is not None
    dip_target = border.dip_target[sex == "female"]
    pull_ups = value_of(border, stats)
    dips = stats.values["dip_reps"]
    if dips / dip_target > pull_ups / target:
        return BorderProgress(current=dips, target=dip_target, unit="dips")
    return BorderProgress(current=pull_ups, target=target, unit="pull-ups")


def is_unlocked(border: Border, stats: Stats, sex: str | None) -> bool:
    target = border.target_for(sex)
    if border.dip_target is not None and target is not None and sex is not None:
        progress = _gravity_progress(border, stats, sex, target)
        return progress.current + 1e-9 >= progress.target
    if target is None:
        return False
    value = value_of(border, stats)
    if border.measure.time:
        # No time yet is 0, which is not fast.
        return 0 < value <= target + 1e-9
    # A float sum can land a hair under a target it has reached.
    return value + 1e-9 >= target


def requirement_for(border: Border, sex: str | None, unit: str) -> str:
    """The border's challenge in words, at the standard for this sex (both while it is unset),
    with weights in this unit."""
    target = border.target_for(sex)
    if border.dip_target is not None:
        if target is None or sex is None:
            return _gravity_requirement_by_sex(border)
        return _gravity_requirement(target, border.dip_target[sex == "female"])
    if target is None:
        assert isinstance(border.target, tuple)
        male, female = (_target_text(border, value, unit) for value in border.target)
        return _requirement(border, f"{male} (men) or {female} (women)")
    return _requirement(border, _target_text(border, target, unit))


def _read(border: Border, stats: Stats, sex: str | None, unit: str, today: date) -> BorderRead:
    measure = border.measure
    read = BorderRead(
        key=border.key,
        name=border.name,
        group=measure.group,
        rarity=border.rarity,
        requirement=requirement_for(border, sex, unit),
        unlocked=is_unlocked(border, stats, sex),
        family=border.family,
        tier=border.tier,
        streak=stats.streaks.get(border.metric),
    )
    target = border.target_for(sex)
    if border.dip_target is not None:
        assert isinstance(border.target, tuple)
        if target is None or sex is None:
            read.needs_sex = True
        else:
            read.progress = _gravity_progress(border, stats, sex, target)
            read.progress.current = round(read.progress.current, 1)
    elif target is None:
        read.needs_sex = True
    else:
        shown_target = _shown(border, target, unit)
        progress_value = value_of(border, stats)
        if read.streak is not None and not read.unlocked:
            progress_value = read.streak.current if read.streak.active else 0
        read.progress = (TimedProgress if measure.time else BorderProgress)(
            current=_progress_shown(border, progress_value, unit),
            target=_weight_target(target, unit) if measure.weight else shown_target,
            unit=unit if measure.weight else measure.unit,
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


def says_cardio_counts(border: Border, history: BorderHistory) -> bool:
    """Whether this border's count takes in cardio that no number called "Workouts" does."""
    return border.metric == "workouts" and history.counts_cardio_only


def _say_cardio_counts(read: BorderRead) -> None:
    """Said once, where the number is: beside the progress, or in the challenge once it is earned,
    as the unlock pop-up shows it."""
    if read.unlocked:
        read.requirement += CARDIO_INCLUDED
    elif read.progress:
        read.progress.unit = INCL_CARDIO


def border_attempt(
    border: Border, history: BorderHistory, today: date, unit: str
) -> BorderAttempt | None:
    """The current attempt at a border measured over a rolling window (Everest, Seven Summits) or
    a calendar period (Marathon Month's month, Cardiomaniac's week), from the same counted cardio
    the border's own progress reads. None for every other border."""
    if border.window is not None:
        return None
    if border.metric in CLIMB_WINDOWS:
        days = CLIMB_WINDOWS[border.metric][0]
        starts = today - timedelta(days=days - 1)
        climbed: dict[date, float] = defaultdict(float)
        for session in history.cardio:
            if starts <= session.session_date <= today and is_on_foot(session.activity_type):
                climbed[session.session_date] += session.effective_elevation_gain_m or 0
        entries = [
            (day, amount)
            for day, total in sorted(climbed.items())
            if (amount := _progress_shown(border, total, unit)) > 0
        ]
        return BorderAttempt(
            kind="rolling",
            days=days,
            starts_on=starts,
            ends_on=today,
            current=_progress_shown(border, sum(climbed.values()), unit),
            entries=entries,
        )
    if border.metric == "cardio_month_km":
        starts = today.replace(day=1)
        ends = today.replace(day=calendar.monthrange(today.year, today.month)[1])
        total = sum(
            session.distance_km or 0
            for session in history.cardio
            if starts <= session.session_date <= today and is_on_foot(session.activity_type)
        )
    elif border.metric == "cardio_week_minutes":
        starts = history.week_of(today)
        ends = starts + timedelta(days=6)
        total = sum(
            session.duration_minutes or 0
            for session in history.cardio
            if starts <= session.session_date <= today
        )
    else:
        return None
    return BorderAttempt(
        kind="period",
        days=(ends - starts).days + 1,
        starts_on=starts,
        ends_on=ends,
        current=_progress_shown(border, total, unit),
    )


def first_rule_date(border: Border, history: BorderHistory) -> date | None:
    """The day the account met this border's first rule, its number in a row without a miss, if
    that was by FIRST_RULES_UNTIL. None for a border whose rule was never narrower."""
    if border.key not in FIRST_RULE_BORDERS:
        return None
    days = {day for day, *_ in history.workouts}
    if rule := RUN_RULES.get(border.metric):
        counted = counted_days(days, rule, history.week_of)
        numbers = [run_number(rule.unit, first) for first in counted]
        reached = list(counted.values())
    else:
        days |= {session.session_date for session in history.cardio} | {*history.weigh_in_days}
        reached = sorted(days)
        numbers = [day.toordinal() for day in reached]
    for day, length in zip(reached, run_lengths(numbers, NONE_OFF), strict=True):
        if day <= FIRST_RULES_UNTIL and length >= border.target:
            return day
    return None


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
    kept = still_earned(db, user, stale)
    stale -= kept
    missing = [border for border in unlocked if border.key not in stored]
    if missing:
        # Every border that can be unlocked needs logged activity; today covers the rest.
        dates = history.dates() or [member_today()]
        stats_on = cache(history.stats_on)
        for border in missing:
            if first_date := first_rule_date(border, history):
                stored[border.key] = first_date
                continue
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
    if user.profile_border in stale:
        user.profile_border = None
    if missing or stale:
        db.commit()
    return {key: stored[key] for key in unlocked_keys | kept}


def still_earned(db: Session, user: User, keys: set[str]) -> set[str]:
    """The borders among `keys` that training up to the latest day anywhere earns.

    The account can be read in two days at once (see member_day): by another device, or by a
    friend abroad. The one in the earlier day takes back nothing the later one has earned.
    """
    if not keys:
        return set()
    day = latest_day()
    stats = load_border_history(db, user, day).stats_on(day)
    borders = (find_border(key, day) for key in keys)
    return {border.key for border in borders if border and is_unlocked(border, stats, user.sex)}


def borders_for(
    db: Session, user: User, today: date | None = None, history: BorderHistory | None = None
) -> BordersRead:
    """Every border to show the account, in the order the app lists them.

    First come events that are open or about to open, then the permanent
    borders. Limited editions whose window has closed are listed only where they were earned.
    A caller that already loaded the account's history to `today` can pass it in.
    """
    today = today or member_today()
    history = history or load_border_history(db, user, today)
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
    sources = workout_sources(history)
    for border, read in zip(catalogue, reads, strict=True):
        read.unlocked_on = dates.get(border.key)
        if read.unlocked_on is not None:
            read.unlocked = True
            read.unlocked_workout_id = border_source(
                history, sources, read.unlocked_on, border, user.sex
            )
        elif not read.unlocked:
            read.attempt = border_attempt(border, history, today, unit)
        if says_cardio_counts(border, history):
            _say_cardio_counts(read)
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


def reconcile_worn_border(db: Session, user: User, history: BorderHistory) -> None:
    """Revoke unsupported selections in the edit/delete transaction, before any profile read."""
    key = user.profile_border
    if not key:
        return
    border = find_border(key)
    if border and is_unlocked(border, history.stats_on(member_today()), user.sex):
        return
    if still_earned(db, user, {key}):
        return
    user.profile_border = None
    db.execute(
        delete(ProfileBorderUnlock).where(
            ProfileBorderUnlock.user_id == user.id, ProfileBorderUnlock.border_key == key
        )
    )


def can_wear(db: Session, user: User, key: str, today: date | None = None) -> bool:
    border = find_border(key, today)
    if border is None:
        return False
    today = today or member_today()
    if border.window and border.window.status(today) == "upcoming":
        return False
    history = load_border_history(db, user, today)
    unlocked = is_unlocked(border, history.stats_on(today), user.sex)
    return key in sync_unlock_dates(db, user, history, [border] if unlocked else [], {key})
