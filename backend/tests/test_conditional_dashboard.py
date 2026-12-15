"""The dashboard answers If-None-Match, and its ETag follows every input."""

from __future__ import annotations

import pytest
from test_read_cache import assert_not_modified, bench_id, fresh_etag, log_bench
from test_training_split import split_payload

from app import read_cache

DASHBOARD = "/api/dashboard?calendar_start=2026-01-01&on_date=2026-01-07"


@pytest.fixture(autouse=True)
def cleared_cache():
    read_cache.cache.clear()
    yield
    read_cache.cache.clear()


def test_dashboard_answers_304_until_an_input_changes(client):
    log_bench(client, 100)
    first = client.get(DASHBOARD)
    etag = first.headers["etag"]
    assert_not_modified(client, DASHBOARD, etag)
    assert client.get(DASHBOARD).content == first.content
    etags = [etag]

    def changes(make_change) -> None:
        assert make_change().status_code < 300
        etag = fresh_etag(client, DASHBOARD)
        assert etag not in etags
        etags.append(etag)

    # A workout, a bodyweight, cardio, the week's start, cardio goals, a split, a workout type.
    changes(
        lambda: client.post(
            "/api/workouts",
            json={
                "name": "Push",
                "workout_date": "2026-01-06",
                "category": "push",
                "movements": [
                    {"exercise_id": bench_id(client), "sets": [{"weight_kg": 110, "reps": 5}]}
                ],
            },
        )
    )
    changes(
        lambda: client.post(
            "/api/body-measurements", json={"measurement_date": "2026-01-02", "weight_kg": 80}
        )
    )
    changes(
        lambda: client.post(
            "/api/cardio",
            json={
                "session_date": "2026-01-06",
                "activity_type": "Cycling",
                "duration_minutes": 30,
                "zone": "Zone 2",
            },
        )
    )
    preferences = client.get("/api/training-preferences").json()
    changes(
        lambda: client.put(
            "/api/training-preferences", json={**preferences, "zone2_goal_minutes": 90}
        )
    )
    changes(lambda: client.put("/api/training-split", json=split_payload("upper", "lower", None)))
    changes(lambda: client.post("/api/workout-types", json={"name": "Arms", "color": "#a855f7"}))
    assert client.get(DASHBOARD).json()["training_split"]["name"] == "My split"


def test_the_day_is_part_of_the_key(client):
    log_bench(client, 100)
    etag = fresh_etag(client, DASHBOARD)
    tomorrow = "/api/dashboard?calendar_start=2026-01-01&on_date=2026-01-08"
    assert fresh_etag(client, tomorrow) != etag
    assert client.get(tomorrow, headers={"If-None-Match": etag}).status_code == 200
    # Without on_date it counts from the server's today, which every key holds
    # (test_read_cache.test_a_new_day_or_process_changes_the_key).
