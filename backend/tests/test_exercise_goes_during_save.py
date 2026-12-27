"""One device saves something with an exercise while another device takes that exercise away.

An undone import removes the exercises it brought, and a merge replaces one. The two requests
really compete here: each has its own connection and thread, as on the server.
"""

from concurrent.futures import Future, ThreadPoolExecutor, wait

import pytest
from fastapi.testclient import TestClient
from test_csv_import_safety import csv_file, row
from test_exercise_merge import merge
from test_import_mapping_undo import exercise, split_with, undo, upload
from test_sharing import befriend, share
from test_tracker import upload_machine_photo

from app import machine_settings, routines, tracker, weight_mapping, workout_type_exercises

SPLITS = "/api/routines"
TYPE = "/api/workout-type-exercises"
SETTINGS = {"settings": [{"name": "Seat", "value": "4"}]}


@pytest.fixture
def imported(client):
    """An import that brought "Hammer thing" and "Other thing"."""
    content = csv_file(row(exercise="Hammer thing"), row(exercise="Other thing"))
    return upload(client, content).json()["batch_id"]


@pytest.fixture
def second_device(client):
    with TestClient(client.app) as device:
        device.cookies = client.cookies
        yield device


@pytest.fixture
def meanwhile(monkeypatch):
    """Sends `request` once another request gets to `module.function`, and lets it try to
    overtake: it either ends there, or waits for the database until the first one is done."""
    with ThreadPoolExecutor(max_workers=1) as pool:

        def arrange(module, function: str, request) -> list[Future]:
            sent: list[Future] = []
            original = getattr(module, function)

            def reached(*args, **kwargs):
                if not sent:
                    sent.append(pool.submit(request))
                    wait(sent, timeout=1)
                return original(*args, **kwargs)

            monkeypatch.setattr(module, function, reached)
            return sent

        yield arrange


# Each prepares a save that uses "Hammer thing" and returns it, ready to send.


def new_split(client, _friend):
    content = split_with(exercise(client, "Hammer thing")["id"])
    return lambda: client.post(SPLITS, json=content)


def edited_split(client, _friend):
    split = client.post(SPLITS, json=split_with(exercise(client)["id"])).json()
    content = split_with(exercise(client, "Hammer thing")["id"])
    return lambda: client.put(f"{SPLITS}/{split['id']}", json=content)


def copied_split(client, friend):
    """A friend's split with an exercise of the same name, which the copy uses."""
    share(friend)
    befriend(client, friend)
    assert upload(friend, csv_file(row(exercise="Hammer thing"))).status_code == 201
    theirs = split_with(exercise(friend, "Hammer thing")["id"])
    split = friend.post(SPLITS, json=theirs).json()
    return lambda: client.post(f"{SPLITS}/profile/{friend.user['id']}/{split['id']}/copy")


def captured_split(client, _friend):
    """The last workout of each day's type, here the imported one."""
    kind = client.get("/api/workouts").json()[0]["category"]
    schedule = {
        "name": "Mine",
        "start_date": "2026-07-20",
        "steps": [{"workout_type_id": kind}],
    }
    assert client.put("/api/training-split", json=schedule).status_code == 200
    return lambda: client.post(f"{SPLITS}/from-split")


def type_exercises(client, _friend):
    movements = split_with(exercise(client, "Hammer thing")["id"])["days"][0]["movements"]
    return lambda: client.put(f"{TYPE}/push", json={"movements": movements})


def seat_position(client, _friend):
    path = f"/api/exercises/{exercise(client, 'Hammer thing')['id']}/machine-settings"
    return lambda: client.put(path, json=SETTINGS)


def matched_weights(client, _friend):
    hammer = exercise(client, "Hammer thing")["id"]
    home, travel = (
        upload_machine_photo(client, hammer, name, "blue")["id"] for name in ("Home", "Travel")
    )
    mapping = {
        "enabled": True,
        "reference_machine_id": home,
        "machines": [{"id": travel, "machine_kg": 40, "reference_kg": 50}],
    }
    return lambda: client.put(f"/api/exercises/{hammer}/weight-mapping", json=mapping)


def names(movements) -> list[str]:
    return [item["exercise"]["name"] for item in movements]


def planned(client) -> list[str]:
    """What the member's one split has on its first day, as every screen shows it."""
    [split] = client.get(SPLITS).json()
    return names(split["days"][0]["movements"])


IN_SPLIT = [
    pytest.param(save, routines, id=save.__name__)
    for save in (new_split, edited_split, copied_split, captured_split)
]


@pytest.mark.parametrize(
    ("save", "module"),
    [
        *IN_SPLIT,
        pytest.param(type_exercises, workout_type_exercises, id="type_exercises"),
        pytest.param(seat_position, machine_settings, id="seat_position"),
    ],
)
def test_an_undo_waits_for_a_save_and_keeps_its_exercise(
    client, other_client, second_device, imported, meanwhile, save, module
):
    request = save(client, other_client)
    sent = meanwhile(module, "set_setting", lambda: undo(second_device, imported))

    saved = request()

    assert saved.status_code in (200, 201), saved.text
    undone = sent[0].result()
    assert undone.status_code == 200, undone.text
    kept = [item["name"] for item in client.get("/api/exercises").json() if item["is_custom"]]
    assert "Hammer thing" in kept
    if module is routines:
        assert "Hammer thing" in planned(client)
    elif module is workout_type_exercises:
        assert names(client.get(TYPE).json()[0]["movements"]) == ["Hammer thing"]
    assert client.get("/api/workouts").json() == []


@pytest.mark.parametrize(
    ("save", "module"),
    [
        *IN_SPLIT,
        pytest.param(seat_position, machine_settings, id="seat_position"),
        pytest.param(matched_weights, weight_mapping, id="matched_weights"),
    ],
)
def test_a_merge_waits_for_a_save_and_takes_it_along(
    client, other_client, second_device, imported, meanwhile, save, module
):
    request = save(client, other_client)
    hammer, other = exercise(client, "Hammer thing"), exercise(client, "Other thing")
    sent = meanwhile(module, "set_setting", lambda: merge(second_device, hammer, other))

    saved = request()

    assert saved.status_code in (200, 201), saved.text
    merged = sent[0].result()
    assert merged.status_code == 200, merged.text
    if module is routines:
        # The imported workout, which a captured split repeats, had both. Whether the merge then
        # leaves two entries or joins them is not decided here.
        plan = planned(client)
        assert set(plan) == {"Other thing"}
        assert len(plan) in ((1, 2) if save is captured_split else (1,))
    elif module is machine_settings:
        path = f"/api/exercises/{other['id']}/machine-settings"
        assert client.get(path).json() == SETTINGS
    else:
        mapping = client.get(f"/api/exercises/{other['id']}/weight-mapping").json()
        assert mapping["enabled"] and 40 in [item["machine_kg"] for item in mapping["machines"]]


@pytest.mark.parametrize(
    ("save", "status", "message"),
    [
        (new_split, 422, "No longer in your library: day 1, exercise 1."),
        (edited_split, 422, "No longer in your library: day 1, exercise 1."),
        (type_exercises, 422, "No longer in your library: exercise 1."),
        (seat_position, 404, "Exercise was not found."),
    ],
)
def test_a_save_waits_for_an_undo_and_is_refused(
    client, other_client, second_device, imported, meanwhile, save, status, message
):
    request = save(client, other_client)
    before = {path: client.get(path).json() for path in (SPLITS, TYPE)}
    # By then the undo has removed the exercise, and has not finished yet.
    sent = meanwhile(tracker, "rebuild_personal_records", request)

    undone = undo(second_device, imported)

    assert undone.status_code == 200 and undone.json()["exercises_removed"] == 2, undone.text
    saved = sent[0].result()
    assert saved.status_code == status, saved.text
    assert saved.json()["error"]["message"].startswith(message)
    assert {path: client.get(path).json() for path in (SPLITS, TYPE)} == before


def test_a_copy_that_waited_for_an_undo_brings_the_exercise_along(
    client, other_client, second_device, imported, meanwhile
):
    request = copied_split(client, other_client)
    sent = meanwhile(tracker, "rebuild_personal_records", request)
    assert undo(second_device, imported).json()["exercises_removed"] == 2
    assert sent[0].result().status_code == 201
    assert planned(client) == ["Hammer thing"]


def test_a_copy_that_waited_for_a_friendship_to_end_is_refused(client, other_client, meanwhile):
    request = copied_split(client, other_client)
    share(other_client, "followers")
    friend = f"/api/sharing/friends/{client.user['id']}"
    # Another save holds the database until then, so the copy cannot start yet.
    sent = meanwhile(routines, "begin_write", lambda: other_client.delete(friend))
    refused = request()
    assert sent[0].result().status_code == 204
    assert (refused.status_code, refused.json()["error"]["code"]) == (403, "friend_required")
    assert client.get(SPLITS).json() == []


def test_a_refused_split_says_where_to_correct_it_and_can_be_saved_then(client, imported):
    bench, hammer, other = (
        exercise(client, name)["id"]
        for name in ("Barbell Bench Press", "Hammer thing", "Other thing")
    )
    content = split_with(bench, hammer)
    content["days"].append(
        {"workout_type_id": "pull", "movements": split_with(other)["days"][0]["movements"]}
    )
    assert undo(client, imported).status_code == 200

    refused = client.post(SPLITS, json=content)
    assert refused.status_code == 422
    assert refused.json()["error"]["message"] == (
        "No longer in your library: day 1, exercise 2; day 3, exercise 1. "
        "Choose another exercise there or remove it."
    )
    assert client.get(SPLITS).json() == []

    content["days"][0]["movements"].pop()
    content["days"][2]["movements"][0]["exercise_id"] = bench
    assert client.post(SPLITS, json=content).status_code == 201


@pytest.mark.parametrize("overtaken", ["use", "delete"])
def test_a_split_in_use_is_never_one_that_was_just_deleted(
    client, second_device, meanwhile, overtaken
):
    content = split_with(exercise(client)["id"])
    del content["schedule"]
    path = f"{SPLITS}/{client.post(SPLITS, json=content).json()['id']}"
    requests = {
        "use": lambda device: device.post(f"{path}/use", json={"start_date": "2026-07-20"}),
        "delete": lambda device: device.delete(path),
    }
    first = requests.pop(overtaken)
    [second] = requests.values()
    # The last step before each is saved: neither has written anything before it.
    function = "set_setting" if overtaken == "use" else "bump_workout_cache_revision"
    sent = meanwhile(routines, function, lambda: second(second_device))

    assert first(client).is_success
    sent[0].result()

    assert client.get(SPLITS).json() == []
    home = client.get("/api/dashboard?on_date=2026-07-20")
    assert home.status_code == 200, home.text
