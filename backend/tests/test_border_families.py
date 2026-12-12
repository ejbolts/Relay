"""The borders added in the balance review: Press Club, Pound for Pound, Balanced Build, Long
Haul, the climb family and 5K Pace."""

from __future__ import annotations

from datetime import date, timedelta

from test_auth import named
from test_profile_borders import (  # backdates_allowed applies to these tests too
    BENCH,
    DEADLIFT,
    SQUAT,
    backdates_allowed,  # noqa: F401
    borders,
    cardio,
    set_sex,
    stats,
    weigh_in,
    workout,
)

from app.profile_borders import CLIMB_WINDOWS, best_window_total

PRESS, ROW, CURL = "Overhead Press", "Barbell Row", "Barbell Curl"


def session(test_client, day: date | str, movements: list[tuple[str, list[dict]]]) -> None:
    response = test_client.post(
        "/api/workouts",
        json={
            "name": "Border session",
            "workout_date": str(day),
            "category": "full_body",
            "movements": [
                {"exercise_id": named(test_client, name)["id"], "sets": sets}
                for name, sets in movements
            ],
        },
    )
    assert response.status_code == 201, response.text


def test_press_club_reads_the_heaviest_overhead_press(client, other_client):
    set_sex(client, "male")
    workout(client, "2026-01-05", PRESS, [{"weight_kg": 60, "reps": 2}])
    # A dumbbell press is not the barbell lift.
    workout(client, "2026-01-06", "Dumbbell Shoulder Press", [{"weight_kg": 90, "reps": 1}])
    assert stats(client)["press_kg"] == 60

    listed = borders(client)
    earned = {key for key, item in listed.items() if item["unlocked"]}
    assert {"press-club-1", "press-club-2"} <= earned
    assert "press-club-3" not in earned
    assert listed["press-club-3"]["requirement"] == "Overhead press 65 kg"
    assert listed["press-club-5"]["requirement"] == "Overhead press 100 kg · 2 plates"
    assert listed["press-club-5"]["rarity"] == "mythic"

    # Women's targets keep their half kilos.
    set_sex(other_client, "female")
    workout(other_client, "2026-01-05", PRESS, [{"weight_kg": 27.5, "reps": 1}])
    hers = borders(other_client)
    assert hers["press-club-2"]["requirement"] == "Overhead press 27.5 kg"
    assert hers["press-club-2"]["progress"] == {"current": 27.5, "target": 27.5, "unit": "kg"}
    assert hers["press-club-2"]["unlocked"]


def test_pound_for_pound_divides_a_ninety_day_total_by_a_recent_body_weight(client):
    assert borders(client)["pound-for-pound-1"]["requirement"] == (
        "Bench, squat and deadlift a combined 4 (men) or 3 (women) × your body weight "
        "within 90 days"
    )
    set_sex(client, "male")
    weigh_in(client, "2026-01-01", 80)
    workout(client, "2026-01-05", BENCH, [{"weight_kg": 100, "reps": 1}])
    workout(client, "2026-01-07", SQUAT, [{"weight_kg": 140, "reps": 1}])
    workout(client, "2026-01-09", DEADLIFT, [{"weight_kg": 180, "reps": 1}])

    # 420 kg at 80 kg is 5.25 times body weight.
    assert stats(client)["total_ratio"] == 420 / 80
    listed = borders(client)
    assert listed["pound-for-pound-1"]["unlocked"] and listed["pound-for-pound-2"]["unlocked"]
    assert not listed["pound-for-pound-3"]["unlocked"]
    assert listed["pound-for-pound-3"]["progress"] == {
        "current": 5.25,
        "target": 6,
        "unit": "× body weight",
    }
    assert listed["pound-for-pound-2"]["requirement"].startswith(
        "Bench, squat and deadlift a combined 5 × your body weight"
    )


def test_pound_for_pound_needs_its_lifts_within_90_days_and_a_recent_body_weight(client):
    set_sex(client, "male")
    # The deadlift's set records a body weight, so only the window can stop the total. The
    # bench is 90 days before it, one day too many for the 90 days to hold all three lifts.
    workout(client, "2026-01-02", BENCH, [{"weight_kg": 100, "reps": 1}])
    workout(client, "2026-03-01", SQUAT, [{"weight_kg": 140, "reps": 1}])
    deadlift = {"weight_kg": 180, "reps": 1, "bodyweight_kg": 80}
    workout(client, "2026-04-02", DEADLIFT, [deadlift])
    assert stats(client)["total_ratio"] == 0
    # A bench 89 days before it is inside the window.
    workout(client, "2026-01-03", BENCH, [{"weight_kg": 100, "reps": 1}])
    assert stats(client)["total_ratio"] == 420 / 80

    # With no body weight on the day's sets, a weigh-in 33 days old doesn't count...
    weigh_in(client, "2026-03-01", 70)
    workout(client, "2026-04-03", BENCH, [{"weight_kg": 105, "reps": 1}])
    assert stats(client)["total_ratio"] == 420 / 80
    # ...and one from the last 30 days does, beside the 90 days' best of each lift.
    weigh_in(client, "2026-03-04", 70)
    assert stats(client)["total_ratio"] == (105 + 140 + 180) / 70


def test_balanced_build_counts_weeks_that_train_all_five_regions(client):
    monday = date(2026, 2, 2)
    full = [
        (BENCH, [{"weight_kg": 60, "reps": 5}]),
        (ROW, [{"weight_kg": 50, "reps": 8}]),
        (SQUAT, [{"weight_kg": 80, "reps": 5}]),
    ]
    session(client, monday, full)
    session(
        client,
        monday + timedelta(days=2),
        [(PRESS, [{"weight_kg": 40, "reps": 5}]), (CURL, [{"weight_kg": 30, "reps": 10}])],
    )
    # The next week leaves out arms: the row's and the press's share of them is not enough.
    session(client, monday + timedelta(weeks=1), full)
    session(client, monday + timedelta(weeks=1, days=2), [(PRESS, [{"weight_kg": 40, "reps": 5}])])

    assert stats(client)["balanced_weeks"] == 1
    # A custom exercise's own muscle field counts by its plain name.
    curl = client.post(
        "/api/exercises",
        json={"name": "Band Curl Sample", "category": "pull", "muscle_group": "Bicep"},
    )
    assert curl.status_code == 201, curl.text
    curls = [("Band Curl Sample", [{"weight_kg": 20, "reps": 12}])]
    session(client, monday + timedelta(weeks=1, days=4), curls)
    assert stats(client)["balanced_weeks"] == 2
    build = borders(client)["balanced-build"]
    assert build["requirement"] == (
        "Train chest, back, legs, shoulders and arms in the same week, 16 times"
    )
    assert build["progress"] == {"current": 2, "target": 16, "unit": "weeks"}
    assert build["rarity"] == "rare"


def test_long_haul_and_the_climbs_count_on_foot_only(client):
    cardio(client, "2026-03-02", 60, distance_km=10, elevation_gain_m=300)
    cardio(client, "2026-03-04", 90, activity_type="Hiking", distance_km=12, elevation_gain_m=900)
    ride = {"activity_type": "Cycling", "distance_km": 60, "elevation_gain_m": 1200}
    cardio(client, "2026-03-06", 120, **ride)

    numbers = stats(client)
    assert numbers["on_foot_km"] == 22
    assert numbers["climb_45_m"] == numbers["climb_180_m"] == 1200
    listed = borders(client)
    assert listed["long-haul-1"]["requirement"] == "Run or walk 100 km in total"
    assert [listed[f"long-haul-{tier}"]["rarity"] for tier in range(1, 5)] == [
        "common",
        "rare",
        "epic",
        "legendary",
    ]
    assert listed["seven-summits"]["requirement"] == "Climb 43,313 m on foot within 180 days"
    assert listed["everest"]["requirement"] == "Climb 8,849 m on foot within 45 days"
    assert listed["seven-summits"]["progress"] == {"current": 1200, "target": 43313, "unit": "m"}


def test_the_climbs_count_inside_their_windows(client):
    # 5,000 m, then 4,000 m 100 days later: never 8,849 m inside 45 days, but 9,000 m in 180.
    hike = {"activity_type": "Hiking", "distance_km": 20}
    cardio(client, "2026-01-05", 600, elevation_gain_m=5000, **hike)
    cardio(client, "2026-04-15", 600, elevation_gain_m=4000, **hike)
    numbers = stats(client)
    assert numbers["climb_45_m"] == 5000
    assert numbers["climb_180_m"] == 9000
    assert not borders(client)["everest"]["unlocked"]

    # A third climb 30 days after the second brings 45 days to 8,900 m.
    cardio(client, "2026-05-15", 600, elevation_gain_m=4900, **hike)
    listed = borders(client)
    assert listed["everest"]["unlocked"]
    assert listed["everest"]["progress"] == {"current": 8900, "target": 8849, "unit": "m"}
    assert listed["seven-summits"]["progress"] == {"current": 13900, "target": 43313, "unit": "m"}


def test_seven_summits_always_holds_an_everest():
    # Seven Summits' window is at most four of Everest's, so its climb always includes Everest.
    (everest_days, _), (summits_days, _) = CLIMB_WINDOWS.values()
    assert (everest_days, summits_days) == (45, 180)
    assert summits_days <= 4 * everest_days
    start = date(2026, 1, 5)
    # A steady 241 m a day, like a daily incline walk, and 361 m a day 20 days on, 10 off.
    steady = [(start + timedelta(days=n), 241.0) for n in range(180)]
    bursts = [(start + timedelta(days=n), 361.0) for n in range(180) if n % 30 < 20]
    for climbs in (steady, bursts):
        assert best_window_total(climbs, summits_days) >= 43313
        assert best_window_total(climbs, everest_days) >= 8849


def test_5k_pace_reads_the_fastest_5_km_or_longer_on_foot(client, other_client):
    assert borders(other_client)["pace-5k-1"]["requirement"] == (
        "Run 5 km in 32:00 (men) or 36:00 (women) or faster"
    )
    set_sex(client, "male")
    listed = borders(client)
    # No time yet: nothing to compare, and nothing earned.
    assert listed["pace-5k-1"]["progress"] == {
        "current": 0,
        "target": 1920,
        "unit": "",
        "kind": "time",
    }
    assert listed["pace-5k-1"]["requirement"] == "Run 5 km in 32:00 or faster"
    assert not listed["pace-5k-1"]["unlocked"]

    cardio(client, "2026-03-02", 25, distance_km=5)
    # A ride, intervals with rests between them, and a time beyond the world record.
    cardio(client, "2026-03-03", 10, activity_type="Cycling", distance_km=8)
    workout(
        client,
        "2026-03-04",
        "Running",
        [{"distance_km": 1, "duration_seconds": 200} for _ in range(5)],
    )
    workout(client, "2026-03-05", "Running", [{"distance_km": 5, "duration_seconds": 600}])
    assert stats(client)["best_5k_seconds"] == 25 * 60

    listed = borders(client)
    assert listed["pace-5k-2"]["unlocked"] and not listed["pace-5k-3"]["unlocked"]
    assert listed["pace-5k-3"]["requirement"] == "Run 5 km in 22:00 or faster"
    assert listed["pace-5k-3"]["progress"] == {
        "current": 1500,
        "target": 1320,
        "unit": "",
        "kind": "time",
    }

    # A longer run counts at its average pace; a run in a workout counts to the second.
    cardio(client, "2026-03-09", 45, distance_km=10)
    assert stats(client)["best_5k_seconds"] == 45 * 60 / 2
    # A fraction of a second over the target rounds up: 10 km in 44:01 is 22:00.5 for 5 km.
    workout(client, "2026-03-10", "Running", [{"distance_km": 10, "duration_seconds": 2641}])
    assert stats(client)["best_5k_seconds"] == 1321
    listed = borders(client)
    assert not listed["pace-5k-3"]["unlocked"]
    assert listed["pace-5k-3"]["progress"]["current"] == 1321
    workout(client, "2026-03-11", "Running", [{"distance_km": 5, "duration_seconds": 1319}])
    assert stats(client)["best_5k_seconds"] == 1319
    listed = borders(client)
    assert listed["pace-5k-3"]["unlocked"] and not listed["pace-5k-4"]["unlocked"]
    assert listed["pace-5k-5"]["rarity"] == "mythic"
