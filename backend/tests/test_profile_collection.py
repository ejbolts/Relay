"""The Collection in one read, border attempts over a window or period, and weekly progress."""

from __future__ import annotations

import calendar
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from test_profile_borders import DEADLIFT, borders, cardio, set_sex, workout

from app import profile_borders


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)
    return monkeypatch


def progress(test_client: TestClient, start: date, end: date) -> dict:
    response = test_client.get(
        "/api/profile/collection/progress", params={"start": str(start), "end": str(end)}
    )
    assert response.status_code == 200, response.text
    return response.json()


# GET /api/profile/collection


def test_the_collection_is_the_borders_and_badges_in_one_read(client):
    set_sex(client, "male")
    workout(client, date.today(), DEADLIFT, [{"weight_kg": 150, "reps": 1}])
    cardio(client, date.today(), 40, distance_km=6, elevation_gain_m=120)
    separate = {
        "borders": client.get("/api/profile/borders").json(),
        "badges": client.get("/api/profile/badges").json(),
    }
    response = client.get("/api/profile/collection")
    assert response.status_code == 200, response.text
    assert response.json() == separate


# Attempts at time-boxed borders.


def test_everest_and_seven_summits_show_the_rolling_window(client):
    today = date.today()
    cardio(client, today, 60, distance_km=8, elevation_gain_m=420.75)
    cardio(client, today - timedelta(days=10), 60, distance_km=8, elevation_gain_m=300)
    cardio(client, today - timedelta(days=10), 30, distance_km=3, elevation_gain_m=10)
    # Outside Everest's 45 days, inside Seven Summits' 180.
    cardio(client, today - timedelta(days=60), 60, distance_km=8, elevation_gain_m=1000)
    # A bike ride is not on foot.
    cardio(client, today, 60, activity_type="Ride", distance_km=30, elevation_gain_m=900)
    listed = borders(client)

    everest = listed["everest"]["attempt"]
    assert everest == {
        "kind": "rolling",
        "days": 45,
        "starts_on": str(today - timedelta(days=44)),
        "ends_on": str(today),
        "current": 730.7,
        "entries": [[str(today - timedelta(days=10)), 310], [str(today), 420.7]],
    }
    # Progress is the best 45 days ever; the attempt is the 45 days up to today.
    assert listed["everest"]["progress"]["current"] == 1000
    summits = listed["seven-summits"]["attempt"]
    assert summits["days"] == 180 and summits["current"] == 1730.7
    assert summits["entries"][0] == [str(today - timedelta(days=60)), 1000]


def test_marathon_month_and_cardiomaniac_show_this_period(client):
    today = date.today()
    first = today.replace(day=1)
    monday = today - timedelta(days=today.weekday())
    cardio(client, today, 50, distance_km=7.25)
    cardio(client, today, 20, activity_type="Ride", distance_km=12)
    # Before both this month and this week, whichever starts first.
    cardio(client, min(first, monday) - timedelta(days=1), 40, distance_km=20)
    cardio(client, today - timedelta(days=7), 60, activity_type="Ride")
    listed = borders(client)

    month = listed["marathon-month"]["attempt"]
    assert month == {
        "kind": "period",
        "days": calendar.monthrange(today.year, today.month)[1],
        "starts_on": str(first),
        "ends_on": str(first.replace(day=calendar.monthrange(today.year, today.month)[1])),
        "current": 7.2,
        "entries": [],
    }
    week = listed["cardiomaniac-1"]["attempt"]
    assert week["kind"] == "period" and week["days"] == 7
    assert (week["starts_on"], week["ends_on"]) == (str(monday), str(monday + timedelta(days=6)))
    # This week's minutes only, rides included: cardio minutes are any cardio.
    assert week["current"] == 70
    assert all(listed[key]["attempt"] is not None for key in ("cardiomaniac-2", "cardiomaniac-3"))


def test_unlocked_and_other_borders_have_no_attempt(client):
    today = date.today()
    cardio(client, today, 60, distance_km=45)
    listed = borders(client)
    assert listed["marathon-month"]["unlocked"]
    assert listed["marathon-month"]["attempt"] is None
    assert listed["long-haul-1"]["attempt"] is None
    assert listed["first-steps"]["attempt"] is None
    assert all(item["attempt"] is None for item in listed.values() if item.get("kind") == "event")


def test_an_attempt_leaves_out_cardio_the_border_does_not_count(client, backdates_allowed):
    backdates_allowed.setattr(profile_borders, "BACKDATES_PER_WEEK", 0)
    today = date.today()
    cardio(client, today, 60, distance_km=5, elevation_gain_m=200)
    # Saved today for a day well back: over the backdated allowance, so it earns nothing.
    cardio(client, today - timedelta(days=5), 60, distance_km=5, elevation_gain_m=900)
    everest = borders(client)["everest"]
    assert everest["progress"]["current"] == 200
    assert everest["attempt"]["current"] == 200
    assert everest["attempt"]["entries"] == [[str(today), 200]]


# GET /api/profile/collection/progress


def test_a_heavier_lift_moves_the_next_tier_and_earns_the_one_it_reached(client):
    set_sex(client, "male")
    start = date.today() - timedelta(days=13)
    end = start + timedelta(days=6)
    workout(client, start - timedelta(days=3), DEADLIFT, [{"weight_kg": 170, "reps": 1}])
    workout(client, start + timedelta(days=2), DEADLIFT, [{"weight_kg": 180, "reps": 1}])

    result = progress(client, start, end)
    assert result["start"] == str(start) and result["end"] == str(end)
    earned = {item["key"]: item for item in result["earned"]}
    assert earned["deadlift-club-3"] == {
        "type": "border",
        "key": "deadlift-club-3",
        "name": "Deadlift Club III",
        "rarity": "epic",
        "family": "deadlift",
        "tier": 3,
        "badge_kind": None,
        "earned_on": str(start + timedelta(days=2)),
    }
    moved = {item["key"]: item for item in result["progressed"]}
    assert moved["deadlift-club-4"] == {
        "key": "deadlift-club-4",
        "name": "Deadlift Club IV",
        "group": "Strength",
        "rarity": "legendary",
        "family": "deadlift",
        "tier": 4,
        "before": 170,
        "current": 180,
        "target": 220,
        "unit": "kg",
        "kind": None,
    }
    # One tier per family; workouts went from one to two.
    assert "deadlift-club-3" not in moved and "deadlift-club-5" not in moved
    assert moved["first-steps"]["before"] == 1 and moved["first-steps"]["current"] == 2
    closeness = [item["current"] / item["target"] for item in result["progressed"]]
    assert closeness == sorted(closeness, reverse=True)

    # The week before saw the 170 kg lift: it earned the first two tiers.
    earlier = progress(client, start - timedelta(days=7), start - timedelta(days=1))
    assert {item["key"] for item in earlier["earned"]} >= {"deadlift-club-1", "deadlift-club-2"}


def test_a_faster_5k_moves_pace_and_a_slower_one_does_not(client):
    set_sex(client, "male")
    start = date.today() - timedelta(days=20)
    cardio(client, start - timedelta(days=2), 30, distance_km=5)
    cardio(client, start + timedelta(days=1), 28, distance_km=5)
    moved = {
        item["key"]: item
        for item in progress(client, start, start + timedelta(days=6))["progressed"]
    }
    pace = moved["pace-5k-2"]
    assert (pace["before"], pace["current"], pace["target"]) == (1800, 1680, 1560)
    assert pace["kind"] == "time"

    cardio(client, start + timedelta(days=8), 29, distance_km=5)
    later = progress(client, start + timedelta(days=7), start + timedelta(days=13))
    assert "pace-5k-2" not in {item["key"] for item in later["progressed"]}


def test_a_week_with_nothing_logged_lists_nothing(client):
    set_sex(client, "male")
    start = date.today() - timedelta(days=13)
    workout(client, start - timedelta(days=5), DEADLIFT, [{"weight_kg": 170, "reps": 1}])
    assert progress(client, start, start + timedelta(days=6)) == {
        "start": str(start),
        "end": str(start + timedelta(days=6)),
        "earned": [],
        "progressed": [],
    }


def test_the_range_ends_today_and_a_future_one_is_empty(client):
    today = date.today()
    workout(client, today, DEADLIFT, [{"weight_kg": 100, "reps": 1}])
    current = progress(client, today - timedelta(days=3), today + timedelta(days=3))
    assert "first-steps" in {item["key"] for item in current["progressed"]}
    future = progress(client, today + timedelta(days=1), today + timedelta(days=7))
    assert future["earned"] == [] and future["progressed"] == []


@pytest.mark.parametrize(
    ("params", "code"),
    [
        ({}, "invalid_date"),
        ({"start": "2026-12-07"}, "invalid_date"),
        ({"start": "2026-13-01", "end": "2026-12-13"}, "invalid_date"),
        ({"start": "0001-01-01", "end": "0001-01-01"}, "invalid_date"),
        ({"start": "2026-12-13", "end": "2026-12-07"}, "invalid_range"),
        ({"start": "2026-11-01", "end": "2026-12-02"}, "range_too_long"),
    ],
)
def test_a_bad_range_is_refused(client, params, code):
    response = client.get("/api/profile/collection/progress", params=params)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == code


def test_a_whole_month_is_allowed(client):
    assert progress(client, date(2026, 10, 1), date(2026, 10, 31))["progressed"] == []
