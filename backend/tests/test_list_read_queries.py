"""Reads of lists stay at a fixed number of queries however long the list is."""

from __future__ import annotations

from datetime import date

from test_auth import named, upload_photo
from test_performance_optimizations import SqlCounter
from test_sharing import share

from app.read_cache import cache as read_cache

LIFTS = [
    "Barbell Bench Press",
    "Back Squat",
    "Deadlift",
    "Overhead Press",
    "Barbell Row",
    "Romanian Deadlift",
]


def save_routine(client, name: str, exercises: list[str]) -> None:
    response = client.post(
        "/api/routines",
        json={
            "name": name,
            "days": [
                {
                    "workout_type_id": "upper",
                    "movements": [
                        {"exercise_id": named(client, exercise)["id"], "sets": [{"reps": 8}]}
                        for exercise in exercises
                    ],
                },
                {"workout_type_id": None, "movements": []},
            ],
        },
    )
    assert response.status_code == 201, response.text


def queries(client, path: str) -> int:
    # Count a full read: with the read cache (#574/#615) a repeated read would be answered from
    # memory with fewer queries.
    read_cache.clear()
    with SqlCounter() as counter:
        response = client.get(path)
    assert response.status_code == 200, response.text
    return counter.count


def test_routines_read_their_exercises_once_however_many_they_hold(client, other_client):
    share(client)
    save_routine(client, "Bench", LIFTS[:1])
    own, friend = "/api/routines", f"/api/routines/profile/{client.user['id']}"
    few = queries(client, own), queries(other_client, friend)

    for index in range(3):
        save_routine(client, f"Full body {index}", LIFTS)
    routines = client.get(own).json()
    assert len(routines) == 4
    assert routines[0]["days"][0]["movements"][0]["exercise"]["muscle_contributions"]
    assert all(
        movement["exercise"]["is_favorite"] is False
        for routine in routines
        for movement in routine["days"][0]["movements"]
    )
    assert (queries(client, own), queries(other_client, friend)) == few


def test_shared_machine_filters_read_merged_photos_in_one_query(client, other_client):
    share(client, "public", share_machine_photos=True)
    share(other_client)
    path = f"/api/sharing/profiles/{client.user['id']}/workout-filters"

    def log_with_photo(exercise: str) -> None:
        exercise_id = named(client, exercise)["id"]
        photo = upload_photo(client, exercise_id, f"{exercise} machine").json()
        response = client.post(
            "/api/workouts",
            json={
                "name": exercise,
                "workout_date": date.today().isoformat(),
                "category": "push",
                "movements": [
                    {
                        "exercise_id": exercise_id,
                        "machine_photo_ids": [photo["id"]],
                        "sets": [{"reps": 5, "weight_kg": 50}],
                    }
                ],
            },
        )
        assert response.status_code == 201, response.text

    log_with_photo(LIFTS[0])
    few = queries(other_client, path)
    for exercise in LIFTS[1:]:
        log_with_photo(exercise)
    assert len(other_client.get(path).json()["machines"]) == len(LIFTS)
    assert queries(other_client, path) == few
