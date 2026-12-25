"""Unlocks linked to the workout that earned them, and the borders deleting a workout costs."""

from __future__ import annotations

from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, event, update
from test_auth import named
from test_profile_badges import listing, logged_cardio
from test_profile_borders import BENCH, DEADLIFT, SQUAT, borders, set_sex, wear, workout
from test_sharing import befriend, share

from app import profile_borders
from app.database import SessionLocal, engine
from app.models import TrainingWorkout, WorkoutCategory, WorkoutMovement, WorkoutSet
from app.profile_borders import BORDERS_BY_KEY

START = date(2026, 1, 5)


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def saved_at(workout_id: str, moment: datetime, **fields) -> None:
    """Set when a workout was saved (and anything else about it) directly."""
    with SessionLocal() as db:
        db.execute(
            update(TrainingWorkout)
            .where(TrainingWorkout.id == workout_id)
            .values(created_at=moment, **fields)
        )
        db.commit()


def impact(test_client: TestClient, workout_id: str) -> list[str]:
    response = test_client.get(f"/api/workouts/{workout_id}/border-impact")
    assert response.status_code == 200, response.text
    return [border["key"] for border in response.json()["borders"]]


def week(test_client: TestClient, days: int, start: date = START) -> list[str]:
    return [workout(test_client, start + timedelta(days=offset))["id"] for offset in range(days)]


# Linking an unlock to its workout.


def test_a_border_links_to_the_workout_that_unlocked_it(client):
    ids = week(client, 5)

    first_steps = borders(client)["first-steps"]
    assert first_steps["unlocked_on"] == str(START + timedelta(days=4))
    assert first_steps["unlocked_workout_id"] == ids[-1]
    assert borders(client)["centurion"]["unlocked_workout_id"] is None


def test_a_workout_milestone_links_to_the_session_that_reached_the_target(client):
    week(client, 4)
    fifth_day = START + timedelta(days=4)
    later = workout(client, fifth_day)["id"]
    earlier = workout(client, fifth_day)["id"]
    # Saved in the other order than they were made: the earlier one is workout number five.
    saved_at(later, datetime.combine(fifth_day, datetime.min.time()) + timedelta(hours=20))
    saved_at(earlier, datetime.combine(fifth_day, datetime.min.time()) + timedelta(hours=7))

    assert borders(client)["first-steps"]["unlocked_workout_id"] == earlier


def test_an_unlock_earned_by_cardio_on_its_own_links_to_nothing(client):
    week(client, 6)
    logged_cardio(client, START + timedelta(days=6), "Run", 30)

    seven = borders(client)["seven-straight"]
    assert seven["unlocked"]
    assert seven["unlocked_on"] == str(START + timedelta(days=6))
    assert seven["unlocked_workout_id"] is None


def test_sample_workouts_are_never_linked(client):
    ids = week(client, 5)
    fifth_day = START + timedelta(days=4)
    sample = workout(client, fifth_day)["id"]
    saved_at(ids[-1], datetime.combine(fifth_day, datetime.min.time()) + timedelta(hours=8))
    saved_at(
        sample,
        datetime.combine(fifth_day, datetime.min.time()) + timedelta(hours=21),
        is_sample=True,
    )

    assert borders(client)["first-steps"]["unlocked_workout_id"] == ids[-1]


def test_a_badge_links_to_the_workout_that_earned_it(client):
    workout(client, START, BENCH, [{"weight_kg": 60, "reps": 5}])
    record = workout(client, START + timedelta(days=2), BENCH, [{"weight_kg": 65, "reps": 5}])
    logged_cardio(client, START + timedelta(days=3), "Run", 30, distance_km=5.2)

    badges = listing(client)
    assert badges["first-pr"]["earned_workout_id"] == record["id"]
    assert badges["first-5k"]["earned_on"] == str(START + timedelta(days=3))
    assert badges["first-5k"]["earned_workout_id"] is None
    assert badges["first-half"]["earned_workout_id"] is None


def test_a_friend_sees_no_workout_links_in_the_collection(client, other_client):
    share(client)
    share(other_client)
    befriend(other_client, client)
    week(client, 5)

    response = other_client.get(f"/api/sharing/profiles/{client.user['id']}/collection")
    assert response.status_code == 200, response.text
    collection = response.json()
    first_steps = next(item for item in collection["borders"] if item["key"] == "first-steps")
    assert first_steps["unlocked"]
    assert "unlocked_workout_id" not in first_steps
    assert all("earned_workout_id" not in badge for badge in collection["badges"])


# What deleting a workout costs.


def test_deleting_the_only_workout_at_a_lift_target_costs_its_border(client):
    set_sex(client, "male")
    target = BORDERS_BY_KEY["bench-club-1"].target_for("male")
    light = workout(client, START, BENCH, [{"weight_kg": target - 10, "reps": 5}])["id"]
    heavy = workout(client, START + timedelta(days=2), BENCH, [{"weight_kg": target, "reps": 3}])
    assert borders(client)["bench-club-1"]["unlocked"]

    assert impact(client, heavy["id"]) == ["bench-club-1"]
    assert impact(client, light) == []

    # A second workout at the target holds the border up on its own.
    workout(client, START + timedelta(days=4), BENCH, [{"weight_kg": target, "reps": 2}])
    assert impact(client, heavy["id"]) == []


def test_deleting_a_day_from_the_middle_of_a_streak_breaks_it(client):
    ids = week(client, 7)
    assert borders(client)["seven-straight"]["unlocked"]

    assert impact(client, ids[3]) == ["seven-straight"]


def test_deleting_a_workout_that_drops_a_total_below_its_target_costs_the_border(client):
    ids = week(client, 5)
    assert wear(client, "first-steps").status_code == 200

    response = client.get(f"/api/workouts/{ids[0]}/border-impact")
    assert response.status_code == 200, response.text
    assert response.json() == {
        "borders": [
            {"key": "first-steps", "name": "First Steps", "rarity": "common", "worn": True}
        ],
        "badges": [],
    }


def test_deleting_the_workout_behind_a_badge_costs_the_badge(client):
    first = workout(client, START, "Pull-up", [{"reps": 3}])["id"]
    second = workout(client, START + timedelta(days=2), "Pull-up", [{"reps": 5}])["id"]
    assert (
        client.put("/api/profile/badges/pins", json={"badges": ["first-pull-up"]}).status_code
        == 200
    )

    # Another pull-up day still earns First Pull-up, so deleting either costs nothing alone.
    response = client.get(f"/api/workouts/{first}/border-impact")
    assert [badge["key"] for badge in response.json()["badges"]] == []
    client.delete(f"/api/workouts/{first}")
    response = client.get(f"/api/workouts/{second}/border-impact")
    assert response.json()["badges"] == [
        {
            "key": "first-pull-up",
            "name": "First Pull-up",
            "kind": "badge",
            "family": None,
            "tier": None,
            "pinned": True,
        }
    ]
    # Deleting it takes the badge, and its pin, away.
    client.delete(f"/api/workouts/{second}")
    assert listing(client)["first-pull-up"]["earned_on"] is None
    assert client.get("/api/auth/me").json()["profile_badges"] == []


def test_nothing_is_lost_while_another_workout_still_qualifies(client):
    ids = [workout(client, START + timedelta(days=2 * offset))["id"] for offset in range(6)]
    assert borders(client)["first-steps"]["unlocked"]

    assert impact(client, ids[2]) == []


def test_another_accounts_workout_is_not_found(client, other_client):
    theirs = workout(other_client, START)["id"]

    assert client.get(f"/api/workouts/{theirs}/border-impact").status_code == 404
    assert client.get("/api/workouts/missing/border-impact").status_code == 404


def lifts(test_client: TestClient, day: date, bench: float, squat: float, deadlift: float) -> str:
    response = test_client.post(
        "/api/workouts",
        json={
            "name": "Three lifts",
            "workout_date": str(day),
            "category": "full_body",
            "movements": [
                {"exercise_id": named(test_client, name)["id"], "sets": [sets]}
                for name, sets in (
                    (BENCH, {"weight_kg": bench, "reps": 3}),
                    (SQUAT, {"weight_kg": squat, "reps": 3}),
                    (DEADLIFT, {"weight_kg": deadlift, "reps": 3}),
                )
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_record_borders_read_the_records_as_deleting_would_rebuild_them(client):
    baseline = lifts(client, START, 60, 80, 100)
    records = lifts(client, START + timedelta(days=7), 70, 90, 110)
    assert borders(client)["hat-trick"]["unlocked"]
    # Without the baseline, the record day is the first try at each lift: no PRs at all.
    assert impact(client, baseline) == ["hat-trick"]
    assert impact(client, records) == ["hat-trick"]

    # A later workout between the two becomes three PRs once the record day is gone.
    lifts(client, START + timedelta(days=14), 65, 85, 105)
    assert impact(client, records) == []
    assert impact(client, baseline) == ["hat-trick"]


def test_a_sample_workout_does_not_stand_in_for_a_deleted_record_day(client):
    lifts(client, START, 60, 80, 100)
    records = lifts(client, START + timedelta(days=7), 70, 90, 110)
    sample = lifts(client, START + timedelta(days=14), 65, 85, 105)
    assert impact(client, records) == []

    saved_at(sample, datetime.combine(START, datetime.min.time()), is_sample=True)
    assert impact(client, records) == ["hat-trick"]


def test_the_check_loads_no_workout_but_the_deleted_one(client):
    lifts(client, START, 60, 80, 100)
    records = lifts(client, START + timedelta(days=7), 70, 90, 110)
    loaded: list[WorkoutSet] = []

    def count(item: WorkoutSet, _context) -> None:
        loaded.append(item)

    event.listen(WorkoutSet, "load", count)
    try:
        assert impact(client, records) == ["hat-trick"]
    finally:
        event.remove(WorkoutSet, "load", count)
    assert len(loaded) == 3


def test_the_answer_holds_when_workouts_change_between_the_checks_reads(client):
    """Another request may save or delete a workout between any two of the check's reads. Here
    it swaps two for new ones: a sample that would keep the border up if it counted, and a light
    workout that holds no record."""
    lifts(client, START, 60, 80, 100)
    records = lifts(client, START + timedelta(days=7), 70, 90, 110)
    exercise_ids = [named(client, name)["id"] for name in (BENCH, SQUAT, DEADLIFT)]

    def swap_workouts() -> None:
        with SessionLocal() as db:
            db.execute(delete(TrainingWorkout).where(TrainingWorkout.name == "Swapped"))
            db.add_all(
                TrainingWorkout(
                    user_id=client.user["id"],
                    name="Swapped",
                    workout_date=START + timedelta(days=14),
                    category=WorkoutCategory.FULL_BODY,
                    is_sample=is_sample,
                    movements=[
                        WorkoutMovement(
                            exercise_id=exercise_id,
                            order_index=order,
                            sets=[WorkoutSet(order_index=0, weight_kg=kg, reps=3)],
                        )
                        for order, (exercise_id, kg) in enumerate(
                            zip(exercise_ids, weights, strict=True)
                        )
                    ],
                )
                for is_sample, weights in ((True, (65, 85, 105)), (False, (40, 60, 80)))
            )
            db.commit()

    swap_workouts()
    statements = swap_after = 0

    def after_statement(*_) -> None:
        nonlocal statements
        statements += 1
        if statements == swap_after:
            swap_workouts()

    event.listen(engine, "after_cursor_execute", after_statement)
    try:
        while statements >= swap_after:
            statements = 0
            swap_after += 1
            assert impact(client, records) == ["hat-trick"], f"swapped after {swap_after}"
    finally:
        event.remove(engine, "after_cursor_execute", after_statement)
    assert swap_after > 10


def test_sample_and_future_workouts_cost_nothing(client):
    ids = week(client, 5)
    future = workout(client, date.today() + timedelta(days=3))["id"]
    sample = workout(client, START + timedelta(days=9))["id"]
    saved_at(sample, datetime.combine(START, datetime.min.time()), is_sample=True)
    assert borders(client)["first-steps"]["unlocked"]

    assert impact(client, future) == []
    assert impact(client, sample) == []
    assert impact(client, ids[1]) == ["first-steps"]


def test_worn_lift_links_to_its_own_workout_and_disappears_for_friends(client, other_client):
    from test_sharing import profile

    set_sex(client, "male")
    share(client, visibility="public")
    share(other_client)
    heavy = workout(client, START, sets=[{"weight_kg": 160, "reps": 1}])["id"]
    workout(client, START, SQUAT)
    assert wear(client, "bench-club-5").status_code == 200
    assert borders(client)["bench-club-5"]["unlocked_workout_id"] == heavy
    assert client.delete(f"/api/workouts/{heavy}").status_code == 204
    assert profile(other_client, client).json()["profile_border"] is None
    assert client.get("/api/profile/borders").json()["selected"] is None


def test_first_cardio_pr_counts_and_is_checked_before_delete(client):
    from test_cardio_records import log

    first = log(client, "Running", [{"duration_seconds": 1800, "distance_km": 5}], str(START))
    second = log(
        client,
        "Running",
        [{"duration_seconds": 2160, "distance_km": 7.2}],
        str(START + timedelta(days=1)),
    )
    assert listing(client)["first-pr"]["earned_workout_id"] == second["id"]
    assert borders(client)["record-breaker-1"]["progress"]["current"] == 0
    for row in [first, second]:
        lost = client.get("/api/workouts/" + row["id"] + "/border-impact").json()["badges"]
        assert "first-pr" in [item["key"] for item in lost]


def test_deleting_an_imported_lift_costs_the_border_it_earned(client):
    from test_profile_borders import import_csv

    set_sex(client, "male")
    day = date.today() - timedelta(days=30)
    imported = import_csv(client, f"{day.isoformat()},{DEADLIFT},230,,1,90,,,FALSE\n")
    assert borders(client)["deadlift-club-4"]["unlocked"]
    assert "deadlift-club-4" in impact(client, imported[0]["id"])


def test_deleting_an_imported_timed_workout_costs_the_hours_border_it_earned(client):
    from test_workout_app_import import STRONG, csv_file, strong_row, upload

    start = date.today() - timedelta(days=20)
    rows = [
        strong_row(
            Date=f"{(start + timedelta(days=day)).isoformat()} 08:30:00",
            **{"Workout Name": f"Session {day}", "Duration": "2h 0m"},
        )
        for day in range(12)
    ]
    crossing_day = start + timedelta(days=12)
    rows.append(
        strong_row(
            Date=f"{crossing_day.isoformat()} 08:30:00",
            **{"Workout Name": "Session 12", "Duration": "1h 0m"},
        )
    )
    assert upload(client, csv_file(STRONG, *rows), "strong").status_code == 201
    assert borders(client)["on-the-clock"]["unlocked"]
    crossing = next(
        item
        for item in client.get("/api/workouts").json()
        if item["workout_date"] == str(crossing_day)
    )
    assert "on-the-clock" in impact(client, crossing["id"])
