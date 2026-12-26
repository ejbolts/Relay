"""The borders that used to ask for days, Mondays, weeks or months in a row without a miss, and
now leave room for rest, illness and travel. Everyone who met the first rule keeps the border,
its original date, and wears it on."""

import random
from collections.abc import Callable
from datetime import date, datetime, timedelta
from math import ceil

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, update
from test_border_impact import impact
from test_profile_borders import borders, wear, workout

from app import profile_borders
from app.database import SessionLocal
from app.models import ProfileBorderUnlock, TrainingWorkout, User, WorkoutCategory
from app.profile_borders import (
    BORDERS_BY_KEY,
    FIRST_RULE_BORDERS,
    FIRST_RULES_UNTIL,
    LOG_WINDOWS,
    BorderHistory,
    borders_for,
    compute_border_stats,
    first_rule_date,
    is_unlocked,
)
from app.training_metrics import start_of_week

MONDAY = date(2024, 1, 1)


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def log_days(user_id: str, days: list[date]) -> None:
    with SessionLocal() as db:
        db.add_all(
            TrainingWorkout(
                user_id=user_id,
                name="Session",
                workout_date=day,
                category=WorkoutCategory.UPPER,
                created_at=datetime.combine(day, datetime.min.time()),
            )
            for day in days
        )
        db.commit()


def read(test_client: TestClient, today: date) -> dict:
    with SessionLocal() as db:
        found = borders_for(db, db.get(User, test_client.user["id"]), today)
    return {border.key: border for border in found.borders} | {"selected": found.selected}


def days_from(offset: int, count: int, step: int = 1) -> list[date]:
    return [MONDAY + timedelta(days=offset + step * number) for number in range(count)]


def weeks(numbers: list[int], training_days: int) -> list[date]:
    return [
        MONDAY + timedelta(weeks=week, days=day) for week in numbers for day in range(training_days)
    ]


def months(numbers: list[int]) -> list[date]:
    """Four training days, from the 3rd to the 6th, in each of these months after MONDAY's."""
    return [
        date(MONDAY.year + number // 12, number % 12 + 1, 3 + day)
        for number in numbers
        for day in range(4)
    ]


# For each border: training with time off that meets today's rule and not the first one, and the
# day it does; then more training that meets the first rule too, and the day that did.
CASES: dict[str, tuple[list[date], date, list[date], date]] = {
    "seven-straight": (
        days_from(0, 7, step=3),
        MONDAY + timedelta(days=18),
        days_from(40, 7),
        MONDAY + timedelta(days=46),
    ),
    "locked-in": (
        days_from(0, 30, step=3),
        MONDAY + timedelta(days=87),
        days_from(120, 30),
        MONDAY + timedelta(days=149),
    ),
    "hundred-days": (
        days_from(0, 100, step=2),
        MONDAY + timedelta(days=198),
        days_from(300, 100),
        MONDAY + timedelta(days=399),
    ),
    "monday-club": (
        weeks([*range(5), *range(7, 14)], 1),
        MONDAY + timedelta(weeks=13),
        weeks([*range(20, 32)], 1),
        MONDAY + timedelta(weeks=31),
    ),
    "iron-habit": (
        weeks([*range(6), *range(8, 13), *range(14, 19)], 4),
        MONDAY + timedelta(weeks=18, days=3),
        weeks([*range(30, 46)], 4),
        MONDAY + timedelta(weeks=45, days=3),
    ),
    "iron-legion": (
        weeks([*range(10), *range(12, 28)], 5),
        MONDAY + timedelta(weeks=27, days=4),
        weeks([*range(40, 66)], 5),
        MONDAY + timedelta(weeks=65, days=4),
    ),
    "four-seasons": (
        months([*range(5), *range(7, 14)]),
        date(2025, 2, 6),
        months([*range(17, 29)]),
        date(2026, 5, 6),
    ),
}
LATER = date(2026, 11, 30)


def test_every_border_with_a_wider_rule_has_a_case():
    assert CASES.keys() == FIRST_RULE_BORDERS
    # Safely after the release that made them wider, and the same names' keys as before.
    assert FIRST_RULES_UNTIL >= date(2027, 3, 1)
    names = {key: BORDERS_BY_KEY[key].name for key in CASES}
    assert names["seven-straight"] == "Seven Strong"
    assert names["monday-club"] == "Monday Club"


@pytest.mark.parametrize("key", CASES)
def test_a_holder_keeps_the_border_its_stored_date_and_wears_it_on(client, key):
    days, _, more, first_date = CASES[key]
    log_days(client.user["id"], days + more)
    # Stored by the release before, whatever date it gave.
    stored_on = first_date + timedelta(days=1)
    with SessionLocal() as db:
        db.add(
            ProfileBorderUnlock(user_id=client.user["id"], border_key=key, unlocked_on=stored_on)
        )
        db.execute(update(User).values(profile_border=key))
        db.commit()

    for _ in range(2):
        found = read(client, LATER)
        assert found[key].unlocked and found[key].unlocked_on == stored_on
        assert found["selected"] == key
    with SessionLocal() as db:
        rows = select(ProfileBorderUnlock).where(ProfileBorderUnlock.border_key == key)
        assert [row.unlocked_on for row in db.scalars(rows)] == [stored_on]


@pytest.mark.parametrize("key", CASES)
def test_a_holder_who_never_opened_the_collection_gets_the_first_rules_date(client, key):
    days, _, more, first_date = CASES[key]
    log_days(client.user["id"], days + more)
    with SessionLocal() as db:
        assert db.scalar(select(ProfileBorderUnlock.border_key)) is None

    found = read(client, LATER)
    assert found[key].unlocked and found[key].unlocked_on == first_date
    # Wearing it straight away, before the collection was ever read, dates it the same.
    with SessionLocal() as db:
        db.execute(delete(ProfileBorderUnlock))
        db.commit()
    assert wear(client, key).status_code == 200
    with SessionLocal() as db:
        stored = db.get(ProfileBorderUnlock, (client.user["id"], key))
        assert stored.unlocked_on == first_date


@pytest.mark.parametrize("key", CASES)
def test_a_new_holder_needs_no_unbroken_run_and_one_short_is_locked(client, key):
    days, new_date, _, _ = CASES[key]
    target = BORDERS_BY_KEY[key].target
    # Everything but the last day.
    log_days(client.user["id"], days[:-1])
    short = read(client, new_date)[key]
    assert not short.unlocked and short.unlocked_on is None
    assert short.progress.current == target - 1 and short.progress.target == target
    assert wear(client, key).status_code == 403

    log_days(client.user["id"], days[-1:])
    found = read(client, LATER)[key]
    assert found.unlocked and found.unlocked_on == new_date


@pytest.mark.parametrize("key", CASES)
def test_too_much_time_off_does_not_earn_it(client, key):
    days, _, _, _ = CASES[key]
    # The second half of the same training, three quarters of a year later.
    half = len(days) // 2
    log_days(client.user["id"], days[:half] + [day + timedelta(days=273) for day in days[half:]])
    assert not read(client, LATER)[key].unlocked


def test_once_the_change_is_long_out_everyone_is_dated_by_todays_rule(client):
    start = FIRST_RULES_UNTIL - timedelta(days=30)
    log_days(client.user["id"], [start + timedelta(days=3 * day) for day in range(9)])
    # Seven in a row on the last day the first rule is read for, and once more after it.
    log_days(client.user["id"], [FIRST_RULES_UNTIL + timedelta(days=day) for day in range(-1, 9)])
    found = read(client, FIRST_RULES_UNTIL + timedelta(days=60))["seven-straight"]
    assert found.unlocked_on == start + timedelta(days=18)


def test_the_texts_say_what_each_border_asks(client):
    listed = borders(client)
    assert {key: listed[key]["requirement"] for key in CASES} == {
        "seven-straight": "Log a workout, cardio or weigh-in on 7 days within any three weeks",
        "locked-in": "Log a workout, cardio or weigh-in on 30 days within any 90 days",
        "hundred-days": "Log a workout, cardio or weigh-in on 100 days within any 200 days",
        "monday-club": "Train on 12 Mondays. "
        "Once you start, you can miss up to two of the seven before each one.",
        "iron-habit": "Work out 4 or more days a week for 16 weeks. "
        "Once you start, up to two of the seven before each one can be lighter.",
        "iron-legion": "Work out 5 or more days a week for 26 weeks. "
        "Once you start, up to two of the seven before each one can be lighter.",
        "four-seasons": "Train on 4 or more days a month for 12 months. "
        "Once you start, you can miss up to two of the eleven before each one.",
    }


def test_deleting_a_workout_warns_only_when_the_wider_rule_needs_it(client):
    # Seven days in a row, and one more a week later: any one of them can go.
    ids = [workout(client, MONDAY + timedelta(days=day))["id"] for day in (*range(7), 13)]
    assert borders(client)["seven-straight"]["unlocked_on"] == str(MONDAY + timedelta(days=6))
    assert impact(client, ids[3]) == []
    assert client.delete(f"/api/workouts/{ids[3]}").status_code == 204
    # It no longer has seven in a row, and keeps the border and its date.
    assert borders(client)["seven-straight"]["unlocked_on"] == str(MONDAY + timedelta(days=6))
    assert impact(client, ids[0]) == ["seven-straight"]


# The first rules, written out: the most in a row without a miss.


def most_in_a_row(items: set, following: Callable) -> int:
    best = 0
    for item in items:
        length = 0
        while item in items:
            length, item = length + 1, following(item)
        best = max(best, length)
    return best


def first_rules_met(days: set[date], week_start: str) -> set[str]:
    def next_day(day: date) -> date:
        return day + timedelta(days=1)

    def next_week(day: date) -> date:
        return day + timedelta(weeks=1)

    def next_month(month: tuple[int, int]) -> tuple[int, int]:
        return (month[0] + month[1] // 12, month[1] % 12 + 1)

    def often(places: list, least: int) -> set:
        return {place for place in places if places.count(place) >= least}

    in_weeks = [start_of_week(day, week_start) for day in days]
    in_months = [(day.year, day.month) for day in days]
    run = most_in_a_row(days, next_day)
    mondays = most_in_a_row({day for day in days if day.weekday() == 0}, next_week)
    met = {
        "seven-straight": run >= 7,
        "locked-in": run >= 30,
        "hundred-days": run >= 100,
        "monday-club": mondays >= 12,
        "iron-habit": most_in_a_row(often(in_weeks, 4), next_week) >= 16,
        "iron-legion": most_in_a_row(often(in_weeks, 5), next_week) >= 26,
        "four-seasons": most_in_a_row(often(in_months, 4), next_month) >= 12,
    }
    return {key for key, reached in met.items() if reached}


def random_days(chance: random.Random) -> set[date]:
    """A year and a half of training: habits that change every few weeks, with breaks."""
    days: set[date] = set()
    day = MONDAY + timedelta(days=chance.randrange(300))
    end = day + timedelta(days=540)
    while day < end:
        stretch = chance.choice([14, 40, 100, 200])
        habit = chance.choice([0, 0.35, 0.6, 0.8, 0.95, 1, 1])
        loves_mondays = chance.random() < 0.5
        for _ in range(stretch):
            if chance.random() < habit or (habit and loves_mondays and day.weekday() == 0):
                days.add(day)
            day += timedelta(days=1)
    return days


@pytest.mark.parametrize("seed", range(24))
def test_whoever_met_a_first_rule_meets_todays_on_the_same_day_or_before(seed):
    chance = random.Random(seed)
    days = random_days(chance)
    week_start = chance.choice(["monday", "sunday", "saturday"])
    history = BorderHistory(
        week_of=lambda day: start_of_week(day, week_start),
        workouts=[(day, None, None, datetime.combine(day, datetime.min.time())) for day in days],
        cardio=[],
        weigh_in_days=[],
        lifted=[],
        records=[],
    )
    ordered = sorted(days)

    def first_day(met: Callable[[date], bool]) -> date | None:
        """Halving is safe: once met, a rule stays met."""
        if not met(ordered[-1]):
            return None
        low, high = 0, len(ordered) - 1
        while low < high:
            middle = (low + high) // 2
            low, high = (low, middle) if met(ordered[middle]) else (middle + 1, high)
        return ordered[low]

    for key in FIRST_RULE_BORDERS:
        border = BORDERS_BY_KEY[key]

        def met_first(day: date, key: str = key) -> bool:
            return key in first_rules_met({one for one in days if one <= day}, week_start)

        def meets_now(day: date, border=border) -> bool:
            return is_unlocked(border, compute_border_stats(history, day), None)

        before, now = first_day(met_first), first_day(meets_now)
        assert first_rule_date(border, history) == before, key
        if before is not None:
            assert now is not None and now <= before, key


def test_the_logged_day_borders_ask_more_of_each_tier():
    tiers = [BORDERS_BY_KEY[key] for key in ("seven-straight", "locked-in", "hundred-days")]
    spans = [LOG_WINDOWS[border.metric][0] for border in tiers]
    assert [border.target for border in tiers] == [7, 30, 100] and spans == [21, 90, 200]
    # Hundred Days always holds a Locked In: three windows of 90 days cover its 200.
    assert ceil(200 / 90) * 29 < 100


def test_monday_club_explains_which_mondays_may_be_missed(client):
    # The eight from 1 to 8 hold three misses, 1, 7 and 8, but none of them ends on 8, which was
    # missed: Monday 9 looks back over the seven before it, from 2, and finds two.
    trained = [0, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14]
    log_days(client.user["id"], weeks(trained, 1))
    club = read(client, MONDAY + timedelta(weeks=14))["monday-club"]
    assert club.unlocked and club.streak.best == 12
    assert club.requirement == (
        "Train on 12 Mondays. Once you start, you can miss up to two of the seven before each one."
    )
