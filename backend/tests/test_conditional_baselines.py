"""Exercise history baselines answer If-None-Match, and their ETag follows every input."""

from __future__ import annotations

import pytest
from test_read_cache import assert_not_modified, bench_id, fresh_etag, log_bench

from app import read_cache

BASELINES = "/api/exercise-history-baselines?before=2026-03-01"


@pytest.fixture(autouse=True)
def cleared_cache():
    read_cache.cache.clear()
    yield
    read_cache.cache.clear()


def test_baselines_answer_304_until_an_input_changes(client):
    workout = log_bench(client, 100)
    first = client.get(BASELINES)
    etag = first.headers["etag"]
    assert_not_modified(client, BASELINES, etag)
    assert client.get(BASELINES).content == first.content
    etags = [etag]

    def changes(make_change) -> None:
        assert make_change().status_code < 300
        etag = fresh_etag(client, BASELINES)
        assert etag not in etags
        etags.append(etag)

    # A bodyweight (relative strength), a block, a fresh start, a new set, an edit, a delete.
    changes(
        lambda: client.post(
            "/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 80}
        )
    )
    changes(
        lambda: client.post(
            "/api/training-blocks", json={"name": "Base", "start_date": "2026-01-01"}
        )
    )
    changes(
        lambda: client.post("/api/training-blocks/fresh-starts", json={"start_date": "2026-01-02"})
    )
    changes(lambda: client.post("/api/workouts", json=bench_workout(client, 110, "2026-01-12")))
    changes(
        lambda: client.put(
            f"/api/workouts/{workout['id']}", json=bench_workout(client, 105, "2026-01-05")
        )
    )
    changes(lambda: client.delete(f"/api/workouts/{workout['id']}"))
    best = next(item for item in client.get(BASELINES).json() if item["best_weight_kg"])
    assert best["best_weight_kg"] == 110


def test_the_window_is_part_of_the_key(client):
    log_bench(client, 100)
    etag = fresh_etag(client, BASELINES)
    other = "/api/exercise-history-baselines?before=2026-01-06"
    assert fresh_etag(client, other) != etag
    assert client.get(other, headers={"If-None-Match": etag}).status_code == 200


def bench_workout(client, weight: float, day: str) -> dict:
    return {
        "name": "Push",
        "workout_date": day,
        "category": "push",
        "movements": [
            {"exercise_id": bench_id(client), "sets": [{"weight_kg": weight, "reps": 5}]}
        ],
    }
