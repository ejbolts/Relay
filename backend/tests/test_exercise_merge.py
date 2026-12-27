import sys
from copy import deepcopy
from datetime import date, timedelta

import pytest
from test_exercise_creation import exercise_payload
from test_routines import payload as routine_payload
from test_tracker import upload_machine_photo, workout_payload

from app import tracker
from app.database import SessionLocal
from app.models import (
    CardioSession,
    TrainingWorkout,
    User,
    UserSetting,
    WorkoutMovement,
    WorkoutSet,
)

BASELINES = "/api/exercise-history-baselines?before=2026-06-01"


def custom(client, name="My cable press", **changes):
    template = official(
        client, "Running" if changes.get("kind") == "cardio" else "Barbell Bench Press"
    )
    defaults = {key: template[key] for key in ("category", "kind", "muscle_group", "equipment")}
    if template["kind"] == "strength":
        defaults["muscle_set_credits"] = template["default_muscle_set_credits"]
    response = client.post(
        "/api/exercises", json=exercise_payload(name=name, **(defaults | changes))
    )
    assert response.status_code == 201, response.text
    return response.json()


def official(client, name="Barbell Bench Press"):
    return next(x for x in client.get("/api/exercises").json() if x["name"] == name)


def merge(client, source, target):
    return client.post(
        f"/api/exercises/{source['id']}/merge", json={"target_exercise_id": target["id"]}
    )


def test_merge_preserves_workout_rows_photos_settings_splits_and_old_drafts(client, other_client):
    source, target = custom(client), official(client)
    other_before = other_client.get("/api/exercises").json()
    client.patch(f"/api/exercises/{source['id']}/favorite", json={"is_favorite": True})
    photo = upload_machine_photo(client, source["id"], "Sample cable machine", "blue")
    original_image = client.get(photo["full_url"]).content
    photo_settings = {"settings": [{"name": "Seat", "value": "5"}]}
    client.put(
        f"/api/exercises/{source['id']}/machine-settings",
        params={"machine_photo_id": photo["id"]},
        json=photo_settings,
    )
    data = workout_payload(source["id"])
    data["movements"][0]["machine_photo_ids"] = [photo["id"]]
    data["movements"][0]["machine_settings"] = [{"name": "Seat", "value": "3"}]
    data["movements"].append(
        {**deepcopy(data["movements"][0]), "exercise_id": target["id"], "machine_photo_ids": []}
    )
    saved = client.post("/api/workouts", json=data).json()
    routine = routine_payload(client)
    routine["days"][0]["movements"][0]["exercise_id"] = source["id"]
    split = client.post("/api/routines", json=routine).json()
    revision = client.get("/api/workouts/revision").json()
    response = merge(client, source, target)
    assert response.status_code == 200, response.text
    assert response.json()["id"] == target["id"]
    assert response.json()["is_favorite"] is True
    assert response.json()["is_custom"] is False
    assert response.json()["muscle_set_credits"] == target["muscle_set_credits"]
    assert client.get("/api/workouts/revision").json() != revision
    library = client.get("/api/exercises").json()
    assert source["id"] not in {x["id"] for x in library}
    assert next(x for x in library if x["id"] == target["id"])["merged_from_ids"] == [source["id"]]
    after = client.get(f"/api/workouts/{saved['id']}").json()
    assert len(after["movements"]) == 2
    for before, movement in zip(saved["movements"], after["movements"], strict=True):
        assert movement["exercise"]["id"] == target["id"]
        assert movement["id"] == before["id"]
        assert movement["sets"] == before["sets"]
        assert movement["notes"] == before["notes"]
        assert movement["machine_settings"] == before["machine_settings"]
    assert after["movements"][0]["machine_photos"][0]["id"] == photo["id"]
    assert client.get(photo["full_url"]).content == original_image
    assert (
        client.get(
            f"/api/exercises/{target['id']}/machine-settings",
            params={"machine_photo_id": photo["id"]},
        ).json()
        == photo_settings
    )
    updated_split = next(x for x in client.get("/api/routines").json() if x["id"] == split["id"])
    assert updated_split["days"][0]["movements"][0]["exercise_id"] == target["id"]
    # A stale split editor and an offline workout still resolve the old ID.
    assert client.put(f"/api/routines/{split['id']}", json=routine).status_code == 200
    old_draft = client.post("/api/workouts", json={**data, "movements": data["movements"][:1]})
    assert old_draft.status_code == 201, old_draft.text
    assert old_draft.json()["movements"][0]["exercise"]["id"] == target["id"]
    assert other_client.get("/api/exercises").json() == other_before
    assert other_client.post("/api/workouts", json=workout_payload(source["id"])).status_code == 422


def test_custom_to_custom_and_repeated_merges_flatten_redirects(client):
    first, second, target = custom(client, "First"), custom(client, "Second"), official(client)
    assert merge(client, first, second).status_code == 200
    assert merge(client, second, target).status_code == 200
    result = next(x for x in client.get("/api/exercises").json() if x["id"] == target["id"])
    assert set(result["merged_from_ids"]) == {first["id"], second["id"]}
    for old in (first, second):
        saved = client.post("/api/workouts", json=workout_payload(old["id"]))
        assert saved.status_code == 201, saved.text
        assert saved.json()["movements"][0]["exercise"]["id"] == target["id"]
    favorite = client.patch(f"/api/exercises/{target['id']}/favorite", json={"is_favorite": True})
    assert set(favorite.json()["merged_from_ids"]) == {first["id"], second["id"]}
    partial = client.patch(
        f"/api/exercises/{target['id']}/partial-sets", json={"partial_sets_enabled": False}
    )
    assert set(partial.json()["merged_from_ids"]) == {first["id"], second["id"]}


def test_records_are_recalculated_against_the_combined_history(client):
    source, target = custom(client), official(client)
    for item, day, weights in (
        (target, "2026-10-01", [100, 110]),
        (source, "2026-10-02", [80, 90]),
    ):
        data = workout_payload(item["id"])
        data["workout_date"] = day
        for row, weight in zip(data["movements"][0]["sets"], weights, strict=True):
            row["weight_kg"] = weight
        assert client.post("/api/workouts", json=data).status_code == 201
    before = client.get("/api/personal-records").json()
    assert any(x["exercise_id"] == source["id"] for x in before)
    assert merge(client, source, target).status_code == 200
    after = client.get("/api/personal-records").json()
    assert after
    assert all(x["exercise_id"] == target["id"] for x in after)
    assert not any(x["record_type"] == "weight" and x["value"] == 90 for x in after)


@pytest.mark.parametrize(
    "case, status",
    [
        ("official", 422),
        ("self", 422),
        ("kind", 422),
        ("foreign_source", 404),
        ("foreign_target", 404),
        ("missing", 404),
        ("equipment", 422),
        ("muscles", 422),
        ("muscle_subset", 422),
    ],
)
def test_invalid_merges_are_atomic_and_account_scoped(client, other_client, case, status):
    source, target = custom(client), official(client)
    if case == "official":
        source = official(client, "Pec Deck")
    elif case == "self":
        target = source
    elif case == "kind":
        target = official(client, "Running")
    elif case == "foreign_source":
        source = custom(other_client)
    elif case == "foreign_target":
        target = official(other_client)
    elif case == "missing":
        target = {"id": "missing"}
    elif case == "equipment":
        target = official(client, "Dumbbell Bench Press")
    elif case == "muscles":
        target = official(client, "Overhead Press")
    elif case == "muscle_subset":
        target = custom(
            client, "Partial match", muscle_set_credits=[{"muscle_name": "Pectorals", "sets": 1}]
        )
    before = client.get("/api/exercises").json()
    revision = client.get("/api/workouts/revision").json()
    response = merge(client, source, target)
    assert response.status_code == status, response.text
    assert client.get("/api/exercises").json() == before
    assert client.get("/api/workouts/revision").json() == revision


def test_merge_matches_all_muscles_independent_of_order_aliases_and_partial_set_settings(client):
    source = custom(
        client,
        equipment=" BB ",
        muscle_set_credits=[
            {"muscle_name": "TRICEPS", "sets": 1},
            {"muscle_name": "Upper pectorals", "sets": 0.5},
            {"muscle_name": "Anterior deltoids", "sets": 1},
        ],
    )
    target = official(client)
    client.patch(
        f"/api/exercises/{source['id']}/partial-sets", json={"partial_sets_enabled": False}
    )
    assert merge(client, source, target).status_code == 200


@pytest.mark.parametrize(
    "first, second, allowed",
    [
        (None, None, True),
        ("Smith-machine", "smith", True),
        ("DB", "Dumbbells", True),
        ("Machine A", " machine a ", True),
        ("Machine A", "Machine B", False),
        (None, "Barbell", False),
    ],
)
def test_equipment_matching_is_normalized_but_keeps_distinct_types(client, first, second, allowed):
    source, target = (
        custom(client, "Source", equipment=first),
        custom(client, "Target", equipment=second),
    )
    assert merge(client, source, target).status_code == (200 if allowed else 422)


def test_cardio_merge_preserves_metrics_and_updates_activity(client):
    source = custom(client, "My run", kind="cardio", category="cardio")
    target = official(client, "Running")
    response = client.post(
        "/api/cardio",
        json={
            "activity_type": "My run",
            "exercise_id": source["id"],
            "session_date": "2026-11-01",
            "duration_minutes": 30,
            "distance_km": 5,
            "calories_kcal": 250,
            "average_heart_rate_bpm": 130,
        },
    )
    assert response.status_code == 201, response.text
    assert merge(client, source, target).status_code == 200
    sessions = client.get("/api/cardio").json()["sessions"]
    saved = next(x for x in sessions if x["id"] == response.json()["id"])
    with SessionLocal() as db:
        assert db.get(CardioSession, saved["id"]).source_exercise_id == target["id"]
    assert saved["activity_type"] == target["name"]
    assert saved["distance_km"] == 5
    assert saved["calories_kcal"] == 250


def test_destination_defaults_win_and_source_photo_settings_move(client):
    source, target = custom(client), official(client)
    for item, seat in ((source, "4"), (target, "9")):
        client.put(
            f"/api/exercises/{item['id']}/machine-settings",
            json={"settings": [{"name": "Seat", "value": seat}]},
        )
    with SessionLocal() as db:
        for item in (source, target):
            db.add(
                UserSetting(
                    user_id=client.user["id"],
                    key=f"weight_mapping:{item['id']}",
                    value='{"enabled": false, "machines": {}}',
                )
            )
        db.commit()
    assert merge(client, source, target).status_code == 200
    settings = client.get(f"/api/exercises/{target['id']}/machine-settings").json()
    assert settings["settings"] == [{"name": "Seat", "value": "9"}]
    with SessionLocal() as db:
        assert db.get(UserSetting, (client.user["id"], f"machine_settings:{source['id']}")) is None


def test_failure_rolls_back_transfers_and_redirects(client, monkeypatch):
    source, target = custom(client), official(client)
    payload = workout_payload(source["id"])
    saved = client.post("/api/workouts", json=payload).json()
    saved = client.get(f"/api/workouts/{saved['id']}").json()
    revision = client.get("/api/workouts/revision").json()

    def fail(*args):
        raise RuntimeError("Simulated recalculation failure")

    monkeypatch.setattr("app.exercise_merge.rebuild_personal_records", fail)
    with pytest.raises(RuntimeError, match="Simulated"):
        merge(client, source, target)
    assert client.get(f"/api/workouts/{saved['id']}").json() == saved
    assert source in client.get("/api/exercises").json()
    assert client.get("/api/workouts/revision").json() == revision


def test_source_defaults_move_when_destination_has_none(client):
    source, target = custom(client), official(client)
    value = {"settings": [{"name": "Seat", "value": "4"}]}
    client.put(f"/api/exercises/{source['id']}/machine-settings", json=value)
    mapping = '{"enabled": false, "machines": {}}'
    with SessionLocal() as db:
        db.add(
            UserSetting(
                user_id=client.user["id"], key=f"weight_mapping:{source['id']}", value=mapping
            )
        )
        db.commit()
    assert merge(client, source, target).status_code == 200
    assert client.get(f"/api/exercises/{target['id']}/machine-settings").json() == value
    with SessionLocal() as db:
        assert (
            db.get(UserSetting, (client.user["id"], f"weight_mapping:{target['id']}")).value
            == mapping
        )


def a_set(weight_kg, reps=5, **changes):
    return {"weight_kg": weight_kg, "reps": reps, "completed": True, **changes}


def log_old(client, *movements, day="2026-01-10", **changes):
    """A workout from before the window: (exercise, sets) or (exercise, sets, movement fields)."""
    rows = [
        {"exercise_id": exercise["id"], "sets": sets, **(more[0] if more else {})}
        for exercise, sets, *more in movements
    ]
    payload = {"name": "Old day", "workout_date": day, "category": "push", "movements": rows}
    response = client.post("/api/workouts", json=payload | changes)
    assert response.status_code == 201, response.text
    return response.json()


def baseline_of(client, exercise):
    return next(x for x in client.get(BASELINES).json() if x["exercise_id"] == exercise["id"])


def loads(sets):
    return [(x["weight_kg"], x["reps"]) for x in sets]


def test_older_history_keeps_the_sets_of_both_merged_exercises(client):
    first, second = custom(client, "Machine press one"), custom(client, "Machine press two")
    photo = upload_machine_photo(client, first["id"], "Sample press machine", "blue")
    log_old(
        client,
        (first, [a_set(100, 6)], {"machine_photo_ids": [photo["id"]]}),
        (second, [a_set(80, 8)]),
    )
    assert merge(client, first, second).status_code == 200
    # The machine's history has the whole workout, however old it is; the summary must agree.
    [opened] = client.get(f"/api/machine-photos/{photo['id']}/workouts").json()
    assert loads([x for movement in opened["movements"] for x in movement["sets"]]) == [
        (100, 6),
        (80, 8),
    ]
    latest = baseline_of(client, second)["latest"]
    assert latest["workout_id"] == opened["id"]
    assert loads(latest["sets"]) == [(100, 6), (80, 8)]
    assert [x["machine_photo_id"] for x in latest["sets"]] == [photo["id"], None]


def test_older_history_reads_every_merged_row_of_one_workout_only(client, other_client):
    one, two, three = (custom(client, f"Press {name}") for name in ("one", "two", "three"))
    other = official(client, "Barbell Row")
    log_old(client, (one, [a_set(60)] * 4), day="2026-01-03")
    log_old(
        client,
        (one, [a_set(20, 12, set_type="warmup"), a_set(100, 6)], {"notes": "Slow"}),
        (other, [a_set(70, 10)]),
        (two, [a_set(90, 7), a_set(95, 1, completed=False)], {"notes": "Seat 4"}),
        (three, [a_set(80, 8), a_set(75, 9)]),
    )
    mine = custom(other_client, "Press three")
    log_old(other_client, (mine, [a_set(200, 1)]), day="2026-01-11")
    for source in (two, one):
        assert merge(client, source, three).status_code == 200
    baseline = baseline_of(client, three)
    # In the order of the workout; the unticked set and the earlier workout stay out.
    assert loads(baseline["latest"]["sets"]) == [(20, 12), (100, 6), (90, 7), (80, 8), (75, 9)]
    assert baseline["latest"]["movement_notes"] == "Slow\nSeat 4"
    assert baseline["best_weight_kg"] == 100
    assert loads(baseline_of(client, other)["latest"]["sets"]) == [(70, 10)]
    assert loads(baseline_of(other_client, mine)["latest"]["sets"]) == [(200, 1)]
    # A newer session comes first, also when only one of the exercises was in it.
    log_old(client, (three, [a_set(85, 8)]), day="2026-02-01")
    assert loads(baseline_of(client, three)["latest"]["sets"]) == [(85, 8)]


def test_older_history_joins_merged_cardio(client):
    first, second = custom(client, "My run", kind="cardio"), official(client, "Running")
    log_old(
        client,
        (first, [{"duration_seconds": 600, "distance_km": 2}]),
        (second, [{"duration_seconds": 1200, "distance_km": 4}]),
        category="cardio",
    )
    assert merge(client, first, second).status_code == 200
    baseline = baseline_of(client, second)
    assert [x["distance_km"] for x in baseline["latest"]["sets"]] == [2, 4]
    assert baseline["best_distance_km"] == 4


def test_older_history_says_what_a_short_or_warm_up_session_leaves_out(client):
    bench, row = official(client), official(client, "Barbell Row")
    warm_up = a_set(20, 10, set_type="warmup")
    log_old(client, (bench, [a_set(90)] * 5), day="2026-01-02")
    log_old(client, (bench, [warm_up, a_set(95), a_set(95), a_set(95)]), day="2026-01-05")
    log_old(client, (bench, [warm_up, a_set(100)]), (row, [a_set(60)]), day="2026-01-08")
    baseline = baseline_of(client, bench)
    assert loads(baseline["latest"]["sets"]) == [(20, 10), (100, 5)]
    assert baseline["working_sets_before"] == 3
    assert baseline["latest_working"] is None
    only_one = baseline_of(client, row)
    assert (only_one["working_sets_before"], only_one["latest_working"]) == (None, None)
    # The last session is still the last one, but it has no working weights to suggest.
    warmed_up = log_old(client, (bench, [warm_up]), day="2026-01-20")
    baseline = baseline_of(client, bench)
    assert baseline["latest"]["workout_id"] == warmed_up["id"]
    assert baseline["latest_working"]["workout_date"] == "2026-01-08"
    assert loads(baseline["latest_working"]["sets"]) == [(20, 10), (100, 5)]
    assert baseline["working_sets_before"] == 3


def test_old_session_keeps_sets_while_another_device_edits_it(client):
    from fastapi.testclient import TestClient
    from sqlalchemy import event

    from app.database import engine

    exercise = official(client)
    saved = log_old(client, (exercise, [a_set(80, 8)]))
    device = TestClient(client.app)
    device.cookies = client.cookies
    changed = False

    def edit_before_sets(_conn, _cursor, statement, *_):
        nonlocal changed
        if changed or "WHERE workout_sets.movement_id IN" not in statement:
            return
        changed = True
        updated = {
            "name": "Revised",
            "workout_date": saved["workout_date"],
            "category": "push",
            "movements": [{"exercise_id": exercise["id"], "sets": [a_set(90, 6)]}],
        }
        response = device.put(f"/api/workouts/{saved['id']}", json=updated)
        assert response.status_code == 200, response.text

    event.listen(engine, "before_cursor_execute", edit_before_sets)
    try:
        latest = baseline_of(client, exercise)["latest"]
    finally:
        event.remove(engine, "before_cursor_execute", edit_before_sets)
        device.close()
    assert changed
    assert (latest["workout_name"], loads(latest["sets"])) in [
        ("Old day", [(80, 8)]),
        ("Revised", [(90, 6)]),
    ]


def steps_of(read):
    """The lines and calls ``read`` runs in tracker.py: the same on every machine, unlike time."""
    steps = 0

    def trace(frame, _event, _argument):
        nonlocal steps
        if frame.f_code.co_filename != tracker.__file__:
            return None
        steps += 1
        return trace

    before = sys.gettrace()
    sys.settrace(trace)
    try:
        read()
    finally:
        sys.settrace(before)
    return steps


def test_older_history_does_not_go_over_warm_up_sessions_again_for_every_set(client):
    # A band warm-up before every session: there is never a working set to stop at.
    exercise = official(client)

    def steps_with(sessions, day):
        with SessionLocal() as db:
            for number in range(sessions):
                sets = [WorkoutSet(order_index=0, reps=10, weight_kg=20, set_type="warmup")]
                movement = WorkoutMovement(exercise_id=exercise["id"], order_index=0, sets=sets)
                workout = TrainingWorkout(
                    user_id=client.user["id"],
                    name="Bands",
                    category="push",
                    workout_date=day + timedelta(days=number),
                    movements=[movement],
                )
                db.add(workout)
            db.commit()
            user = db.get(User, client.user["id"])
            return steps_of(lambda: tracker.exercise_history_baselines(db, user, date(2026, 6, 1)))

    some = steps_with(40, date(2025, 1, 1))
    twice_as_many = steps_with(40, date(2025, 6, 1))
    assert len(baseline_of(client, exercise)["latest"]["sets"]) == 1
    assert twice_as_many < 2.2 * some
