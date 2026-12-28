"""The day a skip or its Undo leads to, which the apps also work out by themselves."""

import json
from pathlib import Path

import pytest
from test_training_split import log_workout, recommended, save_split, split_payload

from app.database import SessionLocal
from app.models import UserSetting

SHARED = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "splitPlaceCases.json").read_text("utf-8")
)
TODAY = SHARED["today"]


def move(client, step):
    response = client.put(
        "/api/training-split/position", json={"step": step}, params={"on_date": TODAY}
    )
    assert response.status_code == 200, response.text
    return response


def named(item):
    """Up next as the shared cases write it."""
    if item is None:
        return None
    types = [item["workout_type"], *item["extra_workout_types"]]
    return {
        "category": item["category"],
        "session_name": item["session_name"],
        "reason": item["reason"],
        # What the server says of a removed type is not on screen.
        "types": None if item["needs_split_update"] else [x["name"] for x in types if x],
        "scheduled_date": item["scheduled_date"],
        "is_rest_day": item["is_rest_day"],
        "needs_split_update": item["needs_split_update"],
        "next": named(item["next_training_day"]),
    }


def written(item):
    if item is None:
        return None
    return {
        "types": None,
        "is_rest_day": False,
        "needs_split_update": False,
        **item,
        "next": written(item.get("next")),
    }


@pytest.mark.parametrize("case", SHARED["cases"], ids=lambda case: case["name"])
def test_the_server_stands_where_the_shared_cases_say(client, case):
    # The same cases check splitPlaceOn in frontend/src/splitSkip.test.ts.
    arms = client.post("/api/workout-types", json={"name": "Arms", "color": "#123456"}).json()["id"]
    days = [[arms if item == "Arms" else item for item in day] for day in case["split"]]
    steps = [
        {"workout_type_id": day[0] if day else None, "extra_workout_type_ids": day[1:]}
        for day in days
    ]
    payload = {**split_payload(progression=case["progression"]), "steps": steps}
    assert client.put("/api/training-split", json=payload).status_code == 200
    if case.get("logged"):
        log_workout(client, TODAY, case["split"][0][0])
    for _ in case.get("removed", []):
        assert client.delete(f"/api/workout-types/{arms}").status_code in (200, 204)
    answer = move(client, case["step"]).json()
    recommendation = answer.pop("recommendation")
    assert named(recommendation) == written(case["upNext"])
    assert answer["shift"] == {**case["shift"], "rest_saved": False}
    assert (answer["next_step"], answer["next_date"]) == (
        case.get("next_step"),
        case.get("next_date"),
    )
    # The answer is what Home and the split read next.
    home = client.get("/api/dashboard", params={"on_date": TODAY}).json()
    assert (home["recommendation"], home["training_split"]) == (recommendation, answer)
    assert client.get("/api/training-split", params={"on_date": TODAY}).json() == answer


def routine_split(client):
    bench = next(
        x for x in client.get("/api/exercises").json() if x["name"] == "Barbell Bench Press"
    )
    upper = {"exercise_id": bench["id"], "sets": [{"reps": 8}] * 3}
    routine = client.post(
        "/api/routines",
        json={
            "name": "Upper / Lower",
            "days": [
                {"workout_type_id": "lower", "movements": []},
                {"workout_type_id": "upper", "movements": [upper]},
                {"workout_type_id": None, "movements": []},
            ],
            "schedule": {"start_date": TODAY, "progression": "workouts"},
        },
    )
    assert routine.status_code == 201, routine.text
    return routine.json()


def test_home_brings_every_day_of_the_split_with_its_exercises(client, other_client):
    def days(test_client):
        response = test_client.get("/api/dashboard", params={"on_date": TODAY})
        assert response.status_code == 200, response.text
        return response.json()["split_routine_days"]

    assert days(client) == []
    save_split(client, "push", "pull")
    assert days(client) == []  # Its days start from their workout types.
    routine = routine_split(client)
    assert days(client) == routine["days"]
    # So the day after a skip is known before it: the server names the same one.
    assert move(client, 1).json()["recommendation"]["routine_day"] == routine["days"][1]
    assert days(client) == routine["days"]
    assert days(other_client) == []


def test_home_opens_when_the_routine_of_the_split_is_gone(client):
    routine = routine_split(client)
    with SessionLocal() as db:
        db.delete(db.get(UserSetting, (client.user["id"], "routine:" + routine["id"])))
        db.commit()
    assert recommended(client, TODAY)["routine_day"] is None
    assert move(client, 1).json()["recommendation"]["category"] == "upper"


def test_a_move_reports_the_revision_it_reached(client):
    save_split(client, "push", "pull")
    reported = move(client, 1).headers["X-Workout-Revision"]
    assert client.get("/api/workouts/revision").json()["revision"] == reported
