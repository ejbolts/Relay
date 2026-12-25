from datetime import date, timedelta

import pytest
from test_profile_borders import borders, weigh_in, workout

from app import profile_borders
from app.database import SessionLocal
from app.models import User
from app.profile_borders import borders_for


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def read_at(client, today):
    with SessionLocal() as db:
        result = borders_for(db, db.get(User, client.user["id"]), today)
    return {border.key: border for border in result.borders}


def test_never_started_streaks_are_serialized(client):
    listed = borders(client)
    for key, unit in (
        ("seven-straight", "days"),
        ("monday-club", "Mondays"),
        ("iron-habit", "weeks"),
        ("iron-legion", "weeks"),
        ("four-seasons", "months"),
    ):
        assert listed[key]["streak"] == {
            "unit": unit,
            "current": 0,
            "current_start": None,
            "current_end": None,
            "active": False,
            "broken_on": None,
            "best": 0,
            "best_start": None,
            "best_end": None,
        }
    assert listed["first-steps"]["streak"] is None


def test_logged_days_show_the_window_up_to_today_and_the_best_one(client):
    start = date(2026, 2, 2)
    # Seven days, a fortnight off, then two more.
    for offset in (*range(7), 20, 21):
        weigh_in(client, start + timedelta(days=offset))

    listed = read_at(client, start + timedelta(days=21))
    seven = listed["seven-straight"]
    assert seven.unlocked and seven.progress.current == 8
    # Two windows held eight days; the later one is the best shown.
    assert seven.streak.best == seven.streak.current == 8
    assert seven.streak.best_start == seven.streak.current_start == start + timedelta(days=1)
    assert seven.streak.best_end == seven.streak.current_end == start + timedelta(days=21)
    assert seven.streak.active and seven.streak.broken_on is None

    locked = listed["locked-in"]
    assert not locked.unlocked and locked.progress.current == 9
    # Time off costs nothing until those days are more than 90 behind, and then only them.
    locked = read_at(client, start + timedelta(days=89))["locked-in"]
    assert locked.progress.current == 9
    locked = read_at(client, start + timedelta(days=92))["locked-in"]
    assert locked.progress.current == locked.streak.current == 6
    assert locked.streak.current_start == start + timedelta(days=3)
    assert locked.streak.best == 9 and locked.streak.best_start == start

    # With nothing left in the window it is not called ended, and the best stays.
    locked = read_at(client, start + timedelta(days=200))["locked-in"]
    assert locked.progress.current == locked.streak.current == 0
    assert not locked.streak.active and locked.streak.broken_on is None
    assert locked.streak.best == 9
    assert read_at(client, start + timedelta(days=200))["seven-straight"].unlocked


def test_monday_and_week_streaks_use_their_own_calendar_boundaries(client):
    response = client.put(
        "/api/training-preferences",
        json={"preferred_weight_unit": "kg", "week_start": "sunday", "zone2_goal_minutes": 150},
    )
    assert response.status_code == 200
    sunday = date(2026, 2, 1)
    # Four training days in each of two weeks.
    for offset in (0, 1, 2, 3, 7, 8, 9, 10):
        workout(client, sunday + timedelta(days=offset))

    # Two Mondays missed, and the third is today.
    monday = read_at(client, sunday + timedelta(days=29))["monday-club"]
    assert monday.streak.active and monday.progress.current == 2
    assert monday.streak.current_start == sunday + timedelta(days=1)
    assert monday.streak.current_end == sunday + timedelta(days=8)

    listed = read_at(client, sunday + timedelta(days=30))
    monday, week = listed["monday-club"], listed["iron-habit"]
    assert not monday.streak.active and monday.progress.current == 0
    assert monday.streak.broken_on == sunday + timedelta(days=29)
    # The third lighter week is not over.
    assert week.streak.active and week.progress.current == 2
    assert week.streak.current_start == sunday
    # The run's last week ends on its Saturday.
    assert week.streak.current_end == sunday + timedelta(days=13)

    week = read_at(client, sunday + timedelta(days=35))["iron-habit"]
    assert not week.streak.active and week.progress.current == 0
    assert week.streak.broken_on == sunday + timedelta(days=28)


def test_a_third_lighter_week_in_eight_leaves_only_the_weeks_before_the_first_behind(client):
    monday = date(2026, 1, 5)
    # Four days a week, with a week off after the third, the sixth and the seventh.
    for week in (0, 1, 2, 4, 5, 8):
        for day in range(4):
            workout(client, monday + timedelta(weeks=week, days=day))
    habit = read_at(client, monday + timedelta(weeks=8, days=6))["iron-habit"]
    assert habit.streak.active and habit.progress.current == habit.streak.current == 3
    assert habit.streak.current_start == monday + timedelta(weeks=4)
    assert habit.streak.best == 5 and habit.streak.best_start == monday


def test_a_run_of_months_pauses_and_ends_with_the_third_missed(client):
    for month in (10, 11):
        for day in (5, 6, 7, 8):
            workout(client, date(2025, month, day))

    season = read_at(client, date(2026, 2, 27))["four-seasons"]
    assert season.streak.active and season.progress.current == 2
    assert season.progress.unit == season.streak.unit == "months"
    assert season.streak.current_start == date(2025, 10, 1)
    assert season.streak.current_end == date(2025, 11, 30)

    season = read_at(client, date(2026, 3, 1))["four-seasons"]
    assert not season.streak.active and season.progress.current == 0
    assert season.streak.broken_on == date(2026, 2, 1)
    assert season.streak.best == 2
