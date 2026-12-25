"""Two exercises of one workout that became one: it stays editable and nothing of it is lost."""

from datetime import date, timedelta
from itertools import permutations
from uuid import uuid4

import pytest
from test_exercise_merge import custom, merge, official
from test_routines import payload as routine_payload
from test_tracker import upload_machine_photo
from test_workout_type_exercises import BASE as TYPE_EXERCISES

from app import tracker
from app.database import SessionLocal
from app.derived_data import FINGERPRINT_KEY, refresh_derived_data
from app.models import CardioSession, ServerSetting, WorkoutMovement
from app.repeated_exercises import JoinRules, with_exercises_once
from app.tracker_schemas import TrainingWorkoutCreate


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
    """Turn every movement into one exercise, as a merge in an earlier release left them."""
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
                    {"name": "Seat", "value": "3"},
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


def machines(saved):
    """What each entry has pinned and what each of its sets was done on."""
    return [
        (
            [photo["id"] for photo in movement["machine_photos"]],
            [item["machine_photo_id"] for item in movement["sets"]],
        )
        for movement in saved["movements"]
    ]


def as_the_app_sends_it(saved, **changes):
    """An edit saved by the web app, which gives a set the only machine its exercise has."""
    data = edited(saved, **changes)
    for movement in data["movements"]:
        if len(movement["machine_photo_ids"]) == 1:
            for item in movement["sets"]:
                item["machine_photo_id"] = (
                    item["machine_photo_id"] or movement["machine_photo_ids"][0]
                )
    return data


@pytest.mark.parametrize("order", list(permutations(("rack", "none", "cable"))))
def test_a_set_done_without_a_machine_never_gets_one(client, order):
    bench, bare, cable_press = official(client), custom(client, "Press"), custom(client, "Cable")
    rack = upload_machine_photo(client, bench["id"], "Sample rack", "red")["id"]
    cable = upload_machine_photo(client, cable_press["id"], "Sample cable", "blue")["id"]
    entries = {
        "rack": (bench, {"machine_photo_ids": [rack], "sets": sets(60)}),
        "none": (bare, sets(50)),
        "cable": (cable_press, {"machine_photo_ids": [cable], "sets": sets(40)}),
    }
    saved = save(client, *(entries[name] for name in order))
    done_on = [item for _, items in machines(saved) for item in items]
    # A workout that is still open, sent by an app of today and by one that names no machines.
    draft = edited(saved, client_session_id=str(uuid4()))
    older = edited(saved, client_session_id=str(uuid4()))
    for movement in older["movements"]:
        for item in movement["sets"]:
            del item["machine_photo_id"]

    def same(now):
        assert [item for _, items in machines(now) for item in items] == done_on
        assert [item["weight_kg"] for m in now["movements"] for item in m["sets"]] == [
            {"rack": 60, "none": 50, "cable": 40}[name] for name in order
        ]
        # The set without a machine is alone, so no app can take the others' for it.
        assert ([], [None]) in machines(now)
        assert len(now["movements"]) == (3 if order[1] == "none" else 2)

    assert merge(client, bare, bench).status_code == 200
    assert machines(read(client, saved)) == machines(saved)
    assert merge(client, cable_press, bench).status_code == 200
    same(read(client, saved))
    response = client.put(
        f"/api/workouts/{saved['id']}", json=as_the_app_sends_it(read(client, saved))
    )
    assert response.status_code == 200, response.text
    same(response.json())
    for data in (draft, older):
        response = client.post("/api/workouts", json=data)
        assert response.status_code == 201, response.text
        same(response.json())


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
    """The first start of a new release works every record and cardio session out again."""
    with SessionLocal() as db:
        db.query(ServerSetting).filter_by(key=FINGERPRINT_KEY).delete()
        db.commit()
        refresh_derived_data(db)


def test_history_an_earlier_release_left_double_stays_until_it_is_edited(client):
    source, target = custom(client), official(client)
    saved = save(client, (target, sets(60)), (source, sets(50)))
    doubled(saved, target)
    before = read(client, saved)
    new_release()
    assert merge(client, source, target).status_code == 200
    assert read(client, saved) == before


def test_a_workout_in_progress_with_both_exercises_can_be_finished_and_sent_again(client):
    source, target = custom(client), official(client)
    assert merge(client, source, target).status_code == 200
    data = workout((source, sets(50)), (target, sets(60)), client_session_id=str(uuid4()))
    first, again = (client.post("/api/workouts", json=data) for _ in range(2))
    assert first.status_code == 201, first.text
    assert shape(first.json()) == [(target["name"], [50, 60])]
    assert again.status_code in (200, 201), again.text
    assert again.json()["id"] == first.json()["id"]


@pytest.mark.parametrize("change", ["finish", "edit"])
def test_exercises_merged_on_another_device_right_before_a_save(client, monkeypatch, change):
    source, target = custom(client), official(client)
    data = workout((source, sets(50)), (target, sets(60)))
    saved = client.post("/api/workouts", json=data).json() if change == "edit" else None
    # The last step of each save before its first write.
    step = "advance_workout_revision" if saved else "check_account_total"
    real, waiting = getattr(tracker, step), [merge]

    def merged_first(*args, **kwargs):
        if waiting:
            assert waiting.pop()(client, source, target).status_code == 200
        return real(*args, **kwargs)

    monkeypatch.setattr(tracker, step, merged_first)
    if saved:
        response = client.put(f"/api/workouts/{saved['id']}", json=edited(saved))
    else:
        response = client.post("/api/workouts", json=data)
    assert response.is_success, response.text
    assert not waiting
    assert shape(read(client, response.json())) == [(target["name"], [50, 60])]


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


def seat(value, weight):
    return {"machine_settings": [{"name": "Seat", "value": value}], "sets": sets(weight)}


@pytest.mark.parametrize(
    "entries",
    [
        [{"notes": "a" * 600, "sets": sets(60)}, {"notes": "b" * 600, "sets": sets(50)}],
        [seat("3", 60), seat("5", 50)],
        [{"superset_key": "a", "sets": sets(60)}, {"superset_key": "b", "sets": sets(50)}],
    ],
    ids=["notes", "machine setting", "supersets"],
)
def test_two_that_one_entry_cannot_hold_stay_two_and_editable(client, other_client, entries):
    app = other_client
    source, target = custom(app), official(app)
    partners = official(app, "Overhead Press"), official(app, "Lat Pulldown")
    data = workout(
        (target, entries[0]),
        (source, entries[1]),
        *(
            (partner, {"superset_key": entry.get("superset_key"), "sets": sets(20)})
            for partner, entry in zip(partners, entries, strict=True)
        ),
    )

    def content(saved):
        """Everything but ids, with supersets as the places of their exercises."""
        groups = [movement["superset_group_id"] for movement in saved["movements"]]
        return [
            {
                "superset": [i for i, group in enumerate(groups) if group and group == own],
                **{key: movement[key] for key in ("notes", "machine_settings")},
                "sets": [(item["weight_kg"], item["reps"]) for item in movement["sets"]],
            }
            for movement, own in zip(saved["movements"], groups, strict=True)
        ]

    created = app.post("/api/workouts", json=data)
    assert created.status_code == 201, created.text
    assert merge(app, source, target).status_code == 200
    finished = app.post("/api/workouts", json=data)
    assert finished.status_code == 201, finished.text
    for saved in (read(app, created.json()), finished.json()):
        assert content(saved) == content(created.json())
        assert [m["exercise"]["id"] for m in saved["movements"][:2]] == [target["id"]] * 2
        response = app.put(f"/api/workouts/{saved['id']}", json=edited(saved))
        assert response.status_code == 200, response.text
        assert content(response.json()) == content(saved)


def test_no_entry_gets_more_sets_than_it_may_have():
    exercise = {"id": "bench"}
    for second, entries in ((40, [100]), (41, [60, 41])):
        payload = TrainingWorkoutCreate.model_validate(
            workout((exercise, sets(*[60] * 60)), (exercise, sets(*[50] * second)))
        )
        saved = with_exercises_once(payload, JoinRules({}))
        assert [len(movement.sets) for movement in saved.movements] == entries


def cardio(minutes, km=None, **extra):
    return [{"duration_seconds": minutes * 60, "distance_km": km, "completed": True, **extra}]


def cardio_workout(client, *entries):
    source = custom(client, "My run", kind="cardio", category="cardio")
    target = official(client, "Running")
    pairs = zip((target, source), entries, strict=True)
    return source, target, save(client, *pairs, category="cardio")


def cardio_rows(saved, *names):
    with SessionLocal() as db:
        return [
            tuple(getattr(row, name) for name in ("duration_minutes", *names))
            for row in db.query(CardioSession)
            .filter_by(source_workout_id=saved["id"])
            .order_by(CardioSession.source_movement_index)
        ]


def type_on_sessions(saved, *values):
    """What **Edit metrics** or an import leaves on a session and not on the sets."""
    with SessionLocal() as db:
        rows = db.query(CardioSession).filter_by(source_workout_id=saved["id"])
        for row, metrics in zip(
            rows.order_by(CardioSession.source_movement_index), values, strict=True
        ):
            for name, value in metrics.items():
                setattr(row, name, value)
        db.commit()


def test_two_cardio_sessions_stay_two_with_their_own_numbers(client):
    source, target, saved = cardio_workout(client, cardio(20, 4), cardio(20, 4))
    metrics = ("calories_kcal", "average_heart_rate_bpm", "average_mets", "elevation_gain_m")
    type_on_sessions(
        saved,
        {},
        {"calories_kcal": 300, "average_heart_rate_bpm": 150, "elevation_gain_m": 30},
    )
    before = cardio_rows(saved, *metrics)
    assert before == [(20, None, None, None, None), (20, 300, 150, None, 30)]

    assert merge(client, source, target).status_code == 200

    # The one without numbers never gets the other's, which would count them twice.
    assert cardio_rows(saved, *metrics) == before
    new_release()
    assert cardio_rows(saved, *metrics) == before
    for _ in range(2):
        response = client.put(f"/api/workouts/{saved['id']}", json=edited(read(client, saved)))
        assert response.status_code == 200, response.text
        assert len(response.json()["movements"]) == 2
        assert cardio_rows(saved, *metrics) == before
    new_release()
    assert cardio_rows(saved, *metrics) == before


def test_each_session_keeps_its_numbers_when_the_exercises_change_places(client):
    source, target, saved = cardio_workout(client, cardio(20, 4), cardio(30, 5))
    type_on_sessions(saved, {"calories_kcal": 200}, {"calories_kcal": 300})
    assert merge(client, source, target).status_code == 200

    def change(movements):
        data = edited(read(client, saved))
        data["movements"] = movements(data["movements"])
        response = client.put(f"/api/workouts/{saved['id']}", json=data)
        assert response.status_code == 200, response.text
        return cardio_rows(saved, "calories_kcal")

    assert change(lambda rows: rows[::-1]) == [(30, 300), (20, 200)]
    assert change(lambda rows: [rows[0], {**rows[1], "sets": cardio(25, 4)}]) == [
        (30, 300),
        (25, 200),
    ]
    assert change(lambda rows: rows[1:]) == [(25, 200)]


def test_sessions_that_are_too_long_together_can_be_merged_and_edited(client):
    source, target, saved = cardio_workout(client, cardio(13 * 60, 6000), cardio(12 * 60, 6000))
    assert merge(client, source, target).status_code == 200
    response = client.put(f"/api/workouts/{saved['id']}", json=edited(read(client, saved)))
    assert response.status_code == 200, response.text
    assert cardio_rows(saved, "distance_km") == [(780, 6000), (720, 6000)]


def test_a_merge_takes_no_border_away_and_gives_none(client):
    """Climb and "First 10K" count by session: a hill and an easy walk are not one long walk."""
    source = custom(client, "Hill walk", kind="cardio", category="cardio")
    target = official(client, "Walking")
    days = [
        save(
            client,
            (source, cardio(60, km, incline_percent=15)),
            (target, cardio(90, km - 1, incline_percent=1)),
            workout_date=(date.today() - timedelta(days=day)).isoformat(),
        )
        for day, km in ((3, 5), *((day % 3, 6) for day in range(10)))
    ]

    def awards():
        borders = client.get("/api/profile/borders").json()
        badges = client.get("/api/profile/badges").json()["badges"]
        return (
            borders["selected"],
            {item["key"] for item in borders["borders"] if item["unlocked"]},
            {item["key"] for item in badges if item["earned_on"]},
        )

    client.get("/api/profile/borders")
    worn = client.put("/api/profile/border", json={"border": "everest"})
    before = awards()
    assert before[0] == "everest", worn.text
    assert "everest" in before[1] and "first-10k" not in before[2]
    assert merge(client, source, target).status_code == 200
    assert awards() == before
    for saved in days:
        response = client.put(f"/api/workouts/{saved['id']}", json=edited(read(client, saved)))
        assert response.status_code == 200, response.text
    assert awards() == before
    new_release()
    assert awards() == before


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


@pytest.mark.parametrize("cardio", [False, True])
def test_a_plan_keeps_two_that_differ(client, cardio):
    """Heavy and light sets with a rep range each, and two runs, are two on purpose."""
    if cardio:
        source, target = custom(client, "My run", kind="cardio"), official(client, "Running")
        planned = [{"sets": [{"duration_seconds": 600}]}, {"sets": [{"duration_seconds": 1200}]}]
    else:
        source, target = custom(client), official(client)
        planned = [
            {"sets": [{"weight_kg": 100, "reps": 5}], "rep_range": {"min": 3, "max": 5}},
            {"sets": [{"weight_kg": 60, "reps": 15}], "rep_range": {"min": 12, "max": 15}},
        ]
    movements = [
        {"exercise_id": exercise["id"], **item}
        for exercise, item in zip((target, source), planned, strict=True)
    ]
    saved = client.put(f"{TYPE_EXERCISES}/upper", json={"movements": movements})
    assert saved.status_code == 200, saved.text
    [before] = client.get(TYPE_EXERCISES).json()
    assert merge(client, source, target).status_code == 200
    [after] = client.get(TYPE_EXERCISES).json()
    assert [item["exercise_id"] for item in after["movements"]] == [target["id"]] * 2
    for old, new in zip(before["movements"], after["movements"], strict=True):
        assert (new["sets"], new["rep_range"]) == (old["sets"], old["rep_range"])


def test_correcting_first_run_to_same_length_keeps_each_runs_metrics(client):
    source, target, saved = cardio_workout(
        client,
        {"sets": cardio(20, 4), "notes": "Easy"},
        {"sets": cardio(30, 5), "notes": "Hard"},
    )
    type_on_sessions(saved, {"calories_kcal": 200}, {"calories_kcal": 300})
    assert merge(client, source, target).status_code == 200
    assert cardio_rows(saved, "calories_kcal") == [(20, 200), (30, 300)]
    data = edited(read(client, saved))
    data["movements"][0]["sets"] = cardio(30, 5)
    response = client.put(f"/api/workouts/{saved['id']}", json=data)
    assert response.status_code == 200, response.text
    assert [movement["notes"] for movement in response.json()["movements"]] == ["Easy", "Hard"]
    assert cardio_rows(saved, "calories_kcal") == [(30, 200), (30, 300)]
