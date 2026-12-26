"""What the finished-workout pop-up says about a lift is worked out on the phone before the server
has the workout. frontend/src/finishLineCases.json holds the same cases for both:
frontend/src/finishLines.test.ts checks the phone's line, and this file the server's records and
the figures the phone compares with."""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

import pytest
from test_auth import named
from test_profile_borders import weigh_in
from test_tracker import upload_machine_photo

CASES = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "finishLineCases.json").read_text("utf-8")
)
START = date(2026, 1, 5)


def baseline(test_client, exercise_id: str, before: date, **params) -> dict | None:
    listed = test_client.get(
        "/api/exercise-history-baselines", params={"before": str(before), **params}
    ).json()
    return next((item for item in listed if item["exercise_id"] == exercise_id), None)


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_the_server_agrees_with_the_phone(client, case):
    created = client.post(
        "/api/exercises", json={"category": "pull", "muscle_group": "Lats", **case["exercise"]}
    )
    assert created.status_code == 201, created.text
    exercise_id = created.json()["id"]
    used = {entry[2] for sets in case["workouts"] for entry in sets if len(entry) > 2}
    photos = {
        name: upload_machine_photo(client, exercise_id, name, color)
        for name, color in (("home", "#e86f35"), ("travel", "#293d6b"))
        if name in used
    }
    factors = {name: to / at for name, (at, to) in case.get("machines", {}).items()}
    if factors:
        mapping = {
            "enabled": True,
            "reference_machine_id": photos["home"]["id"],
            "machines": [
                {"id": photos[name]["id"], "machine_kg": at, "reference_kg": to}
                for name, (at, to) in case["machines"].items()
            ],
        }
        saved = client.put(f"/api/exercises/{exercise_id}/weight-mapping", json=mapping)
        assert saved.status_code == 200, saved.text

    for index, weight in enumerate(case["bodyweights"]):
        if weight is not None:
            weigh_in(client, START + timedelta(days=index), weight)
    last_day = START + timedelta(days=len(case["workouts"]) - 1)
    for index, sets in enumerate(case["workouts"]):
        response = client.post(
            "/api/workouts",
            json={
                "name": "Pull",
                "workout_date": str(START + timedelta(days=index)),
                "category": "pull",
                "movements": [
                    {
                        "exercise_id": exercise_id,
                        "machine_photo_ids": [
                            photos[name]["id"] for _, _, *on in sets for name in on
                        ],
                        "sets": [
                            {
                                "weight_kg": weight,
                                "reps": reps,
                                "machine_photo_id": photos[on[0]]["id"] if on else None,
                            }
                            for weight, reps, *on in sets
                        ],
                    }
                ],
            },
        )
        assert response.status_code == 201, response.text
        workout_id = response.json()["id"]

    records = client.get("/api/personal-records", params={"workout_id": workout_id}).json()
    mine = [item for item in records if item["workout_id"] == workout_id]
    assert any(item["scope"] == "all_time" for item in mine) is case["record"]

    # What the phone compares with: each machine's multiplier and the best set before this one.
    listed = named(client, case["exercise"]["name"])
    assert listed["machine_factors"] == (
        {photos[name]["id"]: factor for name, factor in factors.items()} if factors else None
    )
    # The phone puts the answer to a change in the place of its own copy.
    starred = client.patch(f"/api/exercises/{exercise_id}/favorite", json={"is_favorite": True})
    assert starred.json()["machine_factors"] == listed["machine_factors"]
    before = baseline(client, exercise_id, last_day, normalised=True)
    if case["best"] is None:
        assert before is None
        return
    measure = "estimate_best" if case["bodyweights"][0] is None else "strength_best"
    best = before[measure]
    assert {key: best[key] for key in ("weight_kg", "reps", "machine_factor")} == {
        "machine_factor": 1,
        **case["best"],
    }


def test_apps_that_do_not_ask_for_normalised_bests_read_weights_as_logged(client):
    """Releases before 1.5.0, and the native app, compare their sets as logged."""
    exercise_id = named(client, "Lat Pulldown")["id"]
    home = upload_machine_photo(client, exercise_id, "Home", "#e86f35")
    travel = upload_machine_photo(client, exercise_id, "Travel", "#293d6b")
    weigh_in(client, START, 80)
    for machine, weight in ((home, 60), (travel, 100)):
        response = client.post(
            "/api/workouts",
            json={
                "name": "Pull",
                "workout_date": str(START),
                "category": "pull",
                "movements": [
                    {
                        "exercise_id": exercise_id,
                        "machine_photo_ids": [machine["id"]],
                        "sets": [{"weight_kg": weight, "reps": 10}],
                    }
                ],
            },
        )
        assert response.status_code == 201, response.text
    before = START + timedelta(days=1)
    as_logged = baseline(client, exercise_id, before)
    assert as_logged["strength_best"]["weight_kg"] == 100

    saved = client.put(
        f"/api/exercises/{exercise_id}/weight-mapping",
        json={
            "enabled": True,
            "reference_machine_id": home["id"],
            "machines": [{"id": travel["id"], "machine_kg": 100, "reference_kg": 50}],
        },
    )
    assert saved.status_code == 200, saved.text
    assert baseline(client, exercise_id, before) == as_logged
    assert (
        baseline(client, exercise_id, before, normalised=True)["strength_best"]["weight_kg"] == 60
    )


def test_the_heaviest_weight_counts_every_set_that_was_lifted(client):
    """The phone says "heaviest yet" only when no older set was heavier, of any kind."""
    exercise_id = named(client, "Lat Pulldown")["id"]

    def log(day: int, **entry) -> dict:
        response = client.post(
            "/api/workouts",
            json={
                "name": "Pull",
                "workout_date": str(START + timedelta(days=day)),
                "category": "pull",
                "movements": [
                    {"exercise_id": exercise_id, "sets": [{"weight_kg": 50, "reps": 5}, entry]}
                ],
            },
        )
        assert response.status_code == 201, response.text
        older = baseline(client, exercise_id, START + timedelta(days=day + 1))
        return {key: older[key] for key in ("best_weight_kg", "heaviest_weight_kg")}

    assert log(0, weight_kg=100, reps=5) == {"best_weight_kg": 100, "heaviest_weight_kg": 100}
    missed = {"weight_kg": 110, "reps": 2, "failed": True, "target_reps": 5}
    assert log(1, **missed) == {"best_weight_kg": 100, "heaviest_weight_kg": 110}
    drop = {"weight_kg": 115, "reps": 2, "set_type": "drop"}
    assert log(2, **drop) == {"best_weight_kg": 100, "heaviest_weight_kg": 115}
    warmup = {"weight_kg": 120, "reps": 1, "set_type": "warmup"}
    assert log(3, **warmup) == {"best_weight_kg": 100, "heaviest_weight_kg": 120}
    # Not lifted: never ticked, or no repetition done.
    for entry in ({"reps": 5, "completed": False}, {"reps": 0, "failed": True, "target_reps": 5}):
        kept = log(4, weight_kg=130, **entry)
        assert kept == {"best_weight_kg": 100, "heaviest_weight_kg": 120}
