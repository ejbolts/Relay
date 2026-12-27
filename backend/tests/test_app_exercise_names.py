"""Strong and Hevy exercise names reach Relay's own exercises, and re-imports stay idempotent."""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from test_exercise_name_mapping import add_custom
from test_workout_app_import import HEVY, STRONG, csv_file, hevy_row, strong_row, upload

from app import exercise_aliases, workout_app_csv
from app.exercise_aliases import canonical_exercise_name
from app.models import ExerciseKind
from app.tracker_csv import infer_exercise, owned_exercise_finder


def app_file(source: str, *names: str) -> bytes:
    if source == "strong":
        return csv_file(STRONG, *(strong_row(**{"Exercise Name": name}) for name in names))
    return csv_file(HEVY, *(hevy_row(exercise_title=name) for name in names))


def filed(test_client, source: str, *names: str) -> tuple[dict[str, str | None], list[str]]:
    """The exercise each name files under, by name (None when the import makes one), and the
    exercises the import would make."""
    preview = upload(test_client, app_file(source, *names), source, preview=True)
    assert preview.status_code == 200, preview.text
    exercises = {item["id"]: item["name"] for item in test_client.get("/api/exercises").json()}
    body = preview.json()
    matches = {
        item["incoming_name"]: exercises.get(item["exercise_id"])
        for item in body["exercise_matches"]
    }
    return matches, body["new_exercises"]


def test_bracketed_equipment_files_app_names_under_the_standard_exercise(client):
    matches, new = filed(
        client,
        "strong",
        "Bench Press (Barbell)",
        "Lat Pulldown (Cable)",
        "Bicep Curl (Dumbbell)",
        "Overhead Press (Barbell)",
        "Overhead Press (Dumbbell)",
        "Chest Dip (Weighted)",
        "Squat (Dumbbell)",
    )
    assert matches == {
        "Bench Press (Barbell)": "Barbell Bench Press",
        "Lat Pulldown (Cable)": "Lat Pulldown",
        "Bicep Curl (Dumbbell)": "Dumbbell Curl",
        "Overhead Press (Barbell)": "Overhead Press",
        # The equipment has to fit: a dumbbell press is never the barbell Overhead Press.
        "Overhead Press (Dumbbell)": "Dumbbell Shoulder Press",
        "Chest Dip (Weighted)": "Dips",
        # Relay has no plain dumbbell squat, and the barbell Back Squat is not one.
        "Squat (Dumbbell)": None,
    }
    assert new == ["Squat (Dumbbell)"]


def test_app_names_for_other_equipment_become_their_own_exercises(client):
    matches, new = filed(client, "hevy", "Hip Thrust", "Hip Thrust (Barbell)", "Lying Neck Curls")
    # Hevy's plain "Hip Thrust" is done with body weight; Relay's Hip Thrust uses a barbell.
    assert matches == {
        "Hip Thrust (Bodyweight)": None,
        "Hip Thrust (Barbell)": "Hip Thrust",
        "Lying Neck Curls (Bodyweight)": None,
    }
    assert new == ["Hip Thrust (Bodyweight)", "Lying Neck Curls (Bodyweight)"]


def test_app_names_reach_the_movements_added_to_the_catalogue(client):
    expected = {
        "Shrug (Barbell)": "Barbell Shrug",
        "Step Up": "Step-up",
        "Dumbbell Step Up": "Dumbbell Step-up",
        "Walking Lunge (Dumbbell)": "Dumbbell Walking Lunge",
        "Decline Bench Press (Barbell)": "Decline Barbell Bench Press",
        "Bench Press - Close Grip (Barbell)": "Close-Grip Bench Press",
        "Front Raise (Dumbbell)": "Dumbbell Front Raise",
        "T Bar Row": "T-Bar Row",
        "Sit Up (Weighted)": "Sit-up",
        "Hip Adductor (Machine)": "Hip Adduction Machine",
        "Clean and Jerk (Barbell)": "Clean and Jerk",
        "Farmers Walk": "Farmer's Carry",
        # Other equipment stays its own exercise.
        "Decline Bench Press (Dumbbell)": None,
        "Shrug (Cable)": None,
    }
    matches, _ = filed(client, "strong", *expected)
    assert matches == expected


def test_a_treadmill_run_imports_as_indoor_running(client):
    raw = csv_file(HEVY, run_row())
    assert upload(client, raw, "hevy").status_code == 201
    exercise = client.get("/api/workouts").json()[0]["movements"][0]["exercise"]
    assert (exercise["name"], exercise["kind"]) == ("Running (Indoor)", "cardio")


def run_row() -> list[str]:
    return hevy_row(
        exercise_title="Running (Treadmill)",
        weight_kg="",
        reps="",
        distance_km="5",
        duration_seconds="1500",
    )


def test_a_treadmill_run_an_earlier_release_filed_under_running_is_still_recognised(
    client, monkeypatch
):
    # Hevy's plain "Hip Thrust" is read under another name too, as the earlier release did.
    raw = csv_file(HEVY, run_row(), hevy_row(exercise_title="Hip Thrust"))
    names = ("running (treadmill)", "treadmill running", "treadmill run")
    for name in names:
        monkeypatch.setitem(exercise_aliases.EXERCISE_NAME_ALIASES, name, "Running")
    assert upload(client, raw, "hevy").status_code == 201
    saved = client.get("/api/workouts").json()
    assert "Running" in {item["exercise"]["name"] for item in saved[0]["movements"]}
    monkeypatch.undo()

    again = upload(client, raw, "hevy")
    assert again.status_code == 201, again.text
    assert (again.json()["workouts_skipped"], again.json()["exercises_created"]) == (1, 0)
    assert client.get("/api/workouts").json() == saved


def test_strong_cable_kickback_imports_as_the_triceps_kickback_it_is(client):
    raw = app_file("strong", "Cable Kickback")
    assert upload(client, raw, "strong").status_code == 201
    exercise = client.get("/api/workouts").json()[0]["movements"][0]["exercise"]
    assert (exercise["name"], exercise["muscle_group"]) == ("Triceps Kickback (Cable)", "Triceps")


@pytest.mark.parametrize(
    ("source", "table", "name"),
    [
        ("hevy", "APP_EXERCISE_EQUIPMENT", "Hip Thrust"),
        ("strong", "APP_EXERCISE_NAMES", "Cable Kickback"),
    ],
)
def test_a_file_an_earlier_import_saved_is_still_recognised(
    client, monkeypatch, source, table, name
):
    raw = app_file(source, name)
    # Imports before the app's own names were read filed the exercise under its bare name.
    monkeypatch.setitem(getattr(workout_app_csv, table), source, {})
    assert upload(client, raw, source).status_code == 201
    monkeypatch.undo()

    again = upload(client, raw, source)
    assert again.status_code == 201, again.text
    assert (again.json()["workouts_skipped"], again.json()["exercises_created"]) == (1, 0)


def test_an_exercise_the_account_already_has_by_that_name_keeps_its_rows(client):
    custom = add_custom(client, "Bench Press (Barbell)")
    preview = upload(client, app_file("strong", "Bench Press (Barbell)"), "strong", preview=True)
    assert preview.json()["exercise_matches"][0]["exercise_id"] == custom


def exercise(name: str, equipment: str | None, kind: str = "strength") -> SimpleNamespace:
    return SimpleNamespace(name=name, equipment=equipment, kind=ExerciseKind(kind))


def test_the_name_lookup_checks_equipment_and_kind():
    bench = exercise("Barbell Bench Press", "Barbell")
    overhead = exercise("Overhead Press", "Barbell")
    dips = exercise("Dips", "Bodyweight")
    rowing = exercise("Rowing", "Machine", "cardio")
    find = owned_exercise_finder([bench, overhead, dips, rowing])

    assert find("Bench Press (Barbell)") is bench
    assert find("bench  press (barbell)") is bench
    assert find("Press Bench Barbell") is bench
    assert find("Bench Press (Dumbbell)") is None
    assert find("Overhead Press (Dumbbell)") is None
    assert find("Dips (Weighted)") is dips
    assert find("Bench Press (Barbell)", kind=ExerciseKind.CARDIO) is None
    # Exact and standard names are found whatever the kind, as before.
    assert find("Rowing", kind=ExerciseKind.STRENGTH) is rowing
    assert find("Bench Press (Barbell)", earlier=True) is None


@pytest.mark.parametrize(
    ("name", "standard"),
    [
        ("Cable Crossover", "Cable Fly"),
        ("Butterfly", "Pec Deck"),
        ("Machine Rear Delt Fly", "Reverse Pec Deck"),
        ("Iso-Lateral Row", "Seated Machine Row"),
        ("Triceps Pressdown", "Triceps Pushdown"),
        ("Strict Military Press", "Overhead Press"),
        ("Recumbent Bike", "Cycling (Indoor)"),
        ("Stair Machine (Floors)", "Stair Climber"),
        ("Chest Supported Incline Row (Dumbbell)", "Chest-Supported Dumbbell Row"),
        ("Running (Treadmill)", "Running (Indoor)"),
        ("Indoor Run", "Running (Indoor)"),
        ("Elliptical Trainer", "Elliptical"),
        ("Assault Bike", "Air Bike"),
        ("Step Up", "Step-up"),
        ("Farmers Walk", "Farmer's Carry"),
    ],
)
def test_other_app_names_are_other_names_of_the_standard_exercise(name, standard):
    assert canonical_exercise_name(name) == standard


@pytest.mark.parametrize(
    ("name", "kind", "muscle"),
    [
        ("Standing Leg Curls", "strength", "Hamstrings"),
        ("Walking Lunge (Dumbbell)", "strength", "Quads"),
        ("Shrug (Dumbbell)", "strength", "Upper traps"),
        ("Upright Row (Barbell)", "strength", "Shoulders"),
        ("Skullcrusher (Dumbbell)", "strength", "Triceps"),
        ("Bench Dip", "strength", "Triceps"),
        ("Hip Adductor (Machine)", "strength", "Adductors"),
        ("Single Arm Cable Crossover", "strength", "Chest"),
        ("Reverse Curl (Barbell)", "strength", "Forearms"),
        ("Band Pullaparts", "strength", "Rear Delts"),
        ("Glute Ham Raise", "strength", "Hamstrings"),
        ("Power Clean", "strength", "Posterior chain"),
        ("Thruster (Barbell)", "strength", "Quads"),
        ("Hiking", "cardio", "Cardio"),
    ],
)
def test_a_new_exercise_gets_the_muscle_its_name_works(name, kind, muscle):
    _, guessed_kind, guessed_muscle, _ = infer_exercise(name)
    assert (guessed_kind.value, guessed_muscle) == (kind, muscle)
