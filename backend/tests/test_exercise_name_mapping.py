"""Other names for a standard exercise reach the same exercise in imports and strength borders."""

from __future__ import annotations

from test_auth import named
from test_csv_import_formats import upload
from test_profile_borders import (  # backdates_allowed applies to these tests too
    backdates_allowed,  # noqa: F401
    set_sex,
    stats,
    workout,
)

from app.database import SessionLocal
from app.models import Exercise, WorkoutCategory


def add_custom(test_client, name: str) -> str:
    """A custom exercise made before its name became another name for a standard exercise."""
    with SessionLocal() as db:
        exercise = Exercise(
            user_id=test_client.user["id"],
            name=name,
            category=WorkoutCategory.PUSH,
            muscle_group="Shoulders",
            equipment="Barbell",
            is_custom=True,
        )
        db.add(exercise)
        db.commit()
        return exercise.id


def matches(test_client, raw: str) -> dict[str, str | None]:
    preview = upload(test_client, raw, preview=True)
    assert preview.status_code == 200, preview.text
    return {
        item["incoming_name"]: item["exercise_id"] for item in preview.json()["exercise_matches"]
    }


def test_an_imported_barbell_shoulder_press_counts_for_press_club(client):
    set_sex(client, "male")
    raw = "Date Lifted,Exercise,Weight (kg),Reps\n2026-04-05,Barbell Shoulder Press,70,8\n"
    assert matches(client, raw) == {"Barbell Shoulder Press": named(client, "Overhead Press")["id"]}
    assert upload(client, raw).status_code == 201

    assert stats(client)["press_kg"] == 70


def test_a_plain_shoulder_press_import_waits_to_be_matched(client):
    raw = "Date Lifted,Exercise,Weight (kg),Reps\n2026-04-05,Shoulder Press,70,8\n"
    assert matches(client, raw) == {"Shoulder Press": None}
    assert upload(client, raw).status_code == 201

    assert stats(client)["press_kg"] == 0


def test_an_older_custom_exercise_keeps_its_rows_and_its_press_club_progress(client):
    set_sex(client, "male")
    custom = add_custom(client, "Barbell Overhead Press")
    standard = named(client, "Overhead Press")["id"]
    raw = (
        "Date Lifted,Exercise,Weight (kg),Reps\n"
        "2026-04-05,Barbell Overhead Press,70,8\n"
        "2026-04-05,Overhead Press,60,5\n"
    )
    # Each name keeps landing on the exercise named that, rather than whichever came last.
    assert matches(client, raw) == {"Barbell Overhead Press": custom, "Overhead Press": standard}

    # An account that earned Press Club III on the custom exercise keeps it.
    workout(client, "2026-04-06", "Barbell Overhead Press", [{"weight_kg": 70, "reps": 8}])
    assert stats(client)["press_kg"] == 70
