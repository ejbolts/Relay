"""The compact window must stand on its own and reconstruct every full workout field."""

from test_read_cache import assert_not_modified, log_bench

PATH = "/api/workouts/snapshot?start=2026-01-01&end=2026-01-31"
COMPACT = PATH + "&compact=1"


def test_compact_window_round_trip_and_revalidation(client, other_client):
    log_bench(client, 70, "2025-12-31")
    log_bench(client, 80)
    log_bench(client, 90, "2026-01-12")
    full = client.get(PATH)
    compact = client.get(COMPACT, headers={"If-None-Match": full.headers["etag"]})
    assert compact.status_code == 200
    assert len(compact.content) < len(full.content)
    tag = compact.headers["etag"]
    assert_not_modified(client, COMPACT, tag)
    assert_not_modified(client, PATH, full.headers["etag"])
    assert client.get(PATH + "&compact=0").content == full.content
    window = compact.json()
    exercises = window.pop("exercises")
    assert len(exercises) == 1
    assert len(window["workouts"]) == 2
    for workout in window["workouts"]:
        for movement in workout["movements"]:
            assert "exercise" not in movement
            movement["exercise"] = exercises[movement.pop("exercise_id")]
    assert window == full.json()
    other = other_client.get(COMPACT, headers={"If-None-Match": tag}).json()
    assert other["exercises"] == {} and other["workouts"] == []
    log_bench(client, 95, "2026-01-31")
    changed = client.get(COMPACT, headers={"If-None-Match": tag})
    assert len(changed.json()["workouts"]) == 3
    assert changed.json()["revision"] != window["revision"]
    assert client.get(COMPACT + "&end=2025-12-01").status_code == 422
