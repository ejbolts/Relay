from __future__ import annotations

from collections import Counter
from datetime import date

import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models import PersonalRecord, TrainingWorkout
from app.relative_strength import BodyweightHistory
from app.tracker import bump_workout_cache_revision
from app.training_metrics import (
    personal_record_events,
    rebuild_personal_records,
    record_reading,
    replay_workouts,
    workout_query,
)
from app.weight_factors import normalising_factors


def exercise(client, name="Barbell Bench Press"):
    return next(item for item in client.get("/api/exercises").json() if item["name"] == name)


def log(client, exercise_id, sets, day="2026-01-01", workout_id=None):
    payload = {
        "name": "PR verification",
        "workout_date": day,
        "category": "push",
        "movements": [{"exercise_id": exercise_id, "sets": sets}],
    }
    response = (
        client.put(f"/api/workouts/{workout_id}", json=payload)
        if workout_id
        else client.post("/api/workouts", json=payload)
    )
    assert response.status_code in {200, 201}, response.text
    return response.json()


def records(client, workout=None):
    response = client.get(
        "/api/personal-records", params={"workout_id": workout["id"]} if workout else {}
    )
    assert response.status_code == 200
    return response.json()


def test_relative_strength_uses_dated_bodyweight_and_survives_unit_changes(client):
    bench = exercise(client)
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 100})
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-15", "weight_kg": 80})
    workout = log(client, bench["id"], [{"weight_kg": 100, "reps": 8}], "2026-01-15")
    result = records(client, workout)
    # Estimated 1RM / bodyweight: 100 kg x 8 is 126.67 kg, over 80 kg.
    assert [(row["record_type"], row["value"], row["bodyweight_kg"]) for row in result] == [
        ("relative_strength", 1.5833, 80)
    ]
    assert result[0]["formula"] == "estimated 1RM / bodyweight"
    # A future check-in must never change a historical ratio or bodyweight label.
    client.post("/api/body-measurements", json={"measurement_date": "2026-02-01", "weight_kg": 70})
    assert records(client, workout)[0]["value"] == 1.5833
    assert records(client, workout)[0]["bodyweight_kg"] == 80
    baseline = client.get("/api/exercise-history-baselines", params={"before": "2026-02-01"}).json()
    bench_baseline = next(row for row in baseline if row["exercise_id"] == bench["id"])
    assert bench_baseline["strength_best"] == {
        "value": 1.5833,
        "weight_kg": 100,
        "reps": 8,
        "bodyweight_kg": 80,
        "workout_date": "2026-01-15",
        "machine_factor": 1,
    }
    assert bench_baseline["estimate_best"]["value"] == 126.6667
    # Older apps still compare lift / bodyweight against this one.
    assert bench_baseline["best_relative_strength"] == 1.25
    points = client.get(f"/api/progress/{bench['id']}").json()["points"]
    assert [(point["relative_strength"], point["bodyweight_kg"]) for point in points] == [
        (1, 100),
        (1.25, 80),
    ]
    client.put("/api/training-preferences", json={"preferred_weight_unit": "lb"})
    assert records(client, workout)[0]["value"] == 1.5833
    assert records(client, workout)[0]["unit"] == "× BW"
    assert client.delete(f"/api/workouts/{workout['id']}").status_code == 204
    assert records(client) == []


def test_relative_strength_recorded_bodyweight_ties_and_missing_baseline(client):
    bench = exercise(client)
    # No dated weight means no relative baseline, even with a later weigh-in.
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-15", "weight_kg": 90})
    first = log(
        client, bench["id"], [{"weight_kg": 100, "bodyweight_kg": 80, "reps": 8}], "2026-01-15"
    )
    assert records(client, first) == []
    tied = log(
        client, bench["id"], [{"weight_kg": 90, "bodyweight_kg": 72, "reps": 8}], "2026-01-16"
    )
    assert records(client, tied) == []
    better = log(
        client,
        bench["id"],
        [
            {"weight_kg": 90, "bodyweight_kg": 70, "reps": 8},
            {"weight_kg": 120, "bodyweight_kg": 70, "reps": 8, "warmup": True},
            {"weight_kg": 120, "bodyweight_kg": 70, "reps": 8, "failed": True},
        ],
        "2026-01-17",
    )
    relative = [row for row in records(client, better) if row["record_type"] == "relative_strength"]
    assert len(relative) == 1
    assert relative[0]["value"] == 1.6286
    assert relative[0]["bodyweight_kg"] == 70
    assert relative[0]["weight_kg"] == 90


def test_correcting_or_removing_historical_checkin_rebuilds_relative_prs(client):
    bench = exercise(client)
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 100})
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    weight = client.post(
        "/api/body-measurements", json={"measurement_date": "2026-01-15", "weight_kg": 80}
    ).json()
    workout = log(client, bench["id"], [{"weight_kg": 100, "reps": 8}], "2026-01-15")
    assert records(client, workout)[0]["value"] == 1.5833
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-15", "weight_kg": 110})
    assert records(client, workout) == []
    client.delete(f"/api/body-measurements/{weight['id']}")
    assert records(client, workout) == []


@pytest.mark.parametrize(
    ("weight", "reps", "extra", "expected"),
    [
        # No bodyweight is known, so sets compare estimated 1RM. The best is 100 kg x 8 (126.67).
        (100, 9, {}, ["estimated_1rm"]),
        (90, 13, {}, ["estimated_1rm"]),
        (95, 30, {}, ["estimated_1rm"]),
        # Heavier is not enough on its own: 105 kg x 1 is an estimated 108.5 kg.
        (105, 1, {}, []),
        (80, 11, {}, []),
        (100, 8, {}, []),
        (100, 7, {}, []),
        (70, 20, {}, []),
        (95, 31, {}, []),  # Epley stops at 30 reps.
        (110, 0, {}, []),
        (110, None, {}, []),
        (None, 20, {}, []),
        (110, 9, {"completed": False}, []),
        (110, 9, {"set_type": "warmup"}, []),
        (110, 9, {"warmup": True}, []),
        (110, 9, {"failed": True}, []),
        (110, 9, {"failed": True, "target_reps": 10}, []),
        (105, 9, {"failed": True, "target_reps": 9}, ["estimated_1rm"]),
        # A drop set is never a record, however heavy.
        (110, 5, {"set_type": "drop"}, []),
        (100.04, 8, {}, ["estimated_1rm"]),
        (100.000001, 8, {}, []),
    ],
)
def test_estimated_1rm_pr_matrix_without_a_bodyweight(client, weight, reps, extra, expected):
    bench = exercise(client)
    baseline = log(
        client,
        bench["id"],
        [
            {"weight_kg": 100, "reps": 8},
            {"weight_kg": 90, "reps": 12},
            {"weight_kg": 80, "reps": 10},
        ],
    )
    assert records(client, baseline) == []
    # A workout needs at least one completed set, even for the incomplete-set case.
    workout = log(
        client,
        bench["id"],
        [
            {"weight_kg": weight, "reps": reps, **extra},
            {"weight_kg": 80, "reps": 1},
        ],
        "2026-01-15",
    )
    assert [item["record_type"] for item in records(client, workout)] == expected


@pytest.mark.parametrize(
    ("weight", "reps", "extra", "expected"),
    [
        # Baseline best: 100 kg x 8, an estimated 126.67 kg, or 1.2667x a 100 kg bodyweight.
        (100, 9, {}, ["relative_strength"]),
        (90, 13, {}, ["relative_strength"]),
        (95, 30, {}, ["relative_strength"]),
        (80, 11, {}, []),
        (100, 8, {}, []),
        # Heavier alone is not a record: 105 kg x 1 is 1.085x bodyweight.
        (105, 1, {}, []),
        (110, 6, {}, ["relative_strength"]),
        # Epley stops at 30 reps; a longer set has no estimate to compare.
        (95, 31, {}, []),
        (100, 9, {"set_type": "drop"}, []),
        (100, 9, {"warmup": True}, []),
    ],
)
def test_relative_strength_pr_matrix(client, weight, reps, extra, expected):
    bench = exercise(client)
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 100})
    baseline = log(
        client,
        bench["id"],
        [
            {"weight_kg": 100, "reps": 8},
            {"weight_kg": 90, "reps": 12},
            {"weight_kg": 80, "reps": 10},
        ],
    )
    assert records(client, baseline) == []
    workout = log(
        client,
        bench["id"],
        [{"weight_kg": weight, "reps": reps, **extra}, {"weight_kg": 80, "reps": 1}],
        "2026-01-15",
    )
    assert sorted(item["record_type"] for item in records(client, workout)) == expected


def test_bodyweight_exercises_lift_the_body_and_added_weight(client):
    pull_up = exercise(client, "Pull-up")
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 80})
    log(client, pull_up["id"], [{"weight_kg": 0, "reps": 8}])
    # The body is the load: one more rep at the same bodyweight is stronger for its size.
    more = log(client, pull_up["id"], [{"weight_kg": 0, "reps": 9}], "2026-01-08")
    assert [(row["record_type"], row["value"]) for row in records(client, more)] == [
        ("relative_strength", 1.3)
    ]
    # Added weight counts with the body: (80 + 10) kg x 6 is 108 kg, 1.35x bodyweight.
    loaded = log(client, pull_up["id"], [{"weight_kg": 10, "reps": 6}], "2026-01-15")
    assert [(row["record_type"], row["value"]) for row in records(client, loaded)] == [
        ("relative_strength", 1.35)
    ]


def test_bodyweight_exercise_reps_need_a_bodyweight(client):
    push_up = exercise(client, "Push-up")
    log(client, push_up["id"], [{"weight_kg": 0, "reps": 20}])
    # Without a bodyweight only the added weight is known, and 0 kg has no better estimate.
    more = log(client, push_up["id"], [{"weight_kg": 0, "reps": 25}], "2026-01-08")
    assert records(client, more) == []
    loaded = log(client, push_up["id"], [{"weight_kg": 10, "reps": 10}], "2026-01-15")
    assert [row["record_type"] for row in records(client, loaded)] == ["estimated_1rm"]


def test_sets_without_a_bodyweight_compare_estimated_1rm(client):
    bench = exercise(client)
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    better = log(client, bench["id"], [{"weight_kg": 100, "reps": 9}], "2026-01-08")
    [record] = records(client, better)
    assert (record["record_type"], record["value"], record["unit"], record["weight_kg"]) == (
        "estimated_1rm",
        130.0,
        "kg",
        100,
    )
    assert record["formula"] == "estimated 1RM"
    baseline = client.get("/api/exercise-history-baselines", params={"before": "2026-02-01"}).json()
    bench_baseline = next(row for row in baseline if row["exercise_id"] == bench["id"])
    assert bench_baseline["estimate_best"] == {
        "value": 130.0,
        "weight_kg": 100,
        "reps": 9,
        "bodyweight_kg": None,
        "workout_date": "2026-01-08",
        "machine_factor": 1,
    }
    assert bench_baseline["strength_best"] is None
    # The first set with a bodyweight starts the relative strength baseline: no record, however
    # good its estimate, and no estimated 1RM record either.
    weighed = log(
        client, bench["id"], [{"weight_kg": 110, "reps": 9, "bodyweight_kg": 80}], "2026-01-15"
    )
    assert records(client, weighed) == []
    # A later set without a bodyweight must beat the best estimate of every set before it.
    unweighed = log(client, bench["id"], [{"weight_kg": 105, "reps": 10}], "2026-01-22")
    assert records(client, unweighed) == []


def test_same_workout_baseline_then_improvements_without_tied_repeats(client):
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 100})
    workout = log(
        client,
        exercise(client)["id"],
        [
            {"weight_kg": 100, "reps": 8},
            {"weight_kg": 100, "reps": 9},
            {"weight_kg": 100, "reps": 9},
            {"weight_kg": 105, "reps": 8},
            {"weight_kg": 105, "reps": 8},
        ],
    )
    result = records(client, workout)
    assert [item["record_type"] for item in result] == ["relative_strength"] * 2
    assert {item["set_id"] for item in result} == {
        workout["movements"][0]["sets"][index]["id"] for index in [1, 3]
    }


def test_best_reps_per_weight_not_last_set_or_summed_volume(client):
    bench = exercise(client)
    log(client, bench["id"], [{"weight_kg": 100, "reps": 10}, {"weight_kg": 100, "reps": 5}])
    workout = log(client, bench["id"], [{"weight_kg": 100, "reps": 8}] * 3, "2026-01-15")
    assert records(client, workout) == []


def test_history_rebuild_after_edit_delete_and_backdated_import(client):
    bench = exercise(client)
    client.post("/api/body-measurements", json={"measurement_date": "2025-11-01", "weight_kg": 100})
    first = log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    second = log(client, bench["id"], [{"weight_kg": 100, "reps": 9}], "2026-01-15")
    assert len(records(client, second)) == 1
    log(client, bench["id"], [{"weight_kg": 100, "reps": 10}], workout_id=first["id"])
    assert records(client) == []
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}], workout_id=first["id"])
    assert len(records(client, second)) == 1
    assert client.delete(f"/api/workouts/{first['id']}").status_code == 204
    assert records(client) == []  # Remaining first attempt is now the baseline.
    log(client, bench["id"], [{"weight_kg": 90, "reps": 5}], "2025-12-01")
    assert [item["record_type"] for item in records(client, second)] == ["relative_strength"]


def test_prs_are_isolated_by_exercise_and_user(client, other_client):
    bench = exercise(client)
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    other_exercise = exercise(client, "Overhead Press")
    workout = log(client, other_exercise["id"], [{"weight_kg": 110, "reps": 10}])
    assert records(client, workout) == []
    other_bench = exercise(other_client)
    other = log(other_client, other_bench["id"], [{"weight_kg": 110, "reps": 10}])
    assert records(other_client, other) == []
    assert client.get("/api/personal-records", params={"workout_id": other["id"]}).json() == []


def test_display_unit_change_does_not_change_pr_classification(client):
    bench = exercise(client)
    log(client, bench["id"], [{"weight_kg": 100.05, "reps": 8}])
    distinct = log(client, bench["id"], [{"weight_kg": 100.04, "reps": 8}], "2026-01-08")
    heavier = log(client, bench["id"], [{"weight_kg": 100.06, "reps": 8}], "2026-01-15")
    assert records(client, distinct) == []
    assert [item["record_type"] for item in records(client, heavier)] == ["estimated_1rm"]
    assert records(client, heavier)[0]["weight_kg"] == 100.06
    assert (
        client.put(
            "/api/training-preferences",
            json={"preferred_weight_unit": "lb", "week_start": "monday", "zone2_goal_minutes": 150},
        ).status_code
        == 200
    )
    assert records(client, distinct) == []
    assert [item["record_type"] for item in records(client, heavier)] == ["estimated_1rm"]


def test_cardio_records(client):
    cardio = next(item for item in client.get("/api/exercises").json() if item["kind"] == "cardio")
    log(client, cardio["id"], [{"duration_seconds": 600, "distance_km": 1}])
    workout = log(
        client, cardio["id"], [{"duration_seconds": 1200, "distance_km": 2}], "2026-01-15"
    )
    # Cardio earns its own distance, time and pace records, never weight or volume ones.
    assert {item["record_type"] for item in records(client, workout)} <= {
        "distance",
        "duration",
        "pace",
    }


def test_strength_records_count_in_profile_and_feed_totals(client):
    bench = exercise(client)
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 100})
    log(client, bench["id"], [{"weight_kg": 100, "reps": 8}])
    workout = log(client, bench["id"], [{"weight_kg": 110, "reps": 8}], "2026-01-08")
    # A heavier, stronger set is one relative strength record: weight records are gone.
    assert [row["record_type"] for row in records(client, workout)] == ["relative_strength"]

    own = client.get(f"/api/sharing/profiles/{client.user['id']}").json()
    assert own["record_count"] == 1
    client.put("/api/sharing", json={"visibility": "public"})
    feed = client.get("/api/sharing/timeline").json()["items"]
    assert [item["record_count"] for item in feed if item["workout"]["id"] == workout["id"]] == [1]


def test_a_missed_rep_does_not_make_the_heaviest_set(client):
    bench = exercise(client)
    log(
        client,
        bench["id"],
        [
            {"weight_kg": 112.5, "reps": 6},
            {"weight_kg": 122.5, "reps": 3, "failed": True, "target_reps": 4},
        ],
    )
    log(
        client,
        bench["id"],
        [{"weight_kg": 125, "reps": 4, "failed": True, "target_reps": 4}],
        "2026-01-08",
    )
    log(
        client,
        bench["id"],
        [{"weight_kg": 130, "reps": 1, "failed": True, "target_reps": 3}],
        "2026-01-15",
    )
    points = client.get(f"/api/progress/{bench['id']}").json()["points"]
    assert [(point["best_weight_kg"], point["best_reps"]) for point in points] == [
        (112.5, 6),
        # Reaching the target still counts, as it does for PRs.
        (125, 4),
        # A session of only missed sets still shows its heaviest.
        (130, 1),
    ]
    # Volume keeps every set.
    assert points[0]["volume_kg"] == 112.5 * 6 + 122.5 * 3


def test_block_replay_rows_read_sets_as_saved_workouts_do(client):
    """Block and fresh-start records replay plain rows (``replay_workouts``), not the saved
    workout objects; every kind of set must come out of both the same."""
    bench, pull_up = exercise(client), exercise(client, "Pull-up")
    running = exercise(client, "Running")
    client.post("/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 80})
    first = log(
        client,
        bench["id"],
        [
            {"weight_kg": 40, "reps": 10, "set_type": "warmup"},
            {"weight_kg": 80, "reps": 5},
            {"weight_kg": 60, "reps": 8, "set_type": "drop"},
        ],
    )
    log(
        client,
        bench["id"],
        [
            {"weight_kg": 85, "reps": 5, "bodyweight_kg": 82},
            {"weight_kg": 90, "reps": 3, "failed": True, "target_reps": 5},
            {"weight_kg": 90, "reps": 5, "completed": False},
            {"weight_kg": 87.5, "reps": 5},
        ],
        "2026-01-08",
    )
    for day, sets in (
        ("2026-01-02", [{"weight_kg": 0, "reps": 8}]),
        ("2026-01-09", [{"weight_kg": 5, "reps": 8}, {"weight_kg": 0, "reps": 12}]),
    ):
        log(client, pull_up["id"], sets, day)
    for day, sets in (
        ("2026-01-03", [{"duration_seconds": 1800, "distance_km": 5}]),
        ("2026-01-10", [{"duration_seconds": 2400, "distance_km": 7.5}]),
    ):
        log(client, running["id"], sets, day)

    with SessionLocal() as db:
        user_id = db.get(TrainingWorkout, first["id"]).user_id
        bodyweights = BodyweightHistory(db, user_id)
        factors = normalising_factors(db, user_id)

        def events(workouts):
            return [
                (
                    event.workout.id,
                    event.workout.workout_date,
                    event.movement.exercise_id,
                    event.item.id,
                    event.record_type,
                    event.pace_km,
                    record_reading(event, "kg", bodyweights.on(event.workout.workout_date, None)),
                )
                for event in personal_record_events(workouts, bodyweights, factors)
            ]

        saved = events(list(db.scalars(workout_query(user_id))))
        assert len(saved) >= 5
        assert events(replay_workouts(db, user_id, date(2026, 1, 1))) == saved
        # The window is inclusive at both ends.
        window = replay_workouts(db, user_id, date(2026, 1, 2), date(2026, 1, 9))
        assert sorted(workout.workout_date.isoformat() for workout in window) == [
            "2026-01-02",
            "2026-01-03",
            "2026-01-08",
            "2026-01-09",
        ]


def stored_records(user_id):
    """The user's stored record rows: by id, and as values a full rebuild should give."""
    with SessionLocal() as db:
        rows = db.execute(
            select(
                PersonalRecord.id,
                PersonalRecord.exercise_id,
                PersonalRecord.workout_id,
                PersonalRecord.set_id,
                PersonalRecord.achieved_date,
                PersonalRecord.record_type,
                PersonalRecord.value,
                PersonalRecord.unit,
                PersonalRecord.normalized_weight,
                PersonalRecord.formula,
            ).where(PersonalRecord.user_id == user_id)
        ).all()
        rebuild_personal_records(db, user_id)
        db.flush()
        rebuilt = db.execute(
            select(
                PersonalRecord.exercise_id,
                PersonalRecord.workout_id,
                PersonalRecord.set_id,
                PersonalRecord.achieved_date,
                PersonalRecord.record_type,
                PersonalRecord.value,
                PersonalRecord.unit,
                PersonalRecord.normalized_weight,
                PersonalRecord.formula,
            ).where(PersonalRecord.user_id == user_id)
        ).all()
        db.rollback()
    values = Counter(tuple(row[1:]) for row in rows)
    assert values == Counter(rebuilt)
    return {row.id: row.achieved_date for row in rows}, values


def test_weigh_ins_rewrite_only_the_records_they_reach(client):
    """A weigh-in reaches training between the weigh-ins either side of it; records up to the
    previous one keep their rows, and the rest end up as a full rebuild leaves them."""
    bench = exercise(client)

    def weigh_in(day, kg):
        response = client.post(
            "/api/body-measurements", json={"measurement_date": day, "weight_kg": kg}
        )
        assert response.status_code == 200, response.text
        return response.json()

    def revision():
        return client.get("/api/workouts/revision").json()["revision"]

    weigh_in("2025-12-01", 80)
    workouts = [
        log(client, bench["id"], [{"weight_kg": weight, "reps": 5}], day)
        for day, weight in (("2025-12-02", 90), ("2025-12-09", 95), ("2026-01-02", 100))
    ]
    weigh_in("2026-01-01", 80)
    for day, weight in (("2026-01-09", 102.5), ("2026-01-16", 105)):
        log(client, bench["id"], [{"weight_kg": weight, "reps": 5}], day)
    with SessionLocal() as db:
        user_id = db.get(TrainingWorkout, workouts[0]["id"]).user_id
    rows, values = stored_records(user_id)
    assert values
    earlier = {row_id for row_id, day in rows.items() if day <= date(2026, 1, 1)}
    assert earlier

    # Lighter from 8 January: the later sets are stronger for their size.
    lighter = weigh_in("2026-01-08", 70)
    changed_rows, changed = stored_records(user_id)
    assert changed != values
    assert earlier <= set(changed_rows)

    # After all the training: no record reads it, so no row changes, but the other signed-in
    # devices still hear of the weigh-in through the revision.
    before = revision()
    weigh_in("2026-02-01", 71)
    assert stored_records(user_id)[0] == changed_rows
    assert revision() != before

    # Deleting the weigh-in puts the records back as they were.
    assert client.delete(f"/api/body-measurements/{lighter['id']}").status_code == 204
    restored_rows, restored = stored_records(user_id)
    assert restored == values
    assert earlier <= set(restored_rows)


def test_workout_changes_rewrite_only_their_exercises_records(client):
    """Saving, editing or deleting a workout leaves other exercises' record rows alone, and every
    record as a full rebuild would (``stored_records`` compares them)."""
    bench, row = exercise(client), exercise(client, "Barbell Row")
    for day, weight in (("2026-01-01", 80), ("2026-01-08", 85), ("2026-01-15", 90)):
        log(client, row["id"], [{"weight_kg": weight, "reps": 5}], day)
    first = log(client, bench["id"], [{"weight_kg": 60, "reps": 5}], "2026-01-02")
    with SessionLocal() as db:
        user_id = db.get(TrainingWorkout, first["id"]).user_id

    def rows_of(exercise_id):
        with SessionLocal() as db:
            return set(
                db.scalars(
                    select(PersonalRecord.id).where(
                        PersonalRecord.user_id == user_id,
                        PersonalRecord.exercise_id == exercise_id,
                    )
                )
            )

    row_records = rows_of(row["id"])
    assert len(row_records) == 2

    second = log(client, bench["id"], [{"weight_kg": 65, "reps": 5}], "2026-01-09")
    assert len(rows_of(bench["id"])) == 1
    # Moved to before or after the other session, the first one decides which is the record.
    log(client, bench["id"], [{"weight_kg": 70, "reps": 5}], "2026-01-10", first["id"])
    assert len(rows_of(bench["id"])) == 1
    log(client, bench["id"], [{"weight_kg": 70, "reps": 5}], "2026-01-01", first["id"])
    assert rows_of(bench["id"]) == set()
    stored_records(user_id)
    assert rows_of(row["id"]) == row_records

    # Swapping the exercise takes the old one's records away as well as adding the new one's.
    log(client, bench["id"], [{"weight_kg": 75, "reps": 5}], "2026-01-09", second["id"])
    assert len(rows_of(bench["id"])) == 1
    log(client, row["id"], [{"weight_kg": 95, "reps": 5}], "2026-01-20", second["id"])
    assert rows_of(bench["id"]) == set()
    assert len(rows_of(row["id"])) == 3
    stored_records(user_id)

    assert client.delete(f"/api/workouts/{second['id']}").status_code == 204
    assert len(rows_of(row["id"])) == 2
    stored_records(user_id)


def test_records_list_in_the_same_order_however_they_were_stored(client):
    bench, row = exercise(client), exercise(client, "Barbell Row")

    def session(day, bench_kg, row_kg):
        response = client.post(
            "/api/workouts",
            json={
                "name": "Both",
                "workout_date": day,
                "category": "push",
                "movements": [
                    {"exercise_id": row["id"], "sets": [{"weight_kg": row_kg, "reps": 5}]},
                    {"exercise_id": bench["id"], "sets": [{"weight_kg": bench_kg, "reps": 5}]},
                ],
            },
        )
        assert response.status_code == 201, response.text
        return response.json()

    session("2026-01-01", 60, 80)
    session("2026-01-08", 65, 85)
    listed = [(item["workout_id"], item["exercise_id"]) for item in records(client)]
    assert len(listed) == 2
    with SessionLocal() as db:
        user_id = db.get(TrainingWorkout, listed[0][0]).user_id
        # Only the first movement's records are stored again, after the second's.
        rebuild_personal_records(db, user_id, {row["id"]})
        db.commit()
        bump_workout_cache_revision(db, user_id)
        db.commit()
    assert [(item["workout_id"], item["exercise_id"]) for item in records(client)] == listed
