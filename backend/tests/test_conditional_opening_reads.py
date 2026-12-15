"""The other opening reads answer If-None-Match, and each ETag follows its inputs."""

from __future__ import annotations

import pytest
from test_read_cache import assert_not_modified, bench_id, fresh_etag, log_bench

from app import read_cache


@pytest.fixture(autouse=True)
def cleared_cache():
    read_cache.cache.clear()
    yield
    read_cache.cache.clear()


def bench_workout(client, weight: float, day: str) -> dict:
    return {
        "name": "Push",
        "workout_date": day,
        "category": "push",
        "movements": [
            {"exercise_id": bench_id(client), "sets": [{"weight_kg": weight, "reps": 5}]}
        ],
    }


def save_workout(client):
    return client.post("/api/workouts", json=bench_workout(client, 110, "2026-01-12"))


def save_measurement(client):
    return client.post(
        "/api/body-measurements", json={"measurement_date": "2026-01-02", "weight_kg": 80}
    )


def save_cardio(client):
    return client.post(
        "/api/cardio",
        json={
            "session_date": "2026-01-06",
            "activity_type": "Cycling",
            "duration_minutes": 30,
            "zone": "Zone 2",
        },
    )


def save_exercise(client):
    return client.post(
        "/api/exercises",
        json={"name": "Banded Press Variation", "category": "push", "muscle_group": "Chest"},
    )


def save_block(client):
    return client.post("/api/training-blocks", json={"name": "Base", "start_date": "2026-01-01"})


# Each read with the changes that must give it a new ETag.
READS = {
    "/api/exercises": [save_exercise],
    "/api/body-measurements": [save_measurement],
    "/api/cardio": [save_cardio, save_measurement],
    "/api/workouts/snapshot?start=2026-01-01": [save_workout],
    "/api/calendar?start=2026-01-01&end=2026-01-31": [save_workout, save_measurement],
    "/api/progress": [save_workout, save_exercise],
    "/api/progress/{bench}": [save_workout, save_block],
    "/api/training-blocks": [save_block, save_workout],
}


@pytest.mark.parametrize("template", READS)
def test_each_read_answers_304_until_its_data_changes(client, template):
    log_bench(client, 100)
    path = template.format(bench=bench_id(client))
    first = client.get(path)
    assert first.status_code == 200, first.text
    etag = first.headers["etag"]
    assert first.headers["cache-control"] == "private, no-cache"
    assert_not_modified(client, path, etag)
    assert client.get(path).content == first.content
    etags = [etag]
    for change in READS[template]:
        assert change(client).status_code < 300
        etag = fresh_etag(client, path)
        assert etag not in etags, change.__name__
        etags.append(etag)


def test_a_partners_new_name_moves_the_snapshot(client, other_client):
    # Train together partners appear by name and photo: account changes move every key.
    log_bench(client, 100)
    path = "/api/workouts/snapshot?start=2026-01-01"
    etag = fresh_etag(client, path)
    renamed = other_client.patch("/api/profile", json={"display_name": "Renamed partner"})
    assert renamed.status_code == 200, renamed.text
    assert fresh_etag(client, path) != etag


def test_another_accounts_training_leaves_the_key(client, other_client):
    log_bench(client, 100)
    path = "/api/workouts/snapshot?start=2026-01-01"
    etag = fresh_etag(client, path)
    log_bench(other_client, 90)
    assert_not_modified(client, path, etag)
