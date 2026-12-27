import json

import pytest
from sqlalchemy import func, select, text
from test_active_workouts import draft
from test_active_workouts import put as save_live
from test_csv_import_safety import csv_file, row, snapshot
from test_friend_activity import announced  # noqa: F401
from test_performance_optimizations import SqlCounter
from test_sharing import befriend, profile, share
from test_tracker import upload_machine_photo
from test_workout_app_import import HEVY, hevy_row
from test_workout_app_import import csv_file as app_csv
from test_workout_photos import add_photo, photo_files

from app import friend_activity
from app.database import SessionLocal
from app.models import (
    Base,
    BodyMeasurement,
    Exercise,
    ImportBatch,
    SupersetGroup,
    TrainingWorkout,
    TrainTogetherMember,
    TrainTogetherSession,
    UserSetting,
    movement_machine_photos,
    utc_now,
)


def upload(client, content, mappings=None, *, preview=False):
    return client.post(
        "/api/workouts/import/preview" if preview else "/api/workouts/import",
        files={"file": ("history.csv", content, "text/csv")},
        data={"exercise_mappings": json.dumps(mappings or {})},
    )


def exercise(client, name="Barbell Bench Press"):
    return next(item for item in client.get("/api/exercises").json() if item["name"] == name)


def undo(client, batch_id):
    return client.delete(f"/api/workouts/import/batches/{batch_id}")


def test_mapping_recalculates_preview_and_saves_existing_exercise(client):
    target = exercise(client)
    content = csv_file(row(exercise="Incoming press"), row(exercise="Bench Press"))
    before = snapshot(client)
    mappings = {"Incoming press": target["id"]}
    preview = upload(client, content, mappings, preview=True)
    assert preview.status_code == 200, preview.text
    assert preview.json()["new_exercises"] == []
    assert preview.json()["sessions"][0]["exercises"] == [target["name"]]
    assert snapshot(client) == before
    result = upload(client, content, mappings)
    assert result.status_code == 201, result.text
    assert result.json()["exercises_created"] == 0
    workout = client.get("/api/workouts").json()[0]
    assert len(workout["movements"]) == 1
    assert workout["movements"][0]["exercise"]["id"] == target["id"]
    assert len(workout["movements"][0]["sets"]) == 2
    assert upload(client, content, mappings, preview=True).json()["workouts_to_skip"] == 1
    assert upload(client, content, mappings).json()["batch_id"] is None
    assert len(client.get("/api/workouts/import/batches").json()) == 1


@pytest.mark.parametrize("preview", [True, False])
def test_invalid_and_foreign_mapping_never_writes(client, other_client, preview):
    content = csv_file(row(exercise="Incoming press"))
    before = snapshot(client)
    for mapping in [
        {"Incoming press": "missing"},
        {"Incoming press": exercise(other_client)["id"]},
        {"Not in file": exercise(client)["id"]},
        {"Incoming press": exercise(client, "Running")["id"]},
    ]:
        response = upload(client, content, mapping, preview=preview)
        assert response.status_code == 422, response.text
        assert snapshot(client) == before
        assert client.get("/api/workouts/import/batches").json() == []


@pytest.mark.parametrize("mapping", ["[]", "{bad", '{"Incoming press": 42}'])
def test_malformed_mapping_is_validation_error(client, mapping):
    response = client.post(
        "/api/workouts/import",
        files={"file": ("history.csv", csv_file(row()), "text/csv")},
        data={"exercise_mappings": mapping},
    )
    assert response.status_code == 422
    assert client.get("/api/workouts").json() == []


def test_mapping_is_revalidated_when_target_deleted_after_review(client):
    target = client.post(
        "/api/exercises",
        json={
            "name": "Temporary press",
            "category": "push",
            "kind": "strength",
            "muscle_group": "Chest",
            "equipment": "Machine",
        },
    ).json()
    content = csv_file(row(exercise="Incoming press"))
    mapping = {"Incoming press": target["id"]}
    assert upload(client, content, mapping, preview=True).status_code == 200
    with SessionLocal() as db:
        db.delete(db.get(Exercise, target["id"]))
        db.commit()
    assert upload(client, content, mapping).status_code == 422
    assert client.get("/api/workouts").json() == []


def test_review_allows_mapping_when_custom_library_is_full(client, other_client):
    from test_account_limits import set_limits

    set_limits(client, custom_exercises_per_account=1)
    assert upload(other_client, csv_file(row(exercise="First custom"))).status_code == 201
    content = csv_file(row(day="2026-07-18", exercise="Incoming press"))
    assert upload(other_client, content, preview=True).status_code == 200
    assert upload(other_client, content).status_code == 422
    mapping = {"Incoming press": exercise(other_client)["id"]}
    assert upload(other_client, content, mapping).status_code == 201


def test_batch_is_in_account_snapshot_and_removed_on_account_deletion(client, other_client):
    from test_account_backups import rows
    from test_account_backups import snapshot as backup

    from app.account_backups import BACKUP_DATABASE, backup_folder
    from app.config import get_settings

    result = upload(client, csv_file(row())).json()
    other = upload(other_client, csv_file(row())).json()
    archive = backup("owner")
    database = backup_folder(get_settings(), client.user["id"], archive.id) / BACKUP_DATABASE
    assert rows(database, "SELECT id FROM import_batches") == [(result["batch_id"],)]
    assert (
        client.request(
            "DELETE", "/api/profile", json={"password": "correct horse battery staple"}
        ).status_code
        == 204
    )
    assert other_client.get("/api/workouts/import/batches").json()[0]["id"] == other["batch_id"]
    from app.models import ImportBatch

    with SessionLocal() as db:
        assert db.get(ImportBatch, result["batch_id"]) is None


def test_undo_one_batch_preserves_other_batches_same_date_and_account(client, other_client):
    first = upload(client, csv_file(row(exercise="Batch-only press"))).json()
    second = upload(client, csv_file(row(weight=95))).json()
    foreign = upload(other_client, csv_file(row())).json()
    foreign_before = snapshot(other_client)
    second_workout = next(
        w
        for w in client.get("/api/workouts").json()
        if w["movements"][0]["sets"][0]["weight_kg"] == 95
    )
    assert undo(other_client, first["batch_id"]).status_code == 404
    assert len(other_client.get("/api/workouts/import/batches").json()) == 1
    assert undo(client, first["batch_id"]).json() == {
        "workouts_removed": 1,
        "body_measurements_removed": 1,
        "body_measurements_preserved": 0,
        "exercises_removed": 1,
    }
    assert [w["id"] for w in client.get("/api/workouts").json()] == [second_workout["id"]]
    assert snapshot(other_client) == foreign_before
    assert foreign["batch_id"] != second["batch_id"]
    assert undo(client, first["batch_id"]).status_code == 404
    assert [b["id"] for b in client.get("/api/workouts/import/batches").json()] == [
        second["batch_id"]
    ]
    records = client.get("/api/personal-records").json()
    assert all(record["workout_id"] == second_workout["id"] for record in records)


def test_undo_preserves_edited_checkins_and_reused_custom_exercise(client):
    first = upload(client, csv_file(row(exercise="Reusable press"))).json()
    second = upload(client, csv_file(row(exercise="Reusable press", day="2026-07-18"))).json()
    with SessionLocal() as db:
        measurement = db.query(BodyMeasurement).filter_by(measurement_date="2026-07-17").one()
        measurement.notes = "Edited after import"
        db.commit()
    response = undo(client, first["batch_id"])
    assert response.status_code == 200, response.text
    assert response.json()["body_measurements_preserved"] == 1
    assert response.json()["exercises_removed"] == 0
    assert exercise(client, "Reusable press")
    assert len(client.get("/api/workouts").json()) == 1
    assert len(client.get("/api/body-measurements").json()) == 2
    assert undo(client, second["batch_id"]).status_code == 200
    # The exercise belonged to the first batch but is retained once used elsewhere.
    assert exercise(client, "Reusable press")


def split_with(*exercise_ids):
    """A split that starts today with these exercises on its first day."""
    return {
        "name": "Mine",
        "days": [
            {
                "workout_type_id": "push",
                "movements": [
                    {"exercise_id": item, "sets": [{"reps": 8, "weight_kg": 40}]}
                    for item in exercise_ids
                ],
            },
            {"workout_type_id": None, "movements": []},
        ],
        "schedule": {"start_date": "2026-07-20", "progression": "calendar"},
    }


def use_in_split(client, exercise_id):
    assert client.post("/api/routines", json=split_with(exercise_id)).status_code == 201


def use_in_workout_type(client, exercise_id):
    movements = split_with(exercise_id)["days"][0]["movements"]
    response = client.put("/api/workout-type-exercises/push", json={"movements": movements})
    assert response.status_code == 200, response.text


def use_in_live_workout(client, exercise_id):
    value = draft()
    value["movements"][0]["exerciseId"] = exercise_id
    save_live(client, value)


def use_machine_settings(client, exercise_id):
    response = client.put(
        f"/api/exercises/{exercise_id}/machine-settings",
        json={"settings": [{"name": "Seat", "value": "4"}]},
    )
    assert response.status_code == 200, response.text


@pytest.mark.parametrize(
    "use", [use_in_split, use_in_workout_type, use_in_live_workout, use_machine_settings]
)
def test_undo_keeps_an_exercise_that_is_in_use(client, use):
    content = csv_file(row(exercise="Hammer thing"), row(exercise="Unused thing"))
    batch = upload(client, content).json()
    use(client, exercise(client, "Hammer thing")["id"])

    result = undo(client, batch["batch_id"])

    assert result.status_code == 200, result.text
    assert result.json()["exercises_removed"] == 1
    assert {"Hammer thing"} == {
        item["name"] for item in client.get("/api/exercises").json() if item["is_custom"]
    }
    assert client.get("/api/workouts").json() == []
    assert client.get("/api/dashboard").status_code == 200
    assert client.get("/api/routines").status_code == 200


def test_a_split_that_lost_an_exercise_to_an_earlier_undo_opens_again(client, other_client):
    """Accounts broken by the undo of an earlier version, which deleted the exercise."""
    share(client)
    befriend(client, other_client)
    assert upload(client, csv_file(row(exercise="Hammer thing"))).status_code == 201
    kept, lost = exercise(client), exercise(client, "Hammer thing")
    split = client.post("/api/routines", json=split_with(lost["id"], kept["id"])).json()
    alone = client.post("/api/routines", json=split_with(lost["id"])).json()
    with SessionLocal() as db:
        for workout in db.query(TrainingWorkout):
            db.delete(workout)
        db.flush()
        db.delete(db.get(Exercise, lost["id"]))
        db.commit()

    def exercises_of(split):
        return [item["exercise"]["name"] for item in split["days"][0]["movements"]]

    # The split that is in use now, on Home and in both lists.
    home = client.get("/api/dashboard?on_date=2026-07-20")
    assert home.status_code == 200, home.text
    assert home.json()["recommendation"]["routine_day"]["movements"] == []
    listed = {item["id"]: item for item in client.get("/api/routines").json()}
    assert exercises_of(listed[split["id"]]) == [kept["name"]]
    assert exercises_of(listed[alone["id"]]) == []
    shown = other_client.get(f"/api/routines/profile/{client.user['id']}")
    assert shown.status_code == 200, shown.text

    # It can be started, copied by a friend and saved.
    base = f"/api/routines/{split['id']}"
    started = client.post(f"{base}/use", json={"start_date": "2026-07-20"})
    assert started.status_code == 200, started.text
    home = client.get("/api/dashboard?on_date=2026-07-20").json()
    assert exercises_of({"days": [home["recommendation"]["routine_day"]]}) == [kept["name"]]
    copied = other_client.post(f"/api/routines/profile/{client.user['id']}/{split['id']}/copy")
    assert copied.status_code == 201, copied.text
    assert exercises_of(copied.json()) == [kept["name"]]
    saved = client.put(base, json={**listed[split["id"]], "name": "Mine again"})
    assert saved.status_code == 200, saved.text
    with SessionLocal() as db:
        stored = db.get(UserSetting, (client.user["id"], f"routine:{split['id']}")).value
    assert lost["id"] not in stored and kept["id"] in stored


def test_undo_preserves_preexisting_checkin_and_handles_deleted_session(client):
    assert (
        client.post(
            "/api/body-measurements",
            json={"measurement_date": "2026-07-17", "weight_kg": 78, "notes": "Keep me"},
        ).status_code
        == 200
    )
    result = upload(client, csv_file(row())).json()
    workout = client.get("/api/workouts").json()[0]
    assert client.delete("/api/workouts/" + workout["id"]).status_code == 204
    assert client.get("/api/workouts/import/batches").json()[0]["workouts"] == 0
    assert undo(client, result["batch_id"]).json()["workouts_removed"] == 0
    assert client.get("/api/body-measurements").json()[0]["notes"] == "Keep me"


def test_measurements_only_import_has_undo_and_advances_revision(client):
    before = client.get("/api/workouts/revision").json()
    result = upload(
        client, b"Date,Weight (kg),Body fat (%),Notes\n2026-07-17,80,18,Sample\n"
    ).json()
    assert result["batch_id"]
    assert client.get("/api/workouts/revision").json() != before
    assert undo(client, result["batch_id"]).json()["body_measurements_removed"] == 1
    assert client.get("/api/body-measurements").json() == []


def test_undo_takes_off_a_worn_border_and_a_pinned_badge_at_once(client, other_client):
    share(client)
    assert client.patch("/api/profile", json={"sex": "male"}).status_code == 200
    batch = upload(client, csv_file(row(105, reps=3))).json()["batch_id"]
    client.get("/api/profile/unlocks")  # The app reads what was earned.
    worn = client.put("/api/profile/border", json={"border": "bench-club-3"})
    assert worn.status_code == 200, worn.text
    badge = next(
        item["key"]
        for item in client.get("/api/profile/badges").json()["badges"]
        if item["earned_on"]
    )
    pinned = client.put("/api/profile/badges/pins", json={"badges": [badge]})
    assert pinned.status_code == 200, pinned.text

    assert undo(client, batch).status_code == 200
    # Before the member's own app has read anything again.
    seen = profile(other_client, client).json()
    assert seen["profile_border"] is None
    assert seen["profile_badges"] == []


def test_undo_failure_rolls_back_batch_and_all_entries(client, monkeypatch):
    result = upload(client, csv_file(row())).json()
    before = snapshot(client)

    def fail(*args):
        raise RuntimeError("Undo failed")

    monkeypatch.setattr("app.tracker.rebuild_personal_records", fail)
    with pytest.raises(RuntimeError, match="Undo failed"):
        undo(client, result["batch_id"])
    assert snapshot(client) == before
    assert len(client.get("/api/workouts/import/batches").json()) == 1


def test_undo_removes_linked_cardio_but_keeps_standalone_cardio(client):
    raw = app_csv(
        HEVY,
        hevy_row(
            exercise_title="Cycling",
            reps="",
            weight_kg="",
            duration_seconds="1800",
            distance_km="12.5",
        ),
    )
    result = client.post(
        "/api/workouts/import",
        files={"file": ("cardio.csv", raw, "text/csv")},
        data={"source": "hevy"},
    )
    assert result.status_code == 201, result.text
    assert len(client.get("/api/cardio").json()["sessions"]) == 1
    standalone = client.post(
        "/api/cardio",
        json={"session_date": "2026-07-19", "activity_type": "Walking", "duration_minutes": 20},
    )
    assert standalone.status_code == 201, standalone.text
    assert undo(client, result.json()["batch_id"]).status_code == 200
    assert [item["id"] for item in client.get("/api/cardio").json()["sessions"]] == [
        standalone.json()["id"]
    ]


def everything() -> dict[str, int]:
    """How many rows each table holds, sign-ins and the like included."""
    with SessionLocal() as db:
        return {
            table.name: db.scalar(select(func.count()).select_from(table))
            for table in Base.metadata.sorted_tables
        }


def tables_of_a_workout() -> set[str]:
    """Every table whose rows are deleted with a workout, as the foreign keys tell."""
    found = {"training_workouts"}
    while (
        more := {
            table.name
            for table in Base.metadata.sorted_tables
            for key in table.foreign_keys
            if key.column.table.name in found and key.ondelete == "CASCADE"
        }
        - found
    ):
        found |= more
    return found


def import_days(client, days: int, *, month: str) -> dict:
    """One workout a day, each with a record and a cardio session."""
    rows = []
    for day in range(1, days + 1):
        date = f"{day} {month} 2026"
        times = {"start_time": f"{date}, 18:00", "end_time": f"{date}, 19:00"}
        cardio = {"reps": "", "weight_kg": "", "duration_seconds": "1800", "distance_km": "12.5"}
        rows.append(hevy_row(**times, weight_kg=str(40 + day)))
        rows.append(hevy_row(**times, exercise_title="Cycling", **cardio))
    result = client.post(
        "/api/workouts/import",
        files={"file": ("history.csv", app_csv(HEVY, *rows), "text/csv")},
        data={"source": "hevy"},
    )
    assert result.status_code == 201, result.text
    return result.json()


def test_undo_takes_everything_that_belongs_to_its_workouts(
    client,
    other_client,
    announced,  # noqa: F811
):
    share(client)
    share(other_client)
    befriend(client, other_client)
    bench = exercise(client)
    machine = upload_machine_photo(client, bench["id"], "Sample machine", "blue")
    kept = import_days(client, 1, month="Jan")
    kept_workout = client.get("/api/workouts").json()[0]["id"]
    before, files = everything(), photo_files()

    batch = import_days(client, 3, month="Feb")["batch_id"]
    imported = [item for item in client.get("/api/workouts").json() if item["id"] != kept_workout]
    for workout in imported:
        assert add_photo(client, workout["id"]).status_code == 201
        url = f"/api/sharing/workouts/{workout['id']}"
        assert other_client.put(f"{url}/reaction", json={"reaction": "fire"}).status_code == 200
        comment = other_client.post(f"{url}/comments", json={"body": "Great session!"}).json()
        reply = {"body": "Thanks", "parent_id": comment["id"]}
        assert client.post(f"{url}/comments", json=reply).status_code == 201
        reaction = client.put(
            f"/api/sharing/comments/{comment['id']}/reaction", json={"reaction": "fire"}
        )
        assert reaction.status_code == 200, reaction.text
    with SessionLocal() as db:
        # Added when a workout is edited.
        for workout in imported:
            db.add(SupersetGroup(workout_id=workout["id"], order_index=0))
            db.execute(
                movement_machine_photos.insert().values(
                    movement_id=workout["movements"][0]["id"], machine_photo_id=machine["id"]
                )
            )
        db.commit()
    filled, theirs = everything(), tables_of_a_workout()
    # A new table that belongs to a workout has to be filled above, too.
    assert {name for name in theirs if filled[name] <= before[name]} == set()
    assert len(photo_files()) > len(files)

    announced.clear()
    revision = client.get("/api/workouts/revision").json()
    assert undo(client, batch).json()["workouts_removed"] == 3

    after = everything()
    assert {name: after[name] for name in theirs} == {name: before[name] for name in theirs}
    assert photo_files() == files
    assert [item["id"] for item in client.get("/api/workouts").json()] == [kept_workout]
    assert client.get("/api/workouts/revision").json() != revision
    # Friends' open windows drop the workouts at once.
    assert announced == [{client.user["id"]: friend_activity.FRIENDS}]
    with SessionLocal() as db:
        assert db.execute(text("PRAGMA foreign_key_check")).all() == []
    assert undo(client, kept["batch_id"]).json()["workouts_removed"] == 1


def test_a_partner_keeps_the_session_when_a_shared_workout_is_undone(client, other_client):
    batch = import_days(client, 1, month="Feb")["batch_id"]
    workout = client.get("/api/workouts").json()[0]["id"]
    with SessionLocal() as db:
        session = TrainTogetherSession(created_by=client.user["id"], expires_at=utc_now())
        db.add(session)
        db.flush()
        for user_id, workout_id in ((client.user["id"], workout), (other_client.user["id"], None)):
            db.add(
                TrainTogetherMember(session_id=session.id, user_id=user_id, workout_id=workout_id)
            )
        db.commit()
    assert undo(client, batch).status_code == 200
    with SessionLocal() as db:
        members = db.scalars(select(TrainTogetherMember)).all()
        assert [member.workout_id for member in members] == [None, None]


def test_undo_never_reaches_another_members_workouts(client, other_client):
    batch = import_days(client, 1, month="Feb")["batch_id"]
    import_days(other_client, 1, month="Feb")
    theirs = snapshot(other_client)
    with SessionLocal() as db:
        # An import only ever lists its own workouts.
        stored = db.get(ImportBatch, batch)
        stored.workout_ids = [
            *stored.workout_ids,
            *(item["id"] for item in theirs["workouts/snapshot"]["workouts"]),
        ]
        db.commit()
    assert undo(client, batch).json()["workouts_removed"] == 1
    assert snapshot(other_client) == theirs


def test_undoing_many_workouts_takes_no_more_queries_than_undoing_a_few(client):
    counts = []
    for month, days in (("Jan", 2), ("Feb", 25)):
        batch = import_days(client, days, month=month)["batch_id"]
        with SqlCounter() as counter:
            assert undo(client, batch).json()["workouts_removed"] == days
        counts.append(counter.count)
    # One by one, each workout took more than ten.
    assert counts[1] - counts[0] <= 2, counts


def test_a_split_accepted_during_undo_retains_its_exercise(client, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor, wait

    from fastapi.testclient import TestClient

    from app import routines

    batch = upload(client, csv_file(row(exercise="Hammer thing"))).json()
    exercise_id = exercise(client, "Hammer thing")["id"]
    validate = routines.validate_content
    started = []

    def undo_on_another_device():
        device = TestClient(client.app)
        device.cookies = client.cookies
        try:
            return undo(device, batch["batch_id"]).status_code
        finally:
            device.close()

    with ThreadPoolExecutor(max_workers=1) as pool:

        def undo_after_validation(*args):
            validate(*args)
            # The undo ends here, or it waits for this save and ends after it.
            started.append(pool.submit(undo_on_another_device))
            wait(started, timeout=1)

        monkeypatch.setattr(routines, "validate_content", undo_after_validation)
        response = client.post("/api/routines", json=split_with(exercise_id))
        completed = [item.result() for item in started]
    assert completed == [200]
    if response.status_code == 201:
        assert response.json()["days"][0]["movements"], (completed, response.json())
        saved = client.get("/api/routines").json()
        assert saved[0]["days"][0]["movements"], (completed, saved)
    else:
        assert response.status_code in (409, 422, 503)
