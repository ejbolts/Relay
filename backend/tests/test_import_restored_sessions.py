"""A deleted session that an import brings back is one session again: its deletion hides nothing.

Every session here has the same day, exercise and sets, so only their number tells them apart.
"""

import json
import random

import pytest
from test_account_archive import download
from test_account_archive import send as send_archive
from test_cardio_csv import csv_content
from test_import_newer_export import exercises, forget_like_an_older_batch, workouts
from test_workout_app_import import HEVY, STRONG, csv_file, hevy_row, strong_row

from app import tracker
from app.database import SessionLocal
from app.import_memory import PREFIX
from app.models import UserSetting

HOURS = {"Morning": 8, "Evening": 18, "Night": 22}
BATCHES = "/api/workouts/import/batches"


def gym_file(names):
    day = {"Date Lifted": "2026-10-10", "Exercise": "Bench Press", "Weight (kg)": "80", "Reps": "8"}
    return csv_content([{**day, "Workout ID": name, "Workout name": name} for name in names])


def cardio_file(names):
    day = {"Date Lifted": "2026-10-10", "Exercise": "Odd erg", "Exercise kind": "cardio"}
    done = {
        "Duration (seconds)": "1200",
        "Distance (km)": "4",
        "Cardio session calories (kcal)": 90,
    }
    return csv_content(
        [{**day, **done, "Workout ID": name, "Workout name": name} for name in names]
    )


def hevy_file(names, *more):
    return csv_file(
        HEVY,
        *(
            hevy_row(
                title=name,
                start_time=f"10 Oct 2026, {HOURS[name]:02}:00",
                end_time=f"10 Oct 2026, {HOURS[name]:02}:45",
                exercise_title="Bench Press (Barbell)",
                rpe="8",
            )
            for name in names
        ),
        *more,
    )


def strong_file(names, *more):
    return csv_file(
        STRONG,
        *(
            strong_row(**{"Date": f"2026-10-10 {HOURS[name]:02}:00:00", "Workout Name": name})
            for name in names
        ),
        *more,
    )


def strong_file_with_another_day():
    """Morning and a day that is new, or nothing would be remembered of the file."""
    return strong_file(["Morning"], strong_row(Date="2026-10-12 08:00:00"))


FILES = {
    "gym": gym_file,
    "strengthlevel": gym_file,
    "hevy": hevy_file,
    "strong": strong_file,
    "cardio": cardio_file,
}


def upload(client, names, path="", *, source="gym", raw=None, **options):
    response = client.post(
        f"/api/workouts/import{path}",
        files={"file": ("export.csv", raw or FILES[source](names), "text/csv")},
        data={"source": "gym" if source == "cardio" else source, **options},
    )
    assert response.status_code in (200, 201), response.text
    return response.json()


def review(client, names, **options):
    """How many sessions an import would add, and how many it leaves out as deleted."""
    preview = upload(client, names, "/preview", **options)
    return preview["workouts_to_create"], preview["workouts_deleted"]


def add(client, names, **options):
    """Import after a review, which must have said the same."""
    promised, _ = review(client, names, **options)
    result = upload(client, names, **options)
    assert result["workouts_created"] == promised
    return result["batch_id"]


def restore(client, names, **options):
    return add(client, names, restore_deleted="true", **options)


def delete(client, name=None):
    saved = next(item for item in workouts(client) if name in (None, item["name"]))
    assert client.delete(f"/api/workouts/{saved['id']}").status_code == 204


def undo(client, batch_id):
    response = client.delete(f"{BATCHES}/{batch_id}")
    assert response.status_code == 200, response.text
    return response.json()["workouts_removed"]


def correct(client, name=None):
    """Change a workout, so that its sets no longer fit the file."""
    saved = next(item for item in workouts(client) if name in (None, item["name"]))
    body = {key: saved[key] for key in ("name", "workout_date", "category")}
    exercise_id = saved["movements"][0]["exercise"]["id"]
    body["movements"] = [
        {"exercise_id": exercise_id, "sets": [{"weight_kg": 85, "reps": 5, "completed": True}]}
    ]
    body["base_revision"] = saved["revision"]
    response = client.put(f"/api/workouts/{saved['id']}", json=body)
    assert response.status_code == 200, response.text


def as_before_restores_were_kept():
    with SessionLocal() as db:
        for row in db.query(UserSetting).filter(UserSetting.key.startswith(PREFIX)):
            saved = json.loads(row.value)
            saved.pop("replaced", None)
            row.value = json.dumps(saved)
        db.commit()


def bring_back(client, **options):
    first = add(client, ["Morning"], **options)
    delete(client)
    assert review(client, ["Morning"], **options) == (0, 1)
    return first, restore(client, ["Morning"], **options)


@pytest.mark.parametrize("source", FILES)
def test_a_newer_export_of_any_app_adds_the_second_session(client, source):
    bring_back(client, source=source)
    both = ["Morning", "Evening"]
    assert review(client, both, source=source) == (1, 0)
    add(client, both, source=source)
    assert len(workouts(client)) == 2
    assert review(client, both, source=source) == (0, 0)
    assert add(client, both, source=source) is None
    assert len(workouts(client)) == 2


def test_relays_own_export_adds_the_second_session(client, other_client):
    def export():
        return other_client.get("/api/workouts/export.csv").content

    upload(other_client, ["Morning"])
    first = export()
    upload(other_client, ["Morning", "Evening"])
    both = export()
    add(client, [], raw=first)
    delete(client)
    restore(client, [], raw=first)
    assert review(client, [], raw=both) == (1, 0)
    add(client, [], raw=both)
    assert review(client, [], raw=both) == (0, 0)


def test_the_second_session_can_come_in_its_own_file(client):
    bring_back(client)
    # Alone it can't be told from the first one. With it, there are two.
    assert review(client, ["Evening"]) == (0, 0)
    add(client, ["Evening", "Morning"])
    assert review(client, ["Evening"]) == review(client, ["Morning"]) == (0, 0)
    delete(client)
    assert review(client, ["Evening", "Morning"]) == (0, 1)


def test_identical_sessions_keep_their_own_names(client):
    """The names are all that tells them apart, and notes and duration go with them."""
    both = ["Evening", "Morning"]
    bring_back(client)
    add(client, both)
    assert sorted(item["name"] for item in workouts(client)) == both
    for name in both:
        delete(client, name)
        preview = upload(client, both, "/preview")
        assert [item["name"] for item in preview["sessions"] if item["deleted"]] == [name]
        restore(client, both)
        assert sorted(item["name"] for item in workouts(client)) == both


@pytest.mark.parametrize("name", ["Morning", "Evening"])
def test_a_session_of_an_older_import_keeps_its_name(client, name):
    both = ["Evening", "Morning"]
    add(client, [name])
    forget_like_an_older_batch()
    add(client, both)
    assert sorted(item["name"] for item in workouts(client)) == both


def test_one_of_two_deleted_sessions_stays_deleted(client):
    both = ["Morning", "Evening"]
    add(client, both)
    delete(client)
    assert review(client, both) == (0, 1)
    delete(client)
    assert review(client, both) == (0, 2)

    # An older file, with one of them.
    restore(client, ["Morning"])
    assert review(client, both) == (0, 1)
    assert review(client, [*both, "Night"]) == (1, 1)
    restore(client, both)
    assert review(client, both) == (0, 0)
    assert review(client, [*both, "Night"]) == (1, 0)
    assert len(workouts(client)) == 2


def test_a_session_deleted_again_is_one_deleted_session(client):
    both = ["Morning", "Evening"]
    bring_back(client)
    for _ in range(2):
        delete(client)
        assert review(client, ["Morning"]) == (0, 1)
        assert review(client, both) == (1, 1)
        restore(client, ["Morning"])
        assert review(client, both) == (1, 0)


def test_undoing_the_import_that_brought_it_back_deletes_it_again(client):
    both = ["Morning", "Evening"]
    first, again = bring_back(client)
    assert undo(client, again) == 1
    assert review(client, ["Morning"]) == (0, 1)
    assert add(client, ["Morning"]) is None
    assert workouts(client) == []
    assert review(client, both) == (1, 1)

    # Brought back once more, and the first import undone: nothing is left to count as deleted.
    again = restore(client, ["Morning"])
    assert undo(client, first) == 0
    assert review(client, both) == (1, 0)
    undo(client, again)
    assert review(client, both) == (2, 0)


def test_undoing_one_of_several_restores_leaves_the_others(client):
    both = ["Morning", "Evening"]
    _, second = bring_back(client)
    delete(client)
    third = restore(client, ["Morning"])
    assert undo(client, second) == 0
    assert review(client, both) == (1, 0)
    assert undo(client, third) == 1
    assert review(client, both) == (1, 1)


def test_undoing_a_later_import_keeps_the_restored_session(client):
    both = ["Morning", "Evening"]
    bring_back(client)
    later = add(client, both)
    assert undo(client, later) == 1
    assert [item["name"] for item in workouts(client)] == ["Morning"]
    assert review(client, both) == (1, 0)


def test_a_refused_undo_changes_nothing(client, other_client, monkeypatch):
    both = ["Morning", "Evening"]
    _, again = bring_back(client)
    assert other_client.delete(f"{BATCHES}/{again}").status_code == 404

    def fail(*_):
        raise RuntimeError("stopped")

    with monkeypatch.context() as patch:
        patch.setattr(tracker, "reconcile_profile_awards", fail)
        with pytest.raises(RuntimeError):
            client.delete(f"{BATCHES}/{again}")
    assert len(workouts(client)) == 1
    assert review(client, both) == (1, 0)
    assert undo(client, again) == 1
    assert client.delete(f"{BATCHES}/{again}").status_code == 404
    assert review(client, both) == (1, 1)


def test_a_corrected_restored_workout_is_still_the_session(client):
    both = ["Morning", "Evening"]
    _, again = bring_back(client)
    correct(client)
    assert review(client, both) == (1, 0)
    assert undo(client, again) == 1
    assert workouts(client) == []
    assert review(client, both) == (1, 1)


def test_every_app_that_knew_the_session_sees_it_back(client):
    """Two apps name the exercise differently, so each knows the session by its own names."""
    both = ["Morning", "Evening"]
    add(client, ["Morning"], source="hevy")
    more = strong_file_with_another_day()
    assert review(client, [], source="strong", raw=more) == (1, 0)
    add(client, [], source="strong", raw=more)
    delete(client, name="Morning")
    delete(client)
    assert review(client, ["Morning"], source="strong") == (0, 1)

    again = restore(client, ["Morning"], source="hevy")
    correct(client)
    for source in ("hevy", "strong"):
        assert review(client, ["Morning"], source=source) == (0, 0)
        assert review(client, both, source=source) == (1, 0)
    undo(client, again)
    for source in ("hevy", "strong"):
        assert review(client, both, source=source) == (1, 1)


@pytest.mark.parametrize("first_undone", [False, True])
def test_undoing_a_restore_counts_for_an_app_that_met_it_only_afterwards(client, first_undone):
    first, again = bring_back(client, source="hevy")
    more = strong_file_with_another_day()
    add(client, [], source="strong", raw=more)
    if first_undone:
        undo(client, first)
    assert undo(client, again) == 1
    # With both imports undone, nothing is left that was deleted.
    assert review(client, [], source="strong", raw=more) == ((1, 0) if first_undone else (0, 1))


def test_a_session_deleted_in_two_apps_is_one_deleted_session(client):
    both = ["Morning", "Evening"]
    add(client, ["Morning"], source="hevy")
    delete(client)
    # The other app names the exercise differently, so it can't know that this is the deleted one.
    _, again = bring_back(client, source="strong")
    later = hevy_file(["Morning"], hevy_row(start_time="12 Oct 2026, 08:00", end_time=""))
    add(client, [], source="hevy", raw=later)
    for source in ("hevy", "strong"):
        assert review(client, both, source=source) == (1, 0)
    assert undo(client, again) == 1
    for source in ("hevy", "strong"):
        assert review(client, both, source=source) == (1, 1)


def test_a_deleted_session_logged_again_by_hand_is_not_deleted(client):
    both = ["Morning", "Evening"]
    add(client, ["Morning"])
    (saved,) = workouts(client)
    delete(client)
    body = {key: saved[key] for key in ("name", "workout_date", "category")}
    exercise_id = saved["movements"][0]["exercise"]["id"]
    body["movements"] = [
        {"exercise_id": exercise_id, "sets": [{"weight_kg": 80, "reps": 8, "completed": True}]}
    ]
    assert client.post("/api/workouts", json=body).status_code == 201

    more = gym_file(["Morning"]) + b"2026-10-12,Bench Press,80,,8\r\n"
    later = add(client, [], raw=more)
    assert review(client, both) == (1, 0)
    # The import that saw it is undone: what is deleted and what is here are two things again.
    undo(client, later)
    assert review(client, ["Morning"]) == (0, 0)
    assert review(client, both) == (0, 1)


def test_a_merged_exercise_and_a_restored_backup_change_nothing(client):
    both = ["Morning", "Evening"]
    names = {"raw": gym_file(["Morning"]).replace(b"Bench Press", b"My press")}
    later = {"raw": gym_file(both).replace(b"Bench Press", b"My press")}
    add(client, [], **names)
    deleted = download(client)
    delete(client)
    after_delete = download(client)
    source = exercises(client)["My press"]
    body = {key: source[key] for key in ("category", "kind", "muscle_group", "equipment")}
    again = restore(client, [], **names)
    target = client.post("/api/exercises", json={"name": "Tidy press", **body}).json()
    merged = client.post(
        f"/api/exercises/{source['id']}/merge", json={"target_exercise_id": target["id"]}
    )
    assert merged.status_code == 200, merged.text
    assert review(client, [], **later) == (1, 0)
    brought_back = download(client)

    # Each backup brings its own moment back: before the deletion, after it and after the restore.
    for archive, expected in ((deleted, (1, 0)), (after_delete, (1, 1)), (brought_back, (1, 0))):
        assert send_archive(client, archive).status_code == 200
        assert review(client, [], **later) == expected
    undo(client, again)
    assert review(client, [], **later) == (1, 1)


def test_accounts_know_nothing_of_each_others_restores(client, other_client):
    both = ["Morning", "Evening"]
    for member in (client, other_client):
        add(member, ["Morning"])
        delete(member)
    restore(client, ["Morning"])
    assert review(client, both) == (1, 0)
    assert review(other_client, both) == (1, 1)
    restore(other_client, ["Morning"])
    delete(client)
    assert (review(client, both), review(other_client, both)) == ((1, 1), (1, 0))


def test_a_session_brought_back_before_this_was_kept(client):
    """The settings hold a restored workout and the old deletion, and nothing that links them."""
    both = ["Morning", "Evening"]
    _, again = bring_back(client)
    as_before_restores_were_kept()
    assert review(client, ["Morning"]) == (0, 0)
    assert review(client, both) == (1, 0)
    # Deleted and brought back once more, the older restore undone: still one session.
    delete(client)
    assert review(client, both) == (1, 1)
    third = restore(client, ["Morning"])
    assert undo(client, again) == 0
    assert review(client, both) == (1, 0)
    undo(client, third)
    assert review(client, both) == (1, 1)


def test_a_session_brought_back_twice_before_this_was_kept(client):
    both = ["Morning", "Evening"]
    bring_back(client)
    delete(client)
    restore(client, ["Morning"])
    as_before_restores_were_kept()
    assert review(client, ["Morning"]) == (0, 0)
    assert review(client, both) == (1, 0)


def test_two_sessions_of_two_older_imports_are_both_known(client):
    both = ["Morning", "Evening"]
    add(client, ["Morning"])
    add(client, both)
    as_before_restores_were_kept()
    correct(client, "Morning")
    assert review(client, both) == (0, 0)
    # Deleted, it looks like a session that was brought back. So it is offered, and the review
    # says why.
    delete(client, "Morning")
    preview = upload(client, both, "/preview")
    assert (preview["workouts_to_create"], preview["workouts_deleted"]) == (1, 0)
    assert "If you corrected or deleted it since, it comes in again." in preview["warnings"][0]


def test_two_sessions_imported_before_this_was_kept_stay_two(client):
    both = ["Morning", "Evening"]
    add(client, both)
    as_before_restores_were_kept()
    delete(client)
    assert review(client, both) == (0, 1)
    delete(client)
    assert review(client, both) == (0, 2)
    again = restore(client, ["Morning"])
    as_before_restores_were_kept()
    assert review(client, both) == (0, 1)
    undo(client, again)
    restore(client, both)
    as_before_restores_were_kept()
    assert review(client, [*both, "Night"]) == (1, 0)


def test_a_session_imported_again_with_1_4_2(client):
    """That release remembered no sessions and brought every deleted one back."""
    both = ["Morning", "Evening"]
    bring_back(client)
    forget_like_an_older_batch()
    assert review(client, both) == (1, 0)
    add(client, both)
    delete(client)
    assert review(client, both) == (0, 1)
    restore(client, both)
    assert review(client, [*both, "Night"]) == (1, 0)


@pytest.mark.parametrize("seed", range(6))
def test_any_order_of_deletions_restores_and_undos(client, seed):
    """Each session is a list of the workouts it was, newest last: (import, workout id).

    They are in the order of the imports that know them, which is the order they are restored in.
    """
    chance = random.Random(seed)
    names = list(HOURS)
    sessions = []
    batches = []
    imports = []
    for _ in range(16):
        ids = {item["id"] for item in workouts(client)}
        step = chance.choice(["import", "import", "delete", "delete", "undo"])
        if step == "delete" and ids:
            assert client.delete(f"/api/workouts/{chance.choice(sorted(ids))}").status_code == 204
        elif step == "undo" and batches:
            batch = batches.pop(chance.randrange(len(batches)))
            undo(client, batch)
            sessions = [[item for item in one if item[0] != batch] for one in sessions]
            sessions = sorted(filter(None, sessions), key=lambda one: imports.index(one[0][0]))
        elif step == "import":
            sent = names[: chance.randrange(1, 4)]
            again = chance.random() < 0.7
            here = [one for one in sessions if one[-1][1] in ids]
            deleted = [one for one in sessions if one[-1][1] not in ids]
            left = max(0, len(sent) - len(here))
            gone = min(left, len(deleted))
            expected = left if again else left - gone
            assert review(client, sent, restore_deleted=str(again).lower()) == (expected, gone)
            batch = add(client, sent, restore_deleted=str(again).lower())
            added = [item for item in workouts(client) if item["id"] not in ids]
            new = [item["id"] for item in sorted(added, key=lambda item: item["name"])]
            assert len(new) == expected
            if new:
                batches.append(batch)
                imports.append(batch)
            for one in deleted[: gone if again else 0]:
                one.append((batch, new.pop(0)))
            sessions += [[(batch, item)] for item in new]
