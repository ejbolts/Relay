"""The levels for long-time members, and the Autumn season."""

from datetime import date, timedelta

import pytest
from sqlalchemy import select
from test_border_impact import impact
from test_border_time_off import LATER, MONDAY, days_from, log_days, months, read
from test_profile_borders import borders, wear

from app import profile_borders
from app.database import SessionLocal
from app.models import Exercise, TrainingWorkout, User, WorkoutMovement, WorkoutSet
from app.profile_borders import FIRST_RULE_BORDERS, borders_for, find_border
from app.profile_collection import collection_progress
from app.profile_unlocks import CELEBRATE_DAYS, new_unlocks


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def lift_every_day(user_id: str, tonnes: int) -> None:
    """Gives each workout this many tonnes: sets of 200 kg by 10."""
    with SessionLocal() as db:
        leg_press = db.scalar(
            select(Exercise.id).where(Exercise.user_id == user_id, Exercise.name == "Leg Press")
        )
        for session in db.scalars(select(TrainingWorkout)):
            sets = [WorkoutSet(order_index=n, weight_kg=200, reps=10) for n in range(tonnes // 2)]
            session.movements = [
                WorkoutMovement(exercise_id=leg_press, order_index=0, sets=sets),
            ]
        db.commit()


def test_the_levels_continue_their_families(client):
    listed = borders(client)
    assert {
        key: (
            listed[key]["name"],
            listed[key]["family"],
            listed[key]["tier"],
            listed[key]["rarity"],
            listed[key]["requirement"],
        )
        for key in (
            "old-guard",
            "living-legend",
            "moonshot",
            "iron-lady",
            "four-seasons",
            "eight-seasons",
            "twelve-seasons",
            "twenty-seasons",
        )
    } == {
        "old-guard": ("Old Guard", "workouts", 5, "epic", "Log 500 workouts"),
        "living-legend": ("Living Legend", "workouts", 6, "legendary", "Log 1,000 workouts"),
        "moonshot": (
            "Moonshot",
            "tonnes",
            3,
            "epic",
            "Lift 3,000 tonnes in total, about the weight of a moon rocket",
        ),
        "iron-lady": (
            "Iron Lady",
            "tonnes",
            4,
            "legendary",
            "Lift 7,300 tonnes in total, all the iron in the Eiffel Tower",
        ),
        **{
            key: (
                name,
                "seasons",
                tier,
                rarity,
                f"Train on 4 or more days a month for {months} months"
                + (
                    ". Once you start, you can miss up to two of the eleven before each one."
                    if key == "four-seasons"
                    else ". Breaks never set it back."
                ),
            )
            for tier, (key, name, rarity, months) in enumerate(
                (
                    ("four-seasons", "Four Seasons", "epic", 12),
                    ("eight-seasons", "Eight Seasons", "epic", 24),
                    ("twelve-seasons", "Twelve Seasons", "legendary", 36),
                    ("twenty-seasons", "Twenty Seasons", "legendary", 60),
                ),
                start=1,
            )
        },
    }
    # They never had a first rule: only what Four Seasons asked before dates a border by it.
    assert not FIRST_RULE_BORDERS & {"eight-seasons", "twelve-seasons", "twenty-seasons"}


def test_a_long_time_member_gets_every_level_with_the_day_it_was_reached(client):
    user_id = client.user["id"]
    log_days(user_id, days_from(0, 1000))
    lift_every_day(user_id, 8)
    found = read(client, LATER)
    assert {
        key: (found[key].unlocked_on - MONDAY).days + 1
        for key in ("veteran", "old-guard", "living-legend", "million-kilo", "moonshot")
    } == {
        "veteran": 250,
        "old-guard": 500,
        "living-legend": 1000,
        "million-kilo": 125,
        "moonshot": 375,
    }
    # 912 of these workouts are 7,296 tonnes.
    assert (found["iron-lady"].unlocked_on - MONDAY).days + 1 == 913
    # The fourth day of the 24th month.
    assert found["eight-seasons"].unlocked_on == date(2025, 12, 4)
    assert not found["twelve-seasons"].unlocked


SEASONS = [("eight-seasons", 24), ("twelve-seasons", 36), ("twenty-seasons", 60)]


@pytest.mark.parametrize(("key", "target"), SEASONS)
def test_the_higher_seasons_count_every_month_whatever_the_breaks(client, key, target):
    """Up to a year off at a time: an operation, a baby, a move abroad."""
    numbers = [number for number in range(100) if number % 30 < 10 or number % 30 > 21]
    log_days(client.user["id"], months(numbers))
    month = numbers[target - 1]
    # The day the last month needed reached its fourth training day.
    reached = date(MONDAY.year + month // 12, month % 12 + 1, 6)
    before = read(client, reached - timedelta(days=1))[key]
    assert not before.unlocked
    assert (before.progress.current, before.progress.target) == (target - 1, target)
    found = read(client, date(2033, 6, 30))[key]
    assert found.unlocked and found.unlocked_on == reached
    # Nothing to break, so no run to show.
    assert found.streak is None


def test_a_month_of_three_days_counts_for_no_season(client):
    three_days = [day for day in months([23]) if day.day <= 5]
    log_days(client.user["id"], [*months([*range(23)]), *three_days])
    found = read(client, date(2026, 6, 1))
    assert not found["eight-seasons"].unlocked
    assert found["eight-seasons"].progress.current == 23


def test_a_higher_season_can_come_without_four_seasons(client):
    """Someone who trains eight months and takes four off, each year."""
    numbers = [number for number in range(60) if number % 12 < 8]
    log_days(client.user["id"], months(numbers))
    today = date(2028, 8, 31)
    found = read(client, today)
    seasons = [found[key].unlocked for key in ("four-seasons", *(key for key, _ in SEASONS))]
    assert seasons == [False, True, True, False]
    assert found["four-seasons"].progress.current == 8
    assert wear(client, "eight-seasons").status_code == 200
    # The next level is the one above those earned, not the first one, which they passed by.
    with SessionLocal() as db:
        user = db.get(User, client.user["id"])
        progress = collection_progress(db, user, date(2028, 8, 1), today, today)
    assert [
        (item.key, item.before, item.current)
        for item in progress.progressed
        if item.family == "seasons"
    ] == [("twenty-seasons", 39, 40)]


def test_deleting_a_day_of_the_last_month_needed_warns_and_costs_the_season(client):
    log_days(client.user["id"], months([number for number in range(28) if number % 7]))
    assert borders(client)["eight-seasons"]["unlocked_on"] == "2026-04-06"
    assert wear(client, "eight-seasons").status_code == 200
    with SessionLocal() as db:
        needed = db.scalar(
            select(TrainingWorkout.id).where(TrainingWorkout.workout_date == date(2024, 3, 4))
        )
    assert "eight-seasons" in impact(client, needed)
    assert client.delete(f"/api/workouts/{needed}").status_code == 204
    after = borders(client)["eight-seasons"]
    assert not after["unlocked"] and after["progress"]["current"] == 23


def test_only_a_level_reached_lately_is_celebrated(client):
    """Someone who passed 500 workouts long ago finds it in the collection, without a popup."""
    user_id = client.user["id"]
    log_days(user_id, days_from(0, 1000))
    reached = MONDAY + timedelta(days=999)
    with SessionLocal() as db:
        user = db.get(User, user_id)
        user.celebrations_since = MONDAY
        db.commit()

        def celebrated(today: date) -> set[str]:
            return {unlock.key for unlock in new_unlocks(db, user, today).unlocks}

        assert {"living-legend"} <= celebrated(reached + timedelta(days=CELEBRATE_DAYS))
        assert "old-guard" not in celebrated(reached)
        assert "living-legend" not in celebrated(reached + timedelta(days=CELEBRATE_DAYS + 1))
        earned = {item.key for item in borders_for(db, user, reached).borders if item.unlocked}
    assert {"old-guard", "living-legend"} <= earned


def test_autumn_runs_from_march_to_may_and_first_in_2027(client):
    for year in (2024, 2025, 2026):
        assert find_border(f"autumn-{year}", date(2027, 6, 1)) is None
    # Offered a month ahead, like every season.
    assert find_border("autumn-2027", date(2027, 1, 29)) is None
    autumn = find_border("autumn-2027", date(2027, 1, 30))
    assert (autumn.window.starts, autumn.window.ends) == (date(2027, 3, 1), date(2027, 5, 31))

    # Training in an earlier autumn, and the last day of February, count for nothing.
    log_days(
        client.user["id"],
        [
            *(date(2026, 3, 1) + timedelta(days=day) for day in range(60)),
            date(2027, 2, 28),
            *(date(2027, 3, 1) + timedelta(days=3 * day) for day in range(24)),
        ],
    )
    last = date(2027, 3, 1) + timedelta(days=69)
    assert not read(client, last - timedelta(days=1))["autumn-2027"].unlocked
    found = read(client, last)
    assert "autumn-2026" not in found
    assert found["autumn-2027"].unlocked_on == last
    assert found["autumn-2027"].requirement == "Train on 24 days between 1 Mar and 31 May 2027"
