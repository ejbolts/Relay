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


def test_pound_for_pound_needs_its_lifts_close_together_and_a_recent_weigh_in(client):
    set_sex(client, "male")
    weigh_in(client, "2026-01-01", 80)
    # The bench is 91 days before the deadlift, so no 90 days hold all three.
    workout(client, "2026-01-02", BENCH, [{"weight_kg": 100, "reps": 1}])
    workout(client, "2026-03-01", SQUAT, [{"weight_kg": 140, "reps": 1}])
    workout(client, "2026-04-02", DEADLIFT, [{"weight_kg": 180, "reps": 1}])
    assert stats(client)["total_ratio"] == 0

    # Within 90 days of both, but the only weigh-in is now months old.
    workout(client, "2026-04-03", BENCH, [{"weight_kg": 100, "reps": 1}])
    assert stats(client)["total_ratio"] == 0

    # A weight recorded on the day's own set counts, as does a weigh-in from the last 30 days.
    workout(client, "2026-04-04", BENCH, [{"weight_kg": 90, "reps": 1, "bodyweight_kg": 84}])
    assert stats(client)["total_ratio"] == 420 / 84
    weigh_in(client, "2026-03-10", 70)
    workout(client, "2026-04-09", SQUAT, [{"weight_kg": 100, "reps": 1}])
    assert stats(client)["total_ratio"] == 420 / 70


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
    build = borders(client)["balanced-build"]
    assert build["requirement"] == (
        "Train chest, back, legs, shoulders and arms in the same week, 16 times"
    )
    assert build["progress"] == {"current": 1, "target": 16, "unit": "weeks"}
    assert build["rarity"] == "rare"


def test_long_haul_and_the_climbs_count_on_foot_only(client):
    cardio(client, "2026-03-02", 60, distance_km=10, elevation_gain_m=300)
    cardio(client, "2026-03-04", 90, activity_type="Hiking", distance_km=12, elevation_gain_m=900)
    ride = {"activity_type": "Cycling", "distance_km": 60, "elevation_gain_m": 1200}
    cardio(client, "2026-03-06", 120, **ride)

    numbers = stats(client)
    assert numbers["on_foot_km"] == 22
    assert numbers["climbed_m"] == 1200
    listed = borders(client)
    assert listed["long-haul-1"]["requirement"] == "Run or walk 100 km in total"
    assert [listed[f"long-haul-{tier}"]["rarity"] for tier in range(1, 5)] == [
        "common",
        "rare",
        "epic",
        "legendary",
    ]
    assert listed["seven-summits"]["requirement"] == "Climb 43,313 m on foot in total"
    assert listed["seven-summits"]["progress"] == {"current": 1200, "target": 43313, "unit": "m"}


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
    workout(client, "2026-03-11", "Running", [{"distance_km": 5, "duration_seconds": 1319}])
    assert stats(client)["best_5k_seconds"] == 1319
    listed = borders(client)
    assert listed["pace-5k-3"]["unlocked"] and not listed["pace-5k-4"]["unlocked"]
    assert listed["pace-5k-5"]["rarity"] == "mythic"
