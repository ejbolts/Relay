"""Finding past workouts by their name, an exercise or a word in their notes."""

from __future__ import annotations

from datetime import date, timedelta

import pytest

from app import workout_search

TODAY = date.today()


def exercise(client, name):
    return next(item for item in client.get("/api/exercises").json() if item["name"] == name)


def log(
    client,
    days_ago=0,
    name="Session",
    notes=None,
    movements=(("Back Squat", None, None),),
    workout_type_id=None,
):
    """Logs a workout; each movement is an exercise's name, its note and its set's note."""
    response = client.post(
        "/api/workouts",
        json={
            "name": name,
            "workout_date": (TODAY - timedelta(days=days_ago)).isoformat(),
            "category": "other",
            "workout_type_id": workout_type_id,
            "notes": notes,
            "movements": [
                {
                    "exercise_id": exercise(client, exercise_name)["id"],
                    "notes": note,
                    "sets": [{"weight_kg": 60, "reps": 5, "notes": set_note}],
                }
                for exercise_name, note, set_note in movements
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def search(client, q, **params):
    response = client.get("/api/workout-search", params={"q": q, **params})
    assert response.status_code == 200, response.text
    return response.json()


def names(client, q):
    return [item["name"] for item in search(client, q)["results"]]


def places(client, q):
    """The first result's matches: each one's exercise, other name and note."""
    return [
        (match["exercise_name"], match["other_name"], match["note"])
        for match in search(client, q)["results"][0]["matches"]
    ]


def test_finds_a_workout_by_its_name_an_exercise_or_any_note(client):
    saved = log(
        client,
        name="Garage day",
        notes="Slept badly",
        movements=[
            ("Overhead Press", "Left shoulder sore", None),
            ("Back Squat", None, "Belt slipped"),
        ],
    )
    log(client, 1, name="Another day", movements=[("Deadlift", None, None)])

    assert names(client, "garage") == ["Garage day"]
    # Nothing to add to the name itself.
    assert places(client, "garage") == []
    assert places(client, "slept") == [(None, None, "Slept badly")]
    assert places(client, "overhead") == [("Overhead Press", None, None)]
    assert places(client, "military") == [("Overhead Press", "Military Press", None)]
    assert places(client, "sore") == [("Overhead Press", None, "Left shoulder sore")]
    assert places(client, "slipped") == [("Back Squat", None, "Belt slipped")]
    assert names(client, "bench") == []

    result = search(client, "slipped")["results"][0]
    squat = saved["movements"][1]
    assert result["id"] == saved["id"]
    assert result["workout_date"] == TODAY.isoformat()
    assert result["exercise_ids"] == [item["exercise"]["id"] for item in saved["movements"]]
    assert result["matches"][0]["movement_id"] == squat["id"]
    assert result["matches"][0]["exercise_id"] == squat["exercise"]["id"]


def test_the_words_belong_to_the_workout_or_to_one_exercise(client):
    log(
        client,
        name="Push",
        notes="Tired",
        movements=[("Leg Extension", None, None), ("Barbell Bench Press", "Elbow pain", None)],
    )

    assert names(client, "tired push") == ["Push"]
    assert names(client, "bench elbow") == ["Push"]
    # A leg exercise and a press are not a leg press, and the elbow was not the leg extension's.
    assert names(client, "leg press") == []
    assert names(client, "extension elbow") == []


@pytest.mark.parametrize("mark", ["%", "_", "\\", "100%", "a_b", "c\\d"])
def test_wildcards_are_ordinary_characters(client, mark):
    log(client, 1, name="Plain session", notes="100 percent, axb, cd")
    assert search(client, f"{mark}{mark}")["total"] == 0
    log(client, name="Marked", notes=f"Went {mark}{mark} today")
    assert names(client, f"{mark}{mark}") == ["Marked"]


def test_case_and_accents_do_not_matter(client):
    log(client, name="Rückentag", notes="ÉPAULE douloureuse, Straße")
    for words in ("ruckentag", "RÜCKEN", "epaule", "Épaule", "strasse"):
        assert names(client, words) == ["Rückentag"], words


def test_an_unnamed_import_is_found_by_the_type_the_app_shows(client):
    custom = client.post("/api/workout-types", json={"name": "Kettlebells", "color": "#336699"})
    assert custom.status_code == 201, custom.text
    log(client, 1, name="Imported workout · 2024-01-01", notes="Hall was cold")
    log(client, name="Imported workout · 2024-01-02", workout_type_id=custom.json()["id"])

    assert search(client, "other")["total"] == 1
    assert places(client, "other cold") == [(None, None, "Hall was cold")]
    assert names(client, "kettle") == ["Imported workout · 2024-01-02"]
    assert names(client, "imported") == []


def test_another_accounts_workouts_never_appear(client, other_client):
    log(client, name="Mine", notes="secret knee", movements=[("Deadlift", "secret hip", None)])
    log(other_client, name="Theirs", movements=[("Deadlift", None, "secret wrist")])

    for words in ("secret", "deadlift", "mine", "theirs", "knee", "hip", "wrist"):
        assert "Theirs" not in names(client, words), words
        assert "Mine" not in names(other_client, words), words
    assert names(client, "secret") == ["Mine"]
    assert names(other_client, "secret") == ["Theirs"]
    assert search(other_client, "knee")["total"] == 0


def test_newest_first_in_pages(client, monkeypatch):
    monkeypatch.setattr(workout_search, "RESULTS_PER_PAGE", 2)
    for days_ago in (3, 1, 5, 2, 4):
        log(client, days_ago, name=f"Legs {days_ago}")

    first = search(client, "legs")
    assert (first["total"], first["page"], first["page_size"]) == (5, 1, 2)
    assert names(client, "legs") == ["Legs 1", "Legs 2"]
    assert [item["name"] for item in search(client, "legs", page=3)["results"]] == ["Legs 5"]
    assert search(client, "legs", page=4)["results"] == []
    assert client.get("/api/workout-search", params={"q": "legs", "page": 0}).status_code == 422


def test_too_little_to_search_with_finds_nothing(client):
    log(client, name="A", notes="a")
    for words in ("", "  ", "a", " a "):
        assert search(client, words)["total"] == 0, words
    assert client.get("/api/workout-search", params={"q": "a" * 101}).status_code == 422
    assert client.get("/api/workout-search").status_code == 422


def test_needs_a_signed_in_account(anonymous_client):
    assert anonymous_client.get("/api/workout-search", params={"q": "legs"}).status_code == 401


def test_too_many_searches_wait(client, other_client, monkeypatch):
    monkeypatch.setattr(workout_search, "SEARCHES_PER_MINUTE", 2)
    log(client, name="Legs")
    assert names(client, "legs") == names(client, "legs") == ["Legs"]
    refused = client.get("/api/workout-search", params={"q": "legs"})
    assert refused.status_code == 429
    assert refused.json()["error"]["code"] == "search_rate_limited"
    # Another account is not held up, and neither are this one's saves.
    assert search(other_client, "legs")["total"] == 0
    log(client, name="Still saves")


def test_search_during_an_import_with_a_new_exercise(client, monkeypatch):
    from fastapi.testclient import TestClient
    from test_csv_import_safety import csv_file, row, upload

    original = workout_search.exercise_names
    content = csv_file(row(), row(exercise="Sample cable movement"))

    def import_after_catalogue(*args):
        names = original(*args)
        device = TestClient(client.app)
        device.cookies = client.cookies
        try:
            result = upload(device, content)
            assert result.status_code == 201, result.text
            assert result.json()["exercises_created"] == 1
        finally:
            device.close()
        return names

    before = search(client, "bench")
    with monkeypatch.context() as during:
        during.setattr(workout_search, "exercise_names", import_after_catalogue)
        response = search(client, "bench")
    after = search(client, "bench")
    assert (before["total"], after["total"]) == (0, 1)
    assert response in (before, after)


def test_search_answers_from_one_moment(client):
    """Another phone's save between any two of its queries shows completely or not at all."""
    from fastapi.testclient import TestClient
    from test_exercise_merge import custom
    from test_one_moment_reads import Between

    log(client, movements=[("Back Squat", "slow on odd days", None)])
    path = "/api/workout-search?q=slow"
    device = TestClient(client.app)
    device.cookies = client.cookies
    before, older = client.get(path).json(), 0
    for place in range(1, 21):

        def replace(place=place):
            for workout in device.get("/api/workouts").json():
                assert device.delete(f"/api/workouts/{workout['id']}").status_code == 204
            custom(device, f"Slow row {place}")
            return log(device, name=f"Pull {place}", movements=[(f"Slow row {place}", None, None)])

        gap = Between(replace, place=place)
        read = gap.get(client, path)
        if gap.answer is None:
            break
        assert read.status_code == 200, f"query {place}: {read.text}"
        after = client.get(path).json()
        assert after["results"][0]["name"] == f"Pull {place}"
        assert read.json() in (before, after), f"query {place}"
        older += read.json() == before
        before = after
    device.close()
    assert gap.answer is None, "Allow more places: the search makes more queries than that."
    assert older >= 4
