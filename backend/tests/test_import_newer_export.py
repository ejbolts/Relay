"""Importing a newer export of the same app adds only what is new, whatever the member tidied up."""

import json
from datetime import date, timedelta

import pytest

from app.database import SessionLocal
from app.import_memory import PREFIX
from app.models import ImportBatch, UserSetting

HEAD = "Date Lifted,Exercise,Weight (kg),Reps\n"
DAY = date(2026, 7, 1)
NAME = "Hammer strength thing"


def line(day, weight, *, name=NAME, reps=10):
    return f"{DAY + timedelta(days=day)},{name},{weight},{reps}\n"


FIRST = [line(day, 40 + day) + line(day, 20, name="Leg Press") for day in range(10)]
NEW = line(20, 60)


def send(client, rows, path="", *, mappings=None, source="gym", **data):
    response = client.post(
        f"/api/workouts/import{path}",
        files={"file": ("export.csv", (HEAD + "".join(rows)).encode(), "text/csv")},
        data={"source": source, "exercise_mappings": json.dumps(mappings or {}), **data},
    )
    assert response.status_code in (200, 201), response.text
    return response.json()


def exercises(client):
    return {item["name"]: item for item in client.get("/api/exercises").json()}


def workouts(client):
    return client.get("/api/workouts").json()


def remembered():
    with SessionLocal() as db:
        return db.query(UserSetting).filter(UserSetting.key.startswith(PREFIX)).count()


def forget_like_an_older_batch():
    """Imports saved before names and sessions were remembered."""
    with SessionLocal() as db:
        db.query(UserSetting).filter(UserSetting.key.startswith(PREFIX)).delete()
        db.commit()


def nothing(client):
    return NAME


def rename(client):
    exercise = exercises(client)[NAME]
    response = client.patch(f"/api/exercises/{exercise['id']}", json={"name": "Hammer Row"})
    assert response.status_code == 200, response.text
    return "Hammer Row"


def merge(client):
    source = exercises(client)[NAME]
    body = {key: source[key] for key in ("category", "kind", "muscle_group", "equipment")}
    target = client.post("/api/exercises", json={"name": "Hammer Row", **body})
    assert target.status_code == 201, target.text
    response = client.post(
        f"/api/exercises/{source['id']}/merge", json={"target_exercise_id": target.json()["id"]}
    )
    assert response.status_code == 200, response.text
    return "Hammer Row"


@pytest.mark.parametrize("older_batch", [False, True])
@pytest.mark.parametrize("tidy", [nothing, rename, merge])
def test_a_newer_export_adds_only_the_new_workout(client, tidy, older_batch):
    assert send(client, FIRST)["workouts_created"] == 10
    name = tidy(client)
    if older_batch:
        forget_like_an_older_batch()

    preview = send(client, [*FIRST, NEW], "/preview")
    assert (preview["workouts_to_create"], preview["workouts_to_skip"]) == (1, 10)
    assert preview["workouts_deleted"] == 0
    assert preview["new_exercises"] == []
    saved = send(client, [*FIRST, NEW])

    assert (saved["workouts_created"], saved["workouts_skipped"]) == (1, 10)
    assert saved["exercises_created"] == 0
    assert len(workouts(client)) == 11
    newest = max(workouts(client), key=lambda item: item["workout_date"])
    assert newest["movements"][0]["exercise"]["name"] == name
    assert send(client, [*FIRST, NEW], "/preview")["workouts_to_create"] == 0


def test_a_match_chosen_by_hand_is_remembered(client):
    target = exercises(client)["Seated Machine Row"]
    assert send(client, FIRST, mappings={NAME: target["id"]})["workouts_created"] == 10

    preview = send(client, [*FIRST, NEW], "/preview")
    match = next(item for item in preview["exercise_matches"] if item["incoming_name"] == NAME)
    assert match["exercise_id"] == target["id"]
    assert (preview["workouts_to_create"], preview["new_exercises"]) == (1, [])
    assert send(client, [*FIRST, NEW])["workouts_created"] == 1

    # Another choice files the new workouts there and still knows the earlier ones.
    other = exercises(client)["Lat Pulldown"]
    again = send(client, [*FIRST, NEW, line(21, 61)], "/preview", mappings={NAME: other["id"]})
    assert (again["workouts_to_create"], again["workouts_to_skip"]) == (1, 11)
    assert send(client, [*FIRST, NEW, line(21, 61)], mappings={NAME: other["id"]})
    after = send(client, [*FIRST, NEW, line(21, 61)], "/preview")
    match = next(item for item in after["exercise_matches"] if item["incoming_name"] == NAME)
    assert match["exercise_id"] == other["id"]


def test_a_match_chosen_before_matches_were_remembered_gives_no_doubles(client):
    target = exercises(client)["Seated Machine Row"]
    send(client, FIRST, mappings={NAME: target["id"]})
    forget_like_an_older_batch()

    # Only the day and the sets still fit. The member says whether they are the same.
    preview = send(client, [*FIRST, NEW], "/preview")
    assert (preview["workouts_to_create"], preview["workouts_similar"]) == (11, 10)
    assert preview["warnings"][0] == (
        "10 sessions look like ones you already have: same day and sets, under another exercise. "
        "If they are the same, match that exercise."
    )
    left_out = send(client, [*FIRST, NEW], "/preview", leave_out_similar="true")
    assert (left_out["workouts_to_create"], left_out["workouts_similar"]) == (1, 10)
    assert not any("look like" in warning for warning in left_out["warnings"])
    # Matching the exercise once more says the same, in every version of the app.
    matched = send(client, [*FIRST, NEW], "/preview", mappings={NAME: target["id"]})
    assert (matched["workouts_to_create"], matched["workouts_similar"]) == (1, 0)

    assert send(client, [*FIRST, NEW], leave_out_similar="true")["workouts_created"] == 1
    assert len(workouts(client)) == 11
    # The answer is remembered.
    after = send(client, [*FIRST, NEW], "/preview")
    assert (after["workouts_to_create"], after["workouts_similar"]) == (0, 0)


def test_a_corrected_or_moved_workout_is_still_known(client):
    send(client, FIRST)
    first, second = sorted(workouts(client), key=lambda item: item["workout_date"])[:2]
    for saved, change in ((first, {}), (second, {"workout_date": "2026-06-20"})):
        body = {
            "name": saved["name"],
            "workout_date": saved["workout_date"],
            "category": saved["category"],
            "base_revision": saved["revision"],
            "movements": [
                {
                    "exercise_id": movement["exercise"]["id"],
                    "sets": [{"weight_kg": 42.5, "reps": 9, "completed": True}],
                }
                for movement in saved["movements"]
            ],
            **change,
        }
        response = client.put(f"/api/workouts/{saved['id']}", json=body)
        assert response.status_code == 200, response.text

    assert send(client, [*FIRST, NEW])["workouts_created"] == 1
    assert len(workouts(client)) == 11


def test_a_deleted_workout_stays_deleted_until_it_is_asked_for(client, other_client):
    send(client, FIRST)
    oldest = min(workouts(client), key=lambda item: item["workout_date"])
    assert client.delete(f"/api/workouts/{oldest['id']}").status_code == 204

    preview = send(client, [*FIRST, NEW], "/preview")
    assert (preview["workouts_to_create"], preview["workouts_to_skip"]) == (1, 10)
    assert preview["workouts_deleted"] == 1
    assert [item["workout_date"] for item in preview["sessions"] if item["deleted"]] == [
        oldest["workout_date"]
    ]
    assert send(client, [*FIRST, NEW])["workouts_created"] == 1
    assert len(workouts(client)) == 10

    asked = send(client, [*FIRST, NEW], "/preview", restore_deleted="true")
    assert (asked["workouts_to_create"], asked["workouts_deleted"]) == (1, 1)
    assert send(client, [*FIRST, NEW], restore_deleted="true")["workouts_created"] == 1
    assert len(workouts(client)) == 11
    done = send(client, [*FIRST, NEW], "/preview")
    assert (done["workouts_to_create"], done["workouts_deleted"]) == (0, 0)

    # Another member's import of the same file knows nothing of this.
    assert send(other_client, [*FIRST, NEW])["workouts_created"] == 11


def test_a_workout_of_an_older_import_is_known_after_the_next_one(client):
    send(client, FIRST)
    forget_like_an_older_batch()
    send(client, [*FIRST, NEW])
    oldest = min(workouts(client), key=lambda item: item["workout_date"])
    client.delete(f"/api/workouts/{oldest['id']}")
    assert send(client, [*FIRST, NEW], "/preview")["workouts_deleted"] == 1


def test_an_undone_import_can_be_imported_again(client):
    first = send(client, FIRST)
    forget_like_an_older_batch()
    second = send(client, [*FIRST, NEW])
    path = "/api/workouts/import/batches"
    assert client.delete(f"{path}/{first['batch_id']}").status_code == 200
    preview = send(client, [*FIRST, NEW], "/preview")
    assert (preview["workouts_to_create"], preview["workouts_deleted"]) == (10, 0)
    assert client.delete(f"{path}/{second['batch_id']}").status_code == 200
    assert remembered() == 0
    assert send(client, [*FIRST, NEW])["workouts_created"] == 11


def test_doubled_workouts_go_with_the_undo_of_the_second_import(client):
    """How a member whose history was doubled before gets it right."""
    send(client, FIRST)
    tidied = rename(client)
    forget_like_an_older_batch()
    with SessionLocal() as db:
        db.query(ImportBatch).update({"source": "hevy"})
        db.commit()
    doubled = send(client, [*FIRST, NEW])
    assert doubled["workouts_created"] == 11
    with SessionLocal() as db:
        db.query(ImportBatch).update({"source": "gym"})
        db.commit()
    forget_like_an_older_batch()

    # Left as it is, a further export adds nothing twice.
    assert send(client, [*FIRST, NEW], "/preview")["workouts_to_create"] == 0
    client.delete(f"/api/workouts/import/batches/{doubled['batch_id']}")
    assert send(client, [*FIRST, NEW])["workouts_created"] == 1
    assert len(workouts(client)) == 11
    assert NAME not in exercises(client) and tidied in exercises(client)


def test_the_same_sets_with_another_exercise_are_a_new_workout(client):
    """A second workout of the same day with the same numbers is not mistaken for the first."""
    head = "Date Lifted,Exercise,Weight (kg),Reps,Workout ID,Workout name\n"

    def rows(*names):
        return [f"2026-07-01,{name},50,10,{name},{name}\n" for name in names]

    def send_sessions(names, path=""):
        response = client.post(
            f"/api/workouts/import{path}",
            files={"file": ("export.csv", (head + "".join(rows(*names))).encode(), "text/csv")},
        )
        assert response.status_code in (200, 201), response.text
        return response.json()

    assert send_sessions(["Leg Press"])["workouts_created"] == 1
    assert send_sessions(["Lat Pulldown", "Leg Press"])["workouts_created"] == 1
    assert len(workouts(client)) == 2


def test_what_one_app_calls_an_exercise_means_nothing_for_another(client):
    target = exercises(client)["Seated Machine Row"]
    send(client, FIRST, mappings={NAME: target["id"]})
    preview = send(client, [line(30, 50)], "/preview", source="strengthlevel")
    assert preview["new_exercises"] == [NAME]


def test_a_remembered_exercise_that_is_gone_is_made_again(client):
    batch = send(client, FIRST[:1])
    send(client, FIRST[1:2])
    client.delete(f"/api/workouts/import/batches/{batch['batch_id']}")
    assert send(client, [*FIRST[:3]])["workouts_created"] == 2
    assert len(workouts(client)) == 3


@pytest.mark.parametrize("older_batch", [False, True])
def test_a_file_with_another_exercise_is_not_taken_for_an_earlier_one(client, older_batch):
    """One file per exercise: the same day and numbers do not make them the same workout."""

    def days(name):
        return [line(day, 40, name=name) for day in range(4)]

    assert send(client, days("Leg Press"))["workouts_created"] == 4
    if older_batch:
        forget_like_an_older_batch()
    # An older import may have been matched by hand, so its workouts could be any exercise.
    similar = send(client, days("Lat Pulldown"), "/preview")["workouts_similar"]
    assert similar == (4 if older_batch else 0)
    assert send(client, days("Lat Pulldown"))["workouts_created"] == 4
    # Under a name nobody knows it could be either, so it is said and still added.
    assert send(client, days(NAME), "/preview")["workouts_similar"] == 4
    assert send(client, days(NAME))["workouts_created"] == 4
    assert len(workouts(client)) == 12
    assert send(client, [*days(NAME), NEW])["workouts_created"] == 1


def test_an_exercise_renamed_in_the_other_app_is_named_in_the_review(client):
    send(client, [*FIRST, line(11, 20, name="Leg Press")])
    renamed = [row.replace(NAME, "Hammer Row") for row in FIRST]
    rows = [*renamed, line(11, 20, name="Leg Press"), NEW]
    assert send(client, rows, "/preview")["workouts_similar"] == 10
    saved = send(client, rows, leave_out_similar="true")
    assert (saved["workouts_created"], saved["workouts_skipped"]) == (1, 11)


def test_the_review_says_what_an_older_import_cannot_tell(client):
    """An import from before sessions were remembered does not know what was deleted since."""

    def said(preview):
        return [item for item in preview["warnings"] if "last import" in item]

    assert said(send(client, FIRST, "/preview")) == []
    send(client, FIRST)
    assert said(send(client, [*FIRST, line(400, 60)], "/preview")) == []
    forget_like_an_older_batch()
    oldest = min(workouts(client), key=lambda item: item["workout_date"])
    client.delete(f"/api/workouts/{oldest['id']}")
    preview = send(client, [*FIRST, line(400, 60)], "/preview")
    assert (preview["workouts_to_create"], preview["workouts_deleted"]) == (2, 0)
    assert said(preview) == [
        "1 session to add is from before or around your last import from this app. If you "
        "corrected or deleted it since, it comes in again."
    ]


@pytest.mark.parametrize("ahead", [0, 1])
def test_a_workout_corrected_after_an_import_the_same_day_is_named(client, ahead):
    """Where the member's day is already the next one, today's workout is dated a day ahead."""
    today = (date.today() - DAY).days + ahead
    send(client, [*FIRST, line(today, 60)])
    preview = send(client, [*FIRST, line(today, 62.5)], "/preview")
    assert preview["workouts_to_create"] == 1
    assert any("before or around your last import" in item for item in preview["warnings"])


def test_the_review_starts_with_what_is_new(client):
    send(client, FIRST)
    oldest = min(workouts(client), key=lambda item: item["workout_date"])
    client.delete(f"/api/workouts/{oldest['id']}")
    sessions = send(client, [*FIRST, NEW, line(21, 60)], "/preview")["sessions"]
    assert [item["workout_date"] for item in sessions[:2]] == ["2026-07-22", "2026-07-21"]
    assert [item["duplicate"] for item in sessions[:3]] == [False, False, True]
    assert (sessions[2]["deleted"], sessions[3]["deleted"]) == (True, False)


def test_the_same_file_chosen_as_another_app_is_not_doubled(client):
    send(client, FIRST)
    rename(client)
    preview = send(client, [*FIRST, NEW], "/preview", source="strengthlevel")
    assert (preview["workouts_to_create"], preview["workouts_to_skip"]) == (1, 10)


def test_a_restored_session_does_not_hide_a_second_identical_workout(client):
    def upload(ids, path="", **options):
        head = "Date Lifted,Exercise,Weight (kg),Reps,Workout ID,Workout name\n"
        rows = "".join(f"2026-07-01,Leg Press,50,10,{key},{key}\n" for key in ids)
        response = client.post(
            f"/api/workouts/import{path}",
            files={"file": ("export.csv", (head + rows).encode(), "text/csv")},
            data=options,
        )
        assert response.status_code in (200, 201), response.text
        return response.json()

    assert upload(["Morning"])["workouts_created"] == 1
    saved = workouts(client)[0]
    assert client.delete(f"/api/workouts/{saved['id']}").status_code == 204
    assert upload(["Morning"], restore_deleted="true")["workouts_created"] == 1
    preview = upload(["Morning", "Evening"], "/preview")
    result = upload(["Morning", "Evening"])
    assert (preview["workouts_deleted"], result["workouts_created"], len(workouts(client))) == (
        0,
        1,
        2,
    )
