"""Two sessions of one day in the order they were done, everywhere a member sees them (see
app.workout_order). Records stay in the order sessions were saved."""

from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta
from itertools import permutations
from pathlib import Path
from types import SimpleNamespace

import pytest
from test_exercise_library import exercise
from test_sharing import befriend, share
from test_tracker import upload_machine_photo

from app.database import SessionLocal
from app.models import (
    MachinePhoto,
    TrainingWorkout,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
)
from app.training_metrics import rebuild_personal_records
from app.workout_order import newest_first, oldest_first

CASES = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "workoutOrderCases.json").read_text("utf-8")
)
YESTERDAY = date.today() - timedelta(days=1)
DAY_BEFORE = date.today() - timedelta(days=2)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_shared_cases(case):
    sessions = [
        SimpleNamespace(
            id=session_id,
            workout_date=date.fromisoformat(day),
            start_time=time.fromisoformat(start) if start else None,
            created_at=datetime.fromisoformat(saved),
        )
        for session_id, day, start, saved in case["sessions"]
    ]
    for given in permutations(sessions):
        assert oldest_first(given) == sessions
        assert newest_first(given) == sessions[::-1]


def session_id(name: str) -> str:
    return f"{name}-0000-4000-8000-000000000000"


def save(
    client, name, letter, day, start, saved_at, weight_kg, photo_id=None, reps=5, **fields
) -> str:
    """A session with an id of our choice, saved at a time of our choice."""
    with SessionLocal() as db:
        workout = TrainingWorkout(
            id=session_id(letter * 8),
            user_id=client.user["id"],
            name=name,
            workout_date=day,
            category=fields.pop("category", WorkoutCategory.PUSH),
            start_time=start,
            end_time=start and start.replace(minute=45),
            created_at=datetime.combine(day, saved_at),
        )
        movement = WorkoutMovement(
            exercise_id=exercise(client, fields.pop("lift", "Barbell Bench Press"))["id"],
            order_index=0,
            sets=[
                WorkoutSet(
                    order_index=0,
                    weight_kg=weight_kg,
                    reps=reps,
                    completed=True,
                    machine_photo_id=photo_id,
                )
            ],
        )
        if photo_id:
            movement.machine_photos.append(db.get(MachinePhoto, photo_id))
        workout.movements.append(movement)
        db.add(workout)
        db.flush()
        rebuild_personal_records(db, client.user["id"])
        db.commit()
        return workout.id


@pytest.fixture
def two_a_day(client):
    """Two days with a morning and an evening session. The first day's morning was typed in after
    the evening; on the second only the ids are the wrong way round."""
    photos = [
        upload_machine_photo(client, exercise(client)["id"], name, colour)["id"]
        for name, colour in (("Home press", "blue"), ("Gym press", "red"))
    ]
    morning, evening = time(7), time(18)
    save(client, "Evening 1", "a", DAY_BEFORE, evening, time(19), 62.5, photos[1])
    save(client, "Morning 1", "b", DAY_BEFORE, morning, time(21), 50, photos[0])
    save(client, "Morning 2", "d", YESTERDAY, morning, time(8), 55, photos[0])
    save(client, "Evening 2", "c", YESTERDAY, evening, time(19), 65, photos[1])
    return photos


NEWEST = ["Evening 2", "Morning 2", "Evening 1", "Morning 1"]


def names(workouts) -> list[str]:
    return [workout["name"] for workout in workouts]


def test_exercise_page_ends_with_the_session_done_last(client, two_a_day):
    lift = exercise(client)["id"]
    progress = client.get(f"/api/progress/{lift}").json()
    assert [point["best_weight_kg"] for point in progress["points"]] == [50, 62.5, 55, 65]
    assert [point["best_weight_kg"] for point in progress["machine_points"]] == [50, 62.5, 55, 65]
    listed = next(row for row in client.get("/api/progress").json() if row["exercise_id"] == lift)
    assert listed["latest_estimated_1rm"] == progress["points"][-1]["estimated_1rm"]


def test_own_lists_and_calendar_start_with_the_session_done_last(client, two_a_day):
    assert names(client.get("/api/workouts").json()) == NEWEST
    assert names(client.get("/api/workouts/snapshot").json()["workouts"]) == NEWEST
    days = client.get("/api/dashboard").json()["heatmap"]
    assert [names(day["workouts"]) for day in reversed(days)] == [NEWEST[:2], NEWEST[2:]]
    week = client.get("/api/calendar", params={"start": str(DAY_BEFORE)}).json()
    assert [names(day["workouts"]) for day in reversed(week)] == [NEWEST[:2], NEWEST[2:]]


def test_last_time_is_the_session_done_last(client, two_a_day):
    lift = exercise(client)["id"]

    def latest(before: date):
        rows = client.get("/api/exercise-history-baselines", params={"before": str(before)}).json()
        found = next(row["latest"] for row in rows if row["exercise_id"] == lift)
        return found["workout_name"], [item["weight_kg"] for item in found["sets"]]

    assert latest(YESTERDAY) == ("Evening 1", [62.5])
    assert latest(date.today()) == ("Evening 2", [65])


def test_last_used_machine_is_that_of_the_session_done_last(client, two_a_day):
    lift, photos = exercise(client)["id"], two_a_day
    client.delete(f"/api/workouts/{session_id('c' * 8)}").raise_for_status()
    client.delete(f"/api/workouts/{session_id('d' * 8)}").raise_for_status()
    used = client.get(f"/api/exercises/{lift}/machine-photos/last-used").json()
    assert [photo["id"] for photo in used] == [photos[1]]
    save(client, "Noon 1", "e", DAY_BEFORE, time(12), time(22), 52.5, photos[1])
    pinned = client.get(f"/api/machine-photos/{photos[1]}/workouts").json()
    assert names(pinned) == ["Evening 1", "Noon 1"]


def test_friends_see_the_session_done_last_first(client, other_client, two_a_day):
    share(client, "public")
    share(other_client, "public")
    befriend(client, other_client)
    profile = f"/api/sharing/profiles/{client.user['id']}/workouts"
    for page in (1, 2, 3, 4):
        offsets = range(0, 4, page)
        feed = [
            item["workout"]
            for offset in offsets
            for item in other_client.get(
                "/api/sharing/timeline", params={"limit": page, "offset": offset}
            ).json()["items"]
        ]
        assert names(feed) == NEWEST
        listed = [
            workout
            for offset in offsets
            for workout in other_client.get(
                profile, params={"limit": page, "offset": offset}
            ).json()["workouts"]
        ]
        assert names(listed) == NEWEST


def test_friends_latest_session_is_the_one_done_last(client, other_client):
    save(client, "Evening", "a", YESTERDAY, time(18), time(19), 60)
    save(client, "Morning", "b", YESTERDAY, time(7), time(21), 50)
    share(client, "public")
    share(other_client, "public")
    befriend(client, other_client)
    feed = other_client.get("/api/sharing/feed").json()
    assert names(item["workout"] for item in feed["items"]) == ["Evening"]
    friends = other_client.get("/api/sharing/friends").json()["friends"]
    assert names(friend["latest"]["workout"] for friend in friends) == ["Evening"]


def test_a_filtered_page_leaves_no_place_for_sessions_it_hides(client, other_client):
    """The evening's push session trades places with the morning's, not with the pull session."""
    save(client, "Evening push", "a", YESTERDAY, time(18), time(19), 60)
    save(client, "Noon pull", "b", YESTERDAY, time(12), time(20), 40, category=WorkoutCategory.PULL)
    save(client, "Morning push", "c", YESTERDAY, time(7), time(21), 50)
    share(client, "public")
    share(other_client, "public")
    path = f"/api/sharing/profiles/{client.user['id']}/workouts"
    pages = [
        other_client.get(path, params={"category": "push", "limit": 1, "offset": offset}).json()
        for offset in range(3)
    ]
    assert [names(page["workouts"]) for page in pages] == [["Evening push"], ["Morning push"], []]
    everything = other_client.get(path).json()["workouts"]
    assert names(everything) == ["Evening push", "Noon pull", "Morning push"]


def test_a_split_follows_the_order_sessions_were_done(client):
    """The evening's was typed in the day after, so it has no start time (see liveWorkoutTimes)."""
    split = {
        "name": "Three days",
        "enabled": True,
        "start_date": str(YESTERDAY),
        "progression": "workouts",
        "steps": [{"workout_type_id": step} for step in ("push", "pull", "lower")],
    }
    assert client.put("/api/training-split", json=split).status_code == 200
    save(client, "Morning", "a", YESTERDAY, time(7), time(8), 60)
    save(client, "Evening", "b", YESTERDAY, None, time(23), 60, category=WorkoutCategory.PULL)
    upcoming = client.get("/api/dashboard", params={"on_date": str(date.today())}).json()
    assert upcoming["recommendation"]["category"] == "lower"


def test_a_friends_calendar_day_has_the_order_of_home(client, other_client):
    """Saved the wrong way round, so the colours of a mixed day would trade places."""
    share(client, "public")
    pull, lower = {"category": WorkoutCategory.PULL}, {"category": WorkoutCategory.LOWER}
    save(client, "Evening", "a", YESTERDAY, time(18), time(19), 60, **lower)
    save(client, "Noon", "b", YESTERDAY, time(12), time(20), 60, **pull)
    save(client, "Morning", "c", YESTERDAY, time(7), time(21), 60)
    shared = other_client.get(f"/api/sharing/profiles/{client.user['id']}").json()
    heatmaps = [shared["consistency"]["heatmap"], client.get("/api/dashboard").json()["heatmap"]]
    for heatmap in heatmaps:
        assert [item["id"] for item in heatmap[-1]["workout_types"]] == ["lower", "pull", "push"]


def test_records_stay_in_the_order_sessions_were_saved(client):
    """The morning's 60 kg was typed in after the evening's 70 kg, so it earned nothing. The order
    of the day doesn't give it a record afterwards, nor take the evening's."""
    lift = exercise(client)["id"]
    save(client, "Start", "a", DAY_BEFORE, time(18), time(19), 50)
    evening = save(client, "Evening", "b", YESTERDAY, time(18), time(19), 70)
    morning = save(client, "Morning", "c", YESTERDAY, time(7), time(21), 60)
    records = client.get("/api/personal-records", params={"exercise_id": lift}).json()
    assert {record["workout_id"] for record in records} == {evening}
    points = client.get(f"/api/progress/{lift}").json()["points"]
    assert [point["workout_id"] for point in points][1:] == [morning, evening]


def test_a_tie_within_a_day_keeps_the_best_set_saved_first(client):
    """100 kg x 11 and 102.5 kg x 10 estimate the same: the first one saved holds the record."""
    lift = exercise(client)["id"]
    evening = save(client, "Evening", "a", YESTERDAY, time(18), time(19), 100, reps=11)
    save(client, "Morning", "b", YESTERDAY, time(7), time(21), 102.5, reps=10)
    rows = client.get("/api/exercise-history-baselines", params={"before": str(date.today())})
    row = next(row for row in rows.json() if row["exercise_id"] == lift)
    assert row["latest"]["workout_id"] == evening
    assert (row["estimate_best"]["weight_kg"], row["estimate_best"]["reps"]) == (100, 11)


def test_a_part_of_a_day_keeps_the_order_of_the_whole_day(client, other_client):
    """An evening session, then an untimed one, then the morning's, saved in that order: morning,
    untimed, evening. A page without the evening's must not turn the other two round."""
    lift = exercise(client)["id"]
    photo = upload_machine_photo(client, lift, "Home press", "blue")["id"]
    other = upload_machine_photo(client, lift, "Gym press", "red")["id"]
    pull = {"category": WorkoutCategory.PULL}
    save(client, "Evening", "a", YESTERDAY, time(18), time(19), 60, **pull, lift="Barbell Row")
    save(client, "Untimed", "b", YESTERDAY, None, time(20), 70, photo)
    save(client, "Morning", "c", YESTERDAY, time(7), time(21), 50, other)
    assert names(client.get("/api/workouts").json()) == ["Evening", "Untimed", "Morning"]

    points = client.get(f"/api/progress/{lift}").json()["points"]
    assert [point["best_weight_kg"] for point in points] == [50, 70]
    listed = next(row for row in client.get("/api/progress").json() if row["exercise_id"] == lift)
    assert listed["latest_estimated_1rm"] == points[-1]["estimated_1rm"]
    used = client.get(f"/api/exercises/{lift}/machine-photos/last-used").json()
    assert [item["id"] for item in used] == [photo]
    share(client, "public")
    share(other_client, "public")
    path = f"/api/sharing/profiles/{client.user['id']}/workouts"
    pages = [
        other_client.get(path, params={"category": "push", "limit": 1, "offset": offset}).json()
        for offset in range(2)
    ]
    assert [names(page["workouts"]) for page in pages] == [["Untimed"], ["Morning"]]
