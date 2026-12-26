"""A save of the live workout can arrive although its answer never comes back (``unanswered``)."""

from __future__ import annotations

import importlib.util
from copy import deepcopy
from pathlib import Path
from uuid import uuid4

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, inspect, text
from test_active_workouts import PATH, draft
from test_workout_save_sessions import payload_for

from app.active_workouts import KEPT_SAVES


def movement(key: str, *reps: int, **fields) -> dict:
    return {
        "key": key,
        "exerciseId": key,
        "notes": "",
        "machinePhotoIds": [],
        "supersetKey": None,
        "sets": [
            {"key": f"{key}-{index}", "reps": count, "weight_kg": 60, "completed": True}
            for index, count in enumerate(reps)
        ],
        **fields,
    }


def workout(*movements: dict, **fields) -> dict:
    return {**draft(), "movements": list(movements), **fields}


def sets(value: dict | None) -> dict[str, list[int]] | None:
    return value and {
        item["key"]: [entry["reps"] for entry in item["sets"]] for item in value["movements"]
    }


class Phone:
    """Sends what the app sends. ``local`` is what is on its screen."""

    def __init__(self, client):
        self.client = client
        self.agreed = client.get(PATH).json()
        self.local = deepcopy(self.agreed["draft"])
        self.waiting: list[dict] = []
        self.reopen()

    def reopen(self):
        self.device, self.number = str(uuid4()), 0

    def show(self, *movements: dict):
        self.local = {**self.local, "movements": list(movements)}

    def body(self) -> dict:
        self.number += 1
        body = {
            "revision": self.agreed["revision"],
            "base": self.agreed["draft"],
            "draft": self.local,
            "save": {"device": self.device, "number": self.number},
        }
        if self.waiting:
            # With others' saves in between it can't tell what it started from.
            moved = self.client.get(PATH).json()["revision"] > self.agreed["revision"]
            body["unanswered"] = {"base": self.agreed["draft"], "saves": list(self.waiting)}
            body["base"] = None if moved else body["base"]
        self.waiting.append({**body["save"], "draft": self.local})
        return body

    def save(self, *, arrives: bool = True, answered: bool = True) -> dict | None:
        body = self.body()
        if not arrives:
            return None
        response = self.client.put(PATH, json=body)
        assert response.status_code == 200, response.text
        if not answered:
            return None
        answer = response.json()
        if not answer["conflict"]:
            self.agreed = {key: answer[key] for key in ("revision", "draft")}
            self.local, self.waiting = deepcopy(answer["draft"]), []
        return answer


SQUAT, CURL = movement("squat", 8, 8), movement("curl", 12)
PLANK = movement("plank", 1)
# What the phone changed in the save whose answer is lost.
CHANGES = {
    "removed exercise": [CURL],
    "deleted set": [movement("squat", 8), CURL],
    "edited set": [movement("squat", 8, 9), CURL],
    "swapped exercise": [{**SQUAT, "exerciseId": "leg-press"}, CURL],
    "superset": [{**SQUAT, "supersetKey": "a"}, {**CURL, "supersetKey": "a"}],
    "order": [CURL, SQUAT],
}


@pytest.fixture
def started(client) -> dict:
    value = workout(SQUAT, CURL)
    answer = client.put(PATH, json={"draft": value, "base": None, "revision": 0}).json()
    assert not answer["conflict"]
    return value


def logs_a_plank(client):
    """Another device, in step with the server, logs an exercise. An app without save numbers."""
    now = client.get(PATH).json()
    value = {**now["draft"], "movements": [*now["draft"]["movements"], PLANK]}
    answer = client.put(
        PATH, json={"draft": value, "base": now["draft"], "revision": now["revision"]}
    ).json()
    assert answer == {"revision": now["revision"] + 1, "draft": value, "conflict": False}


@pytest.mark.parametrize("reopened", [False, True], ids=["open", "reopened"])
@pytest.mark.parametrize("arrives", [True, False], ids=["arrived", "never arrived"])
@pytest.mark.parametrize("change", CHANGES)
def test_a_change_is_undone_or_kept_beside_another_devices_exercise(
    client, started, change, arrives, reopened
):
    for undone in (True, False):
        phone = Phone(client)
        before = [item for item in phone.local["movements"] if item["key"] != "plank"]
        phone.show(*CHANGES[change])
        phone.save(arrives=arrives, answered=False)
        logs_a_plank(client)
        if reopened:
            phone.reopen()
        expected = before if undone else CHANGES[change]
        phone.show(*expected, movement("press", 5))
        answer = phone.save()
        assert not answer["conflict"]
        rows = [item for item in answer["draft"]["movements"] if item["key"] != "plank"]
        assert rows == [*expected, movement("press", 5)]
        assert PLANK in answer["draft"]["movements"]
        # Start over for the change that is kept.
        phone.show(*started["movements"])
        assert not phone.save()["conflict"]


def test_an_undo_alone_is_sent_although_the_phone_looks_in_step(client, started):
    phone = Phone(client)
    phone.show(CURL)
    phone.save(answered=False)
    logs_a_plank(client)
    phone.show(SQUAT, CURL)
    assert sets(phone.save()["draft"]) == {"squat": [8, 8], "curl": [12], "plank": [1]}


@pytest.mark.parametrize("arrived", [(), (0,), (1,), (0, 1), (0, 2), (0, 1, 2)])
def test_the_last_of_several_saves_that_arrived_counts(client, started, arrived):
    phone = Phone(client)
    steps = [[CURL], [CURL, movement("press", 5)], [CURL, movement("press", 5, 6)]]
    for index, step in enumerate(steps):
        phone.show(*step)
        phone.save(arrives=index in arrived, answered=False)
        logs_a_plank(client) if index == 1 else None
        phone.reopen() if index == 0 else None
    phone.show(SQUAT, movement("curl", 12, 11), movement("press", 5))
    answer = phone.save()
    assert not answer["conflict"]
    assert sets(answer["draft"]) == {
        "squat": [8, 8],
        "curl": [12, 11],
        "press": [5],
        "plank": [1],
    }


def test_a_removal_on_the_other_device_stays_when_the_save_here_never_arrived(client, started):
    phone = Phone(client)
    phone.show(SQUAT, movement("curl", 12, 11))
    phone.save(arrives=False)
    other = Phone(client)
    other.show(CURL)
    assert not other.save()["conflict"]
    # In step again here: nothing to bring back, and nothing to ask.
    phone.show(SQUAT, CURL)
    assert sets(phone.save()["draft"]) == {"curl": [12]}


def test_the_same_set_changed_on_both_devices_is_asked_about_until_answered(client, started):
    phone = Phone(client)
    phone.show(movement("squat", 8, 9), CURL)
    phone.save(answered=False)
    other = Phone(client)
    other.show(movement("squat", 8, 10), CURL)
    assert not other.save()["conflict"]
    phone.show(SQUAT, CURL)
    for _ in range(2):
        # A refused save is not taken for one that arrived.
        answer = phone.save()
        assert answer["conflict"] and sets(answer["draft"])["squat"] == [8, 10]
        phone.reopen()


@pytest.mark.parametrize("arrives", [True, False])
def test_a_workout_ended_elsewhere_is_asked_about_only_with_unsent_work_here(
    client, started, arrives
):
    phone = Phone(client)
    phone.show(CURL)
    phone.save(arrives=arrives, answered=False)
    now = client.get(PATH).json()
    end = {"draft": None, "base": now["draft"], "revision": now["revision"]}
    assert client.put(PATH, json=end).json()["draft"] is None
    # The other device ended it without the squat only if the removal had arrived.
    phone.show(SQUAT, CURL)
    assert phone.save() == {
        "revision": now["revision"] + 1,
        "draft": None,
        "conflict": arrives,
    }


def test_what_cannot_be_told_is_asked_about(client, started):
    phone = Phone(client)
    phone.show(CURL)
    phone.save(answered=False)
    logs_a_plank(client)
    phone.show(SQUAT, CURL)
    known = phone.body()
    stored = client.get(PATH).json()
    unlisted = deepcopy(known)
    unlisted["unanswered"]["saves"] = [{"device": phone.device, "number": 1}]
    newer = deepcopy(known)
    newer["unanswered"]["saves"][0]["number"] = 0
    broken = deepcopy(known)
    broken["unanswered"]["saves"][0]["draft"] = {"movements": "none"}
    # An older server knows none of the new fields and sees no base at all.
    older = {key: known[key] for key in ("draft", "base", "revision")}
    for body in (unlisted, broken, older):
        assert client.put(PATH, json=body).json() == {**stored, "conflict": True}
    assert client.put(PATH, json=newer).status_code == 422
    assert client.get(PATH).json() == stored


def test_the_drafts_are_only_needed_once_a_save_had_arrived(client, started):
    """A device that saw nobody else's save leaves the drafts out, to keep the save small."""
    for arrives in (False, True):
        phone = Phone(client)
        phone.show(CURL)
        phone.save(arrives=arrives, answered=False)
        phone.show(SQUAT, movement("curl", 12, 11))
        full = phone.body()
        saves = [
            {"device": item["device"], "number": item["number"]}
            for item in full["unanswered"]["saves"]
        ]
        small = {**full, "base": started, "unanswered": {"saves": saves}}
        logs_a_plank(client)
        answer = client.put(PATH, json=small).json()
        assert answer["conflict"] is arrives
        if arrives:
            answer = client.put(PATH, json=full).json()
        assert not answer["conflict"]
        assert sets(answer["draft"]) == {"squat": [8, 8], "curl": [12, 11], "plank": [1]}
        phone = Phone(client)
        phone.show(SQUAT, CURL)
        assert not phone.save()["conflict"]


def test_a_phone_that_lost_its_note_is_asked_only_when_its_save_arrived(client, started):
    for arrives in (False, True):
        phone = Phone(client)
        phone.show(CURL)
        phone.save(arrives=arrives, answered=False)
        phone.waiting = []
        phone.show(SQUAT, CURL, movement("press", 5))
        answer = phone.save()
        assert answer["conflict"] is arrives
        if arrives:
            # Its own version is still there to choose.
            keep = {"draft": phone.local, "base": answer["draft"], "revision": answer["revision"]}
            kept = client.put(PATH, json={**keep, "replace": True, "save": phone.body()["save"]})
            assert sets(kept.json()["draft"]) == sets(phone.local)
            assert not kept.json()["conflict"]
        else:
            phone.show(SQUAT, CURL)
            assert not phone.save()["conflict"]


def test_a_discard_can_be_repeated_after_its_answer_was_lost(client, started):
    phone = Phone(client)
    phone.local = None
    phone.save(answered=False)
    phone.waiting = []
    assert phone.save() == {"revision": 2, "draft": None, "conflict": False}


def test_a_save_may_have_been_forgotten_after_many_other_devices(client, started):
    phone = Phone(client)
    phone.show(CURL)
    phone.save(answered=False)
    for count in range(KEPT_SAVES):
        other = Phone(client)
        other.show(movement("curl", 12, count + 1))
        assert not other.save()["conflict"]
    phone.show(SQUAT, CURL)
    assert phone.save()["conflict"]


@pytest.mark.parametrize("reopened", [False, True])
def test_a_save_that_arrives_late_or_twice_changes_nothing(client, started, reopened):
    phone = Phone(client)
    phone.show(CURL)
    late = phone.body()
    if reopened:
        phone.reopen()
    phone.show(SQUAT, CURL)
    phone.save()
    phone.show(SQUAT, movement("curl", 12, 11))
    twice = phone.body()
    stored = client.put(PATH, json=twice).json()
    for body in (late, twice):
        assert client.put(PATH, json=body).json() == stored
    assert client.get(PATH).json()["revision"] == stored["revision"]


def test_older_apps_get_the_answers_they_always_got(client, started):
    phone = Phone(client)
    phone.show(CURL)
    phone.save()
    now = client.get(PATH).json()
    assert set(now) == {"revision", "draft"}
    # Without the new fields the merge starts from the base that was sent, as before.
    value = {**started, "movements": [SQUAT, movement("curl", 12, 11)]}
    answer = client.put(PATH, json={"draft": value, "base": started, "revision": 1}).json()
    assert set(answer) == {"revision", "draft", "conflict"}
    assert not answer["conflict"] and sets(answer["draft"]) == {"curl": [12, 11]}


def test_a_workout_with_remembered_saves_can_be_finished(client):
    session = str(uuid4())
    payload = {**payload_for(client), "client_session_id": session}
    value = workout(SQUAT, clientSessionId=session)
    phone = Phone(client)
    phone.local = value
    phone.save()
    finish = {
        **payload,
        "active_workout_revision": 1,
        "active_workout_session_id": session,
    }
    assert client.post("/api/workouts", json=finish).status_code == 201
    assert client.get(PATH).json() == {"revision": 2, "draft": None}


def finish_of(client, live: dict, **fields) -> dict:
    """What the app sends for ``live`` when no save of it was ever answered."""
    return {
        **payload_for(client, live["clientSessionId"]),
        "active_workout_session_id": live["clientSessionId"],
        "active_workout_unanswered": True,
        **fields,
    }


def first_save(client, *, arrives: bool) -> dict:
    """A workout just started on a phone, whose first save never got an answer."""
    live = workout(SQUAT, clientSessionId=str(uuid4()))
    phone = Phone(client)
    phone.local = live
    phone.save(arrives=arrives, answered=False)
    return live


def test_a_finish_whose_first_save_never_arrived_is_saved_and_can_be_repeated(client):
    body = finish_of(client, first_save(client, arrives=False))
    saved = client.post("/api/workouts", json=body)
    assert saved.status_code == 201
    again = client.post("/api/workouts", json=body)
    assert again.status_code == 201 and again.json()["id"] == saved.json()["id"]


def test_a_finish_leaves_another_devices_sets_in_the_live_workout(client):
    live = first_save(client, arrives=True)
    logs_a_plank(client)
    stored = client.get(PATH).json()
    refused = client.post("/api/workouts", json=finish_of(client, live))
    assert refused.status_code == 409
    assert refused.json()["error"]["code"] == "active_workout_changed"
    assert client.get(PATH).json() == stored and PLANK in stored["draft"]["movements"]
    assert client.get("/api/workouts").json() == []
    # An installed app that doesn't say so is answered as before.
    older = finish_of(client, live)
    del older["active_workout_unanswered"]
    assert client.post("/api/workouts", json=older).status_code == 201


def test_a_finish_after_only_its_own_save_arrived_names_the_revision_it_found(client):
    body = finish_of(client, first_save(client, arrives=True))
    assert client.post("/api/workouts", json=body).status_code == 409
    body["active_workout_revision"] = client.get(PATH).json()["revision"]
    assert client.post("/api/workouts", json=body).status_code == 201
    assert client.get(PATH).json()["draft"] is None


def test_a_finish_is_not_taken_for_the_different_one_another_device_saved(client):
    live = first_save(client, arrives=True)
    session = live["clientSessionId"]
    theirs = {**payload_for(client, session), "notes": "Finished on the other device"}
    assert client.post("/api/workouts", json=theirs).status_code == 201
    refused = client.post("/api/workouts", json=finish_of(client, live))
    assert refused.status_code == 409
    assert refused.json()["error"]["code"] == "active_workout_changed"
    assert [item["notes"] for item in client.get("/api/workouts").json()] == [theirs["notes"]]


def test_a_resumed_workout_keeps_another_devices_sets_too(client):
    saved = client.post("/api/workouts", json=payload_for(client)).json()
    path = f"/api/workouts/{saved['id']}"
    before = client.get(path).json()
    live = workout(SQUAT, clientSessionId=str(uuid4()), resumingWorkoutId=saved["id"])
    phone = Phone(client)
    phone.local = live
    phone.save(answered=False)
    logs_a_plank(client)
    stored = client.get(PATH).json()
    body = finish_of(client, live, base_revision=saved["revision"], notes="Extra sets")
    assert client.put(path, json=body).status_code == 409
    assert client.get(path).json() == before and client.get(PATH).json() == stored
    body["active_workout_revision"] = stored["revision"]
    assert client.put(path, json=body).json()["notes"] == "Extra sets"


def test_the_migration_keeps_drafts_and_can_be_undone():
    def load(name: str):
        path = Path(__file__).resolve().parents[1] / f"migrations/versions/{name}.py"
        spec = importlib.util.spec_from_file_location(name, path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE users (id TEXT PRIMARY KEY)"))
        connection.execute(text("INSERT INTO users VALUES ('owner')"))
        sync = load("0057_active_workout_sync")
        saves = load("0076_active_workout_recent_saves")
        sync.op = saves.op = Operations(MigrationContext.configure(connection))
        sync.upgrade()
        connection.execute(
            text(
                "INSERT INTO active_workout_sync (user_id, revision, draft, reminder_delivered) "
                "VALUES ('owner', 4, '{\"name\": \"Upper\"}', 0)"
            )
        )
        saves.upgrade()
        rows = text("SELECT revision, draft, recent_saves FROM active_workout_sync")
        assert connection.execute(rows).one() == (4, '{"name": "Upper"}', None)
        saves.downgrade()
        columns = {item["name"] for item in inspect(connection).get_columns("active_workout_sync")}
        assert "recent_saves" not in columns
        assert connection.execute(text("SELECT revision FROM active_workout_sync")).scalar() == 4
