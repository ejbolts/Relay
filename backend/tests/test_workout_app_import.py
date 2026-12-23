from __future__ import annotations

import csv
from io import StringIO

import pytest

from app import exercise_aliases

STRONG = [
    "Date",
    "Workout Name",
    "Duration",
    "Exercise Name",
    "Set Order",
    "Weight",
    "Reps",
    "Distance",
    "Seconds",
    "Notes",
    "Workout Notes",
    "RPE",
]
HEVY = [
    "title",
    "start_time",
    "end_time",
    "description",
    "exercise_title",
    "superset_id",
    "exercise_notes",
    "set_index",
    "set_type",
    "weight_kg",
    "reps",
    "distance_km",
    "duration_seconds",
    "rpe",
]


def csv_file(headers, *rows):
    output = StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(headers)
    writer.writerows(rows)
    return output.getvalue().encode()


def upload(client, raw, source, *, preview=False, **options):
    return client.post(
        "/api/workouts/import/preview" if preview else "/api/workouts/import",
        files={"file": ("sample.csv", raw, "text/csv")},
        data={"source": source, **options},
    )


def strong_row(**changes):
    values = dict(
        zip(
            STRONG,
            [
                "2026-10-10 08:30:00",
                "Morning",
                "1h 5m",
                "Bench Press",
                "1",
                "80",
                "8.0",
                "0",
                "0",
                "steady\nkeep form",
                "Push day",
                "8",
            ],
            strict=True,
        )
    )
    values.update(changes)
    return [values[key] for key in STRONG]


def hevy_row(**changes):
    values = dict(
        zip(
            HEVY,
            [
                "Evening",
                "10 Oct 2026, 18:00",
                "10 Oct 2026, 19:15",
                "Good session",
                "Bench Press",
                "",
                "Pause",
                "0",
                "normal",
                "80",
                "8",
                "",
                "",
                "8.5",
            ],
            strict=True,
        )
    )
    values.update(changes)
    return [values[key] for key in HEVY]


def test_strong_preserves_details_skips_timers_and_reimports_idempotently(client):
    raw = csv_file(
        STRONG,
        strong_row(**{"Set Order": "W"}),
        strong_row(**{"Set Order": "Rest Timer", "Reps": "0", "Seconds": "120"}),
        strong_row(**{"Set Order": "D"}),
        strong_row(**{"Set Order": "F"}),
    )
    preview = upload(client, raw, "strong", preview=True)
    assert preview.status_code == 200, preview.text
    assert preview.json()["sets_to_import"] == 3
    assert "rest-timer" in " ".join(preview.json()["warnings"])
    assert client.get("/api/workouts").json() == []
    assert upload(client, raw, "strong").status_code == 201
    workout = client.get("/api/workouts").json()[0]
    assert (workout["name"], workout["notes"], workout["duration_minutes"]) == (
        "Morning",
        "Push day",
        65,
    )
    movement = workout["movements"][0]
    assert movement["exercise"]["name"] == "Barbell Bench Press"
    assert movement["notes"] == "steady\nkeep form"
    sets = movement["sets"]
    assert [item["set_type"] for item in sets] == ["warmup", "drop", "normal"]
    assert sets[0]["warmup"] and sets[2]["failed"]
    assert all(item["rpe"] == 8 and item["reps"] == 8 for item in sets)
    assert upload(client, raw, "strong").json()["workouts_skipped"] == 1


def test_hevy_keeps_two_sessions_and_timed_cardio_including_overnight_duration(client):
    raw = csv_file(
        HEVY,
        hevy_row(set_type="warmup", superset_id="1"),
        hevy_row(
            title="Later",
            start_time="10 Oct 2026, 23:45",
            end_time="11 Oct 2026, 00:15",
            exercise_title="Stationary Bike",
            reps="",
            weight_kg="",
            duration_seconds="1800",
            distance_km="12.5",
            set_type="normal",
        ),
    )
    preview = upload(client, raw, "hevy", preview=True)
    assert preview.status_code == 200, preview.text
    assert preview.json()["workouts_to_create"] == 2
    assert "Superset grouping" in " ".join(preview.json()["warnings"])
    assert upload(client, raw, "hevy").status_code == 201
    workouts = client.get("/api/workouts").json()
    bike = next(item for item in workouts if item["name"] == "Later")
    assert bike["workout_date"] == "2026-10-10" and bike["duration_minutes"] == 30
    item = bike["movements"][0]["sets"][0]
    assert (item["duration_seconds"], item["distance_km"], item["reps"]) == (1800, 12.5, None)
    assert upload(client, raw, "hevy").json()["workouts_skipped"] == 2
    # Cardio ledger synchronization follows the existing workout completion path.
    from sqlalchemy import select

    from app.database import SessionLocal
    from app.models import CardioSession

    with SessionLocal() as db:
        cardio = db.scalar(select(CardioSession))
        assert cardio.duration_minutes == 30 and cardio.distance_km == 12.5


def test_strong_units_are_explicit_and_convert_weights_and_distances(client):
    raw = csv_file(
        STRONG, strong_row(**{"Weight": "220.46226218", "Distance": "1", "Seconds": "60"})
    )
    result = upload(client, raw, "strong", weight_unit="lb", distance_unit="mi")
    assert result.status_code == 201, result.text
    item = client.get("/api/workouts").json()[0]["movements"][0]["sets"][0]
    assert item["weight_kg"] == 100
    assert item["distance_km"] == pytest.approx(1.609344)


def test_strong_measurements_review_missing_dates_preserve_existing_and_isolate_accounts(
    client, other_client
):
    headers = ["Date", "Measurement Type", "Value", "Unit", "Source"]
    raw = csv_file(
        headers,
        ["2026-10-10 10:00:00", "Weight", "176.369809744", "lb", "Manual"],
        ["2026-10-11 10:00:00", "Weight", "82", "kg", "Manual"],
        ["2026-10-11 11:00:00", "Weight", "84", "kg", "Manual"],
        ["2026-10-12 10:00:00", "Body Fat", "15", "%", "Manual"],
    )
    assert (
        client.post(
            "/api/body-measurements",
            json={
                "measurement_date": "2026-10-10",
                "weight_kg": 90,
                "body_fat_pct": 17,
                "notes": "Keep",
            },
        ).status_code
        == 200
    )
    before = client.get("/api/body-measurements").json()
    preview = upload(client, raw, "strong", preview=True)
    assert preview.status_code == 200, preview.text
    assert preview.json()["body_measurements_to_create"] == 1
    assert preview.json()["body_measurements_to_skip"] == 1
    assert client.get("/api/body-measurements").json() == before
    result = upload(client, raw, "strong").json()
    assert result["body_measurements_created"] == 1 and result["workouts_created"] == 0
    after = client.get("/api/body-measurements").json()
    assert next(row for row in after if row["measurement_date"] == "2026-10-10") == before[0]
    assert next(row for row in after if row["measurement_date"] == "2026-10-11")["weight_kg"] == 83
    assert upload(client, raw, "strong").json()["body_measurements_created"] == 0
    assert other_client.get("/api/body-measurements").json() == []
    assert upload(other_client, raw, "strong").json()["body_measurements_created"] == 2


@pytest.mark.parametrize(
    "changes",
    [
        {"Weight": "nan"},
        {"Reps": "1.5"},
        {"RPE": "11"},
        {"Seconds": "inf"},
        {"Date": "nonsense"},
        {"Distance": "-1"},
        {"Duration": "50h"},
    ],
)
def test_invalid_app_rows_save_nothing_even_after_valid_rows(client, changes):
    raw = csv_file(STRONG, strong_row(), strong_row(**changes))
    for preview in (True, False):
        result = upload(client, raw, "strong", preview=preview)
        assert result.status_code == 422, result.text
    assert client.get("/api/workouts").json() == []


def test_wrong_source_unknown_source_and_malformed_csv_do_not_save(client):
    raw = csv_file(STRONG, strong_row())
    assert upload(client, raw, "hevy", preview=True).status_code == 422
    assert upload(client, raw, "unknown").status_code == 422
    assert upload(client, raw + b'"unclosed', "strong").status_code == 422
    assert client.get("/api/workouts").json() == []


def test_strength_level_original_columns_and_bodyweights(client):
    raw = (
        b"Date Lifted,Exercise,Weight (kg),Weight (lb),Reps,Bodyweight (kg),Warmup,Time (seconds)\n"
        b"2026-10-10,Bench Press,80,176.4,8,85,1,\n"
    )
    preview = upload(client, raw, "strengthlevel", preview=True)
    assert preview.json()["body_measurements_to_create"] == 1
    assert upload(client, raw, "strengthlevel").status_code == 201
    assert client.get("/api/body-measurements").json()[0]["weight_kg"] == 85


def test_strength_level_negative_assisted_weights_translate_and_round_trip(client, other_client):
    raw = (
        b"Date Lifted,Exercise,Weight (kg),Weight (lb),Reps,Bodyweight (kg),Warmup\n"
        b"2024-10-14,Pull Ups,-44,-97,6,90,0\n"
        b"2024-10-14,Pull Ups,-44,-97,6,90,0\n"
        b"2024-10-14,Dips,-20,-44.1,8,90,0\n"
        b"2024-10-14,Chin Ups,-15,-33.1,6,90,0\n"
        b"2024-10-14,Muscle Ups,-12.5,-27.6,3,90,0\n"
        b"2024-10-20,Pull Ups,,,8,90,0\n"
        b"2024-10-20,Pull Ups,-0,-0,6,90,0\n"
        b"2024-10-20,Pull Ups,10,22,5,90,0\n"
    )
    preview = upload(client, raw, "strengthlevel", preview=True)
    assert preview.status_code == 200, preview.text
    plan = preview.json()
    assert plan["workouts_to_create"] == 2
    assert plan["sets_to_import"] == 8
    assert plan["body_measurements_to_create"] == 2
    assert plan["new_exercises"] == [
        "Assisted Pull-up",
        "Assisted Dips",
        "Assisted Chin-up",
        "Assisted Muscle-up",
    ]
    assert (
        "Converted 5 negative assisted weights to positive assistance weights under "
        "Assisted Pull-up, Assisted Dips, Assisted Chin-up, Assisted Muscle-up."
    ) in plan["warnings"]
    assert not any(warning.startswith("Row ") for warning in plan["warnings"])

    saved = upload(client, raw, "strengthlevel")
    assert saved.status_code == 201, saved.text
    batch_id = saved.json()["batch_id"]
    workouts = {item["workout_date"]: item for item in client.get("/api/workouts").json()}

    assisted_day = {
        movement["exercise"]["name"]: movement for movement in workouts["2024-10-14"]["movements"]
    }
    assert set(assisted_day) == {
        "Assisted Pull-up",
        "Assisted Dips",
        "Assisted Chin-up",
        "Assisted Muscle-up",
    }
    assert [s["weight_kg"] for s in assisted_day["Assisted Pull-up"]["sets"]] == [44, 44]
    assert assisted_day["Assisted Pull-up"]["exercise"]["category"] == "pull"
    assert assisted_day["Assisted Pull-up"]["exercise"]["muscle_group"] == "Lats"
    assert assisted_day["Assisted Pull-up"]["exercise"]["equipment"] is None
    assert assisted_day["Assisted Dips"]["sets"][0]["weight_kg"] == 20
    assert assisted_day["Assisted Dips"]["exercise"]["category"] == "push"
    assert assisted_day["Assisted Dips"]["exercise"]["muscle_group"] == "Chest"
    assert assisted_day["Assisted Chin-up"]["sets"][0]["weight_kg"] == 15
    assert assisted_day["Assisted Muscle-up"]["sets"][0]["weight_kg"] == 12.5

    unassisted_day = workouts["2024-10-20"]["movements"]
    assert [movement["exercise"]["name"] for movement in unassisted_day] == ["Pull-up"]
    assert [s["weight_kg"] for s in unassisted_day[0]["sets"]] == [None, 0, 10]

    # Re-importing the exact same Strength Level file skips duplicates cleanly.
    again = upload(client, raw, "strengthlevel")
    assert again.status_code == 201
    assert again.json()["workouts_created"] == 0
    assert again.json()["workouts_skipped"] == 2

    # Exported Relay CSV carries positive assisted weights and imports under the native source.
    exported = client.get("/api/workouts/export.csv").content
    imported_native = upload(other_client, exported, "gym")
    assert imported_native.status_code == 201, imported_native.text
    assert imported_native.json()["workouts_created"] == 2

    # Undoing the batch removes both sessions and the created Assisted exercises.
    undone = client.delete(f"/api/workouts/import/batches/{batch_id}")
    assert undone.status_code == 200, undone.text
    assert undone.json()["workouts_removed"] == 2
    assert undone.json()["exercises_removed"] == 4


def test_an_assisted_exercise_an_earlier_import_made_keeps_its_rows(client, monkeypatch):
    raw = (
        b"Date Lifted,Exercise,Weight (kg),Weight (lb),Reps,Bodyweight (kg),Warmup\n"
        b"2024-10-14,Muscle Ups,-12.5,-27.6,3,90,0\n"
    )
    # Before "Muscle Ups" was another name for a standard exercise.
    monkeypatch.delitem(exercise_aliases.EXERCISE_NAME_ALIASES, "muscle ups")
    first = upload(client, raw, "strengthlevel", preview=True).json()
    assert first["new_exercises"] == ["Assisted Muscle Ups"]
    assert upload(client, raw, "strengthlevel").status_code == 201
    monkeypatch.undo()

    again = upload(client, raw, "strengthlevel").json()
    assert (again["workouts_skipped"], again["exercises_created"]) == (1, 0)


def test_strength_level_lb_only_negative_same_day_mixed_and_manual_mapping(client):
    custom = client.post(
        "/api/exercises",
        json={
            "name": "Gravitron Pull-up",
            "category": "pull",
            "kind": "strength",
            "muscle_group": "Lats",
            "equipment": "Machine",
        },
    ).json()
    raw = (
        b"Date Lifted,Exercise,Weight (kg),Weight (lb),Reps,Bodyweight (kg),Warmup\n"
        b"2024-10-14,Pull Ups,,,8,90,0\n"
        b"2024-10-14,Pull Ups,,-97,6,90,0\n"
    )
    preview = upload(client, raw, "strengthlevel", preview=True)
    assert preview.status_code == 200, preview.text
    warnings = preview.json()["warnings"]
    assert "Converted Weight (lb) to kilograms on 1 row." in warnings
    assert (
        "Converted 1 negative assisted weight to positive assistance weights under "
        "Assisted Pull-up." in warnings
    )
    match_names = [item["incoming_name"] for item in preview.json()["exercise_matches"]]
    assert match_names == ["Pull Ups", "Assisted Pull-up"]

    saved = upload(
        client,
        raw,
        "strengthlevel",
        exercise_mappings=f'{{"Assisted Pull-up": "{custom["id"]}"}}',
    )
    assert saved.status_code == 201, saved.text
    workout = client.get("/api/workouts").json()[0]
    by_name = {m["exercise"]["name"]: m for m in workout["movements"]}
    assert set(by_name) == {"Pull-up", "Gravitron Pull-up"}
    assert by_name["Pull-up"]["sets"][0]["weight_kg"] is None
    assert by_name["Gravitron Pull-up"]["sets"][0]["weight_kg"] == pytest.approx(43.998)


def test_hevy_and_strong_negative_assisted_weights_avoid_duplicate_prefix(client):
    hevy_raw = csv_file(
        HEVY,
        hevy_row(exercise_title="Pull Up (Assisted)", weight_kg="-30", reps="8"),
        hevy_row(exercise_title="Dip", weight_kg="-15", reps="10"),
    )
    hevy_preview = upload(client, hevy_raw, "hevy", preview=True)
    assert hevy_preview.status_code == 200, hevy_preview.text
    assert hevy_preview.json()["new_exercises"] == ["Pull Up (Assisted)", "Assisted Dips"]
    assert upload(client, hevy_raw, "hevy").status_code == 201
    assert upload(client, hevy_raw, "hevy").json()["workouts_skipped"] == 1

    strong_raw = csv_file(
        STRONG,
        strong_row(
            **{
                "Date": "2026-10-11 08:30:00",
                "Exercise Name": "Chin Up (Assisted)",
                "Weight": "-44.092452436",
            }
        ),
        strong_row(
            **{
                "Date": "2026-10-11 08:30:00",
                "Exercise Name": "Pull Up",
                "Weight": "-22.046226218",
            }
        ),
    )
    strong_saved = upload(client, strong_raw, "strong", weight_unit="lb")
    assert strong_saved.status_code == 201, strong_saved.text
    workouts = {item["workout_date"]: item for item in client.get("/api/workouts").json()}
    hevy_moves = {m["exercise"]["name"]: m for m in workouts["2026-10-10"]["movements"]}
    assert hevy_moves["Pull Up (Assisted)"]["sets"][0]["weight_kg"] == 30
    assert hevy_moves["Assisted Dips"]["sets"][0]["weight_kg"] == 15
    assert hevy_moves["Assisted Dips"]["exercise"]["category"] == "push"
    strong_moves = {m["exercise"]["name"]: m for m in workouts["2026-10-11"]["movements"]}
    assert strong_moves["Chin Up (Assisted)"]["sets"][0]["weight_kg"] == 20
    # "Assisted Pull-up" has the same words as the "Pull Up (Assisted)" the Hevy file created.
    assert strong_moves["Pull Up (Assisted)"]["sets"][0]["weight_kg"] == 10
    assert upload(client, strong_raw, "strong", weight_unit="lb").json()["workouts_skipped"] == 1


def test_negative_weights_stay_rejected_for_relay_csv_and_out_of_range_app_exports(client):
    sl_row = (
        b"Date Lifted,Exercise,Weight (kg),Weight (lb),Reps,Bodyweight (kg),Warmup\n"
        b"2024-10-14,Pull Ups,-44,-97,6,90,0\n"
    )
    rejected = upload(client, sl_row, "gym", preview=True)
    assert rejected.status_code == 422
    assert "Strength Level, Hevy or Strong" in rejected.json()["error"]["message"]
    assert upload(client, sl_row, "gym").status_code == 422

    too_low_sl = b"Date Lifted,Exercise,Weight (kg),Reps\n2024-10-14,Pull Ups,-10001,6\n"
    assert upload(client, too_low_sl, "strengthlevel", preview=True).status_code == 422
    assert upload(client, too_low_sl, "strengthlevel").status_code == 422

    too_low_strong = csv_file(
        STRONG, strong_row(**{"Exercise Name": "Pull Up", "Weight": "-10001"})
    )
    assert upload(client, too_low_strong, "strong").status_code == 422

    bad_bw = (
        b"Date Lifted,Exercise,Weight (kg),Reps,Bodyweight (kg)\n2024-10-14,Pull Ups,-44,6,-90\n"
    )
    assert upload(client, bad_bw, "strengthlevel").status_code == 422
    assert client.get("/api/workouts").json() == []


def test_gym_bodyweight_export_uses_shared_preview_and_preserves_all_fields(client, other_client):
    for day, weight in [("2026-10-10", 81), ("2026-10-11", 82)]:
        assert (
            client.post(
                "/api/body-measurements",
                json={
                    "measurement_date": day,
                    "weight_kg": weight,
                    "body_fat_pct": 17.5,
                    "notes": "Sample note, with comma\nand newline",
                },
            ).status_code
            == 200
        )
    raw = client.get("/api/body-measurements/export.csv").content
    before = client.get("/api/body-measurements").json()
    own_preview = upload(client, raw, "gym", preview=True).json()
    assert own_preview["body_measurements_to_create"] == 0
    assert own_preview["body_measurements_to_skip"] == 2
    assert upload(client, raw, "gym").json()["body_measurements_created"] == 0
    assert client.get("/api/body-measurements").json() == before
    preview = upload(other_client, raw, "gym", preview=True)
    assert preview.status_code == 200, preview.text
    assert preview.json()["body_measurements_to_create"] == 2
    assert preview.json()["sessions"] == []
    assert other_client.get("/api/body-measurements").json() == []
    # Saving rechecks dates added since preview and never overwrites them.
    other_client.post(
        "/api/body-measurements", json={"measurement_date": "2026-10-10", "weight_kg": 90}
    )
    result = upload(other_client, raw, "gym")
    assert result.status_code == 201, result.text
    assert result.json()["body_measurements_created"] == 1
    saved = {
        row["measurement_date"]: row for row in other_client.get("/api/body-measurements").json()
    }
    assert saved["2026-10-10"]["weight_kg"] == 90
    for field in ("weight_kg", "body_fat_pct", "notes"):
        assert (
            saved["2026-10-11"][field]
            == next(row for row in before if row["measurement_date"] == "2026-10-11")[field]
        )
    assert other_client.get("/api/workouts").json() == []
    assert upload(client, raw, "strong", preview=True).status_code == 422


@pytest.mark.parametrize(
    "tail",
    [
        "2026-10-11,nan,17,invalid\n",
        "2026-10-10,82,17,duplicate date\n",
        '2026-10-11,82,17,"unclosed',
        "2026-10-11,82,17,note,extra\n",
    ],
)
def test_invalid_native_bodyweight_file_saves_nothing(client, tail):
    raw = ("Date,Weight (kg),Body Fat (%),Notes\n2026-10-10,81,17,valid\n" + tail).encode()
    for preview in (True, False):
        result = upload(client, raw, "gym", preview=preview)
        assert result.status_code == 422, result.text
    assert client.get("/api/body-measurements").json() == []
    assert client.get("/api/workouts").json() == []
