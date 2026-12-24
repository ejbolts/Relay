"""Two exercises of one workout that became one: their sets are joined and it stays editable."""

from uuid import uuid4

import pytest
from test_exercise_merge import custom, merge, official
from test_routines import payload as routine_payload
from test_tracker import upload_machine_photo
from test_workout_type_exercises import BASE as TYPE_EXERCISES

from app import repeated_exercise_repair
from app.database import SessionLocal
from app.derived_data import FINGERPRINT_KEY
from app.models import CardioSession, ServerSetting, WorkoutMovement
from app.repeated_exercise_repair import join_earlier_merges
from app.repeated_exercises import MOVEMENT_LIMITS, joined_notes
from app.tracker import sync_all_workout_cardio_sessions


def sets(*weights, **extra):
    return [{"weight_kg": weight, "reps": 10, "completed": True, **extra} for weight in weights]


def workout(*movements, **changes):
    return {
        "name": "Chest day",
        "workout_date": "2026-11-02",
        "category": "push",
        "movements": [
            {"exercise_id": exercise["id"], **(rows if isinstance(rows, dict) else {"sets": rows})}
            for exercise, rows in movements
        ],
        **changes,
    }


def save(client, *movements, **changes):
    response = client.post("/api/workouts", json=workout(*movements, **changes))
    assert response.status_code == 201, response.text
    return response.json()


def edited(saved, **changes):
    """What an app sends after opening a saved workout and changing its name."""
    return {
        "name": "Chest day, corrected",
        "workout_date": saved["workout_date"],
        "category": saved["category"],
        "movements": [
            {
                "exercise_id": movement["exercise"]["id"],
                "notes": movement["notes"],
                "machine_photo_ids": [photo["id"] for photo in movement["machine_photos"]],
                "machine_settings": movement["machine_settings"],
                "superset_key": movement["superset_group_id"],
                "sets": [
                    {key: item[key] for key in item if key not in ("id", "order_index")}
                    for item in movement["sets"]
                ],
            }
            for movement in saved["movements"]
        ],
        **changes,
    }


def shape(saved):
    return [
        (movement["exercise"]["name"], [item["weight_kg"] for item in movement["sets"]])
        for movement in saved["movements"]
    ]


def read(client, saved):
    return client.get(f"/api/workouts/{saved['id']}").json()


def doubled(saved, exercise):
    """Turn every movement into one exercise, as a merge left them before they were joined."""
    with SessionLocal() as db:
        for row in db.query(WorkoutMovement).filter_by(workout_id=saved["id"]):
            row.exercise_id = exercise["id"]
        for row in db.query(CardioSession).filter_by(source_workout_id=saved["id"]):
            row.source_exercise_id = exercise["id"]
        db.commit()


def test_a_merge_joins_both_exercises_of_a_workout_and_it_can_still_be_edited(client):
    source, target, other = custom(client), official(client), official(client, "Overhead Press")
    save(client, (target, sets(40)), workout_date="2026-10-01")
    saved = save(
        client,
        (target, {"notes": "Slow", "sets": sets(60, 70)}),
        (other, sets(40)),
        (source, {"notes": "Wide grip", "sets": sets(50, 90)}),
    )
    set_ids = [item["id"] for index in (0, 2) for item in saved["movements"][index]["sets"]]

    assert merge(client, source, target).status_code == 200

    after = read(client, saved)
    assert shape(after) == [(target["name"], [60, 70, 50, 90]), (other["name"], [40])]
    first = after["movements"][0]
    assert [item["id"] for item in first["sets"]] == set_ids
    assert [item["order_index"] for item in first["sets"]] == [0, 1, 2, 3]
    assert first["notes"] == "Slow\nWide grip"
    records = client.get("/api/personal-records").json()
    # The best set, 90 kg for 10, came from the exercise that is gone.
    assert max(item["value"] for item in records) == 120
    response = client.put(f"/api/workouts/{saved['id']}", json=edited(after))
    assert response.status_code == 200, response.text
    assert response.json()["name"] == "Chest day, corrected"
    assert shape(response.json()) == shape(after)


def test_each_set_keeps_its_machine(client):
    source, target = custom(client), official(client)
    mine = upload_machine_photo(client, source["id"], "Sample cable machine", "blue")
    rack = upload_machine_photo(client, target["id"], "Sample rack", "red")
    saved = save(
        client,
        (
            target,
            {
                "machine_photo_ids": [rack["id"]],
                "machine_settings": [{"name": "Seat", "value": "3"}],
                "sets": sets(60),
            },
        ),
        (
            source,
            {
                "machine_photo_ids": [mine["id"]],
                "machine_settings": [
                    {"name": "Seat", "value": "5"},
                    {"name": "Back", "value": "2"},
                ],
                "sets": sets(50),
            },
        ),
    )
    draft = edited(saved, client_session_id=str(uuid4()))

    assert merge(client, source, target).status_code == 200

    # The saved workout, and one that was still open with both exercises when they were merged.
    for joined in (
        read(client, saved),
        client.post("/api/workouts", json=draft).json(),
    ):
        [movement] = joined["movements"]
        assert {photo["id"] for photo in movement["machine_photos"]} == {rack["id"], mine["id"]}
        assert [item["machine_photo_id"] for item in movement["sets"]] == [rack["id"], mine["id"]]
        assert [(item["name"], item["value"]) for item in movement["machine_settings"]] == [
            ("Seat", "3"),
            ("Back", "2"),
        ]


def test_a_machine_is_not_given_to_the_other_exercises_sets(client):
    source, target = custom(client), official(client)
    rack = upload_machine_photo(client, target["id"], "Sample rack", "red")
    data = workout(
        (source, sets(50)), (target, {"machine_photo_ids": [rack["id"]], "sets": sets(60)})
    )
    saved = client.post("/api/workouts", json=data).json()
    assert merge(client, source, target).status_code == 200
    for joined in (read(client, saved), client.post("/api/workouts", json=data).json()):
        [movement] = joined["movements"]
        assert [item["machine_photo_id"] for item in movement["sets"]] == [None, rack["id"]]


def test_a_workout_that_already_has_an_exercise_twice_is_joined_when_it_is_saved(client):
    source, target = custom(client), official(client)
    saved = save(client, (target, sets(60)), (source, sets(50)))
    doubled(saved, target)
    before = read(client, saved)
    assert len(before["movements"]) == 2
    response = client.put(
        f"/api/workouts/{saved['id']}",
        json=edited(before, base_revision=before["revision"]),
    )
    assert response.status_code == 200, response.text
    assert shape(response.json()) == [(target["name"], [60, 50])]


def new_release():
    with SessionLocal() as db:
        db.query(ServerSetting).filter_by(key=FINGERPRINT_KEY).delete()
        db.commit()


def test_the_next_start_of_a_new_release_joins_what_was_left_double(client):
    source, target = custom(client), official(client)
    saved = save(client, (target, sets(60)), (source, sets(50)))
    doubled(saved, target)
    untouched = read(client, save(client, (target, sets(70)), workout_date="2026-11-03"))
    revision = client.get("/api/workouts/revision").json()
    with SessionLocal() as db:
        assert join_earlier_merges(db) == 0
    new_release()
    with SessionLocal() as db:
        assert join_earlier_merges(db) == 1
    after = read(client, saved)
    assert shape(after) == [(target["name"], [60, 50])]
    assert after["revision"] == saved["revision"]
    assert read(client, untouched) == untouched
    assert client.get("/api/workouts/revision").json() != revision


def test_a_start_that_was_interrupted_goes_on_with_the_rest(client, monkeypatch):
    source, target = custom(client), official(client)
    days = [
        save(client, (target, sets(60)), (source, sets(50)), workout_date=f"2026-11-0{day}")
        for day in range(1, 4)
    ]
    for saved in days:
        doubled(saved, target)
    monkeypatch.setattr(repeated_exercise_repair, "JOINED_AT_ONCE", 1)
    join, calls = repeated_exercise_repair.join_repeated_exercises, []

    def stops_in_the_second(*args):
        calls.append(args)
        join(*args)
        if len(calls) == 2:
            raise RuntimeError("The server was stopped.")

    new_release()
    monkeypatch.setattr(repeated_exercise_repair, "join_repeated_exercises", stops_in_the_second)
    with SessionLocal() as db, pytest.raises(RuntimeError):
        join_earlier_merges(db)
    assert sorted(len(read(client, saved)["movements"]) for saved in days) == [1, 2, 2]

    monkeypatch.setattr(repeated_exercise_repair, "join_repeated_exercises", join)
    for left in (2, 0):
        with SessionLocal() as db:
            assert join_earlier_merges(db) == left
    for saved in days:
        assert shape(read(client, saved)) == [(target["name"], [60, 50])]


def test_a_later_merge_joins_what_an_earlier_one_left_double(client):
    source, target = custom(client), official(client)
    saved = save(client, (target, sets(60)), (source, sets(50)))
    doubled(saved, target)
    assert merge(client, source, target).status_code == 200
    assert shape(read(client, saved)) == [(target["name"], [60, 50])]


def test_a_workout_in_progress_with_both_exercises_can_be_finished_and_sent_again(client):
    source, target = custom(client), official(client)
    assert merge(client, source, target).status_code == 200
    data = workout((source, sets(50)), (target, sets(60)), client_session_id=str(uuid4()))
    first, again = (client.post("/api/workouts", json=data) for _ in range(2))
    assert first.status_code == 201, first.text
    assert shape(first.json()) == [(target["name"], [50, 60])]
    assert again.status_code in (200, 201), again.text
    assert again.json()["id"] == first.json()["id"]


@pytest.mark.parametrize("third", [False, True])
def test_a_superset_needs_two_exercises_after_the_merge(client, third):
    source, target, other = custom(client), official(client), official(client, "Overhead Press")
    data = workout(
        (target, {"superset_key": "a", "sets": sets(60)}),
        (source, {"superset_key": "a", "sets": sets(50)}),
        (other, {"superset_key": "a" if third else None, "sets": sets(40)}),
    )
    saved = client.post("/api/workouts", json=data).json()
    assert merge(client, source, target).status_code == 200
    for joined in (read(client, saved), client.post("/api/workouts", json=data).json()):
        groups = [movement["superset_group_id"] for movement in joined["movements"]]
        assert len(groups) == 2
        assert (groups[0] is not None and groups[0] == groups[1]) if third else groups == [None] * 2
        response = client.put(f"/api/workouts/{joined['id']}", json=edited(joined))
        assert response.status_code == 200, response.text


def test_two_that_do_not_fit_in_one_exercise_stay_apart_and_editable(client):
    source, target = custom(client), official(client)
    saved = save(client, (target, sets(*[60] * 60)), (source, sets(*[50] * 40)))
    doubled(saved, target)
    with SessionLocal() as db:
        movement = db.query(WorkoutMovement).filter_by(workout_id=saved["id"], order_index=1).one()
        movement.notes = "n" * MOVEMENT_LIMITS["notes"]
        db.query(WorkoutMovement).filter_by(workout_id=saved["id"], order_index=0).one().notes = "m"
        db.commit()
    assert merge(client, source, target).status_code == 200
    after = read(client, saved)
    assert [len(movement["sets"]) for movement in after["movements"]] == [60, 40]
    response = client.put(f"/api/workouts/{saved['id']}", json=edited(after))
    assert response.status_code == 200, response.text
    assert [len(movement["sets"]) for movement in response.json()["movements"]] == [60, 40]


def test_notes_are_joined_once():
    assert joined_notes("Slow", None, "Slow") == "Slow"
    assert joined_notes(None, None) is None


def cardio_workout(client):
    source = custom(client, "My run", kind="cardio", category="cardio")
    target = official(client, "Running")
    run = [{"duration_seconds": 1200, "distance_km": 4, "completed": True}]
    walk = [{"duration_seconds": 600, "distance_km": 1, "completed": True}]
    saved = save(client, (target, run), (source, walk), category="cardio")
    with SessionLocal() as db:
        for row in db.query(CardioSession).filter_by(source_workout_id=saved["id"]):
            first = row.source_movement_index == 0
            row.average_mets, row.elevation_gain_m = (9, 30) if first else (6, 12)
        db.commit()
    return source, target, saved


def cardio_rows(saved):
    with SessionLocal() as db:
        return [
            (row.duration_minutes, row.distance_km, row.average_mets, row.elevation_gain_m)
            for row in db.query(CardioSession)
            .filter_by(source_workout_id=saved["id"])
            .order_by(CardioSession.source_movement_index)
        ]


def test_cardio_of_both_exercises_becomes_one_session(client):
    source, target, saved = cardio_workout(client)
    assert merge(client, source, target).status_code == 200
    assert cardio_rows(saved) == [(30, 5, 8, 42)]


def test_cardio_that_is_already_double_keeps_its_numbers_until_it_is_joined(client):
    _, target, saved = cardio_workout(client)
    doubled(saved, target)
    for _ in range(2):
        with SessionLocal() as db:
            sync_all_workout_cardio_sessions(db, client.user["id"])
            db.commit()
        assert cardio_rows(saved) == [(20, 4, 9, 30), (10, 1, 6, 12)]
    response = client.put(f"/api/workouts/{saved['id']}", json=edited(read(client, saved)))
    assert response.status_code == 200, response.text
    assert cardio_rows(saved) == [(30, 5, 8, 42)]


def test_splits_and_workout_types_plan_the_exercise_once(client):
    source, target = custom(client), official(client)
    planned = [
        {"exercise_id": target["id"], "sets": [{"weight_kg": 60, "reps": 10}]},
        {
            "exercise_id": source["id"],
            "sets": [{"weight_kg": 50, "reps": 12}],
            "rep_range": {"min": 8, "max": 12},
        },
    ]
    routine = routine_payload(client)
    routine["days"][0]["movements"] = planned
    split = client.post("/api/routines", json=routine)
    assert split.status_code == 201, split.text
    saved = client.put(f"{TYPE_EXERCISES}/upper", json={"movements": planned})
    assert saved.status_code == 200, saved.text

    assert merge(client, source, target).status_code == 200

    days = next(
        item for item in client.get("/api/routines").json() if item["id"] == split.json()["id"]
    )["days"]
    [upper] = client.get(TYPE_EXERCISES).json()
    for movements in (days[0]["movements"], upper["movements"]):
        [movement] = movements
        assert movement["exercise_id"] == target["id"]
        assert [item["reps"] for item in movement["sets"]] == [10, 12]
        assert movement["rep_range"] == {"min": 8, "max": 12}
