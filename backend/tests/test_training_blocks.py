from sqlalchemy import text

from app.database import SessionLocal
from app.training_blocks import TrainingBlocks, training_blocks
from app.training_metrics import get_setting, set_setting


def block(client, name="Rebuild", start="2026-06-01"):
    response = client.post("/api/training-blocks", json={"name": name, "start_date": start})
    assert response.status_code == 201, response.text
    return next(b for b in response.json()["blocks"] if b["start_date"] == start)


def log(client, weight, day, reps=8, **extra):
    exercise = next(
        e for e in client.get("/api/exercises").json() if e["name"] == "Barbell Bench Press"
    )
    response = client.post(
        "/api/workouts",
        json={
            "name": "Block test",
            "workout_date": day,
            "category": "push",
            "movements": [
                {
                    "exercise_id": exercise["id"],
                    "sets": [
                        {"weight_kg": weight, "reps": reps, **extra},
                        {"weight_kg": 20, "reps": 1},
                    ],
                }
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json(), exercise["id"]


def records(client, workout):
    return client.get(
        "/api/personal-records",
        params={
            "include_blocks": True,
            "workout_id": workout["id"],
        },
    ).json()


def test_relative_strength_has_independent_block_baseline(client):
    log(client, 100, "2026-01-01", bodyweight_kg=70)
    current = block(client)
    log(client, 100, "2026-06-01", bodyweight_kg=100)
    improved, _ = log(client, 100, "2026-06-02", bodyweight_kg=80)
    relative = [r for r in records(client, improved) if r["record_type"] == "relative_strength"]
    # 100 kg x 8 is an estimated 126.67 kg: 1.5833x at 80 kg, short of 1.8095x at 70 kg.
    assert [(r["scope"], r["value"], r["bodyweight_kg"]) for r in relative] == [
        ("block", 1.5833, 80)
    ]
    baseline = client.get(
        "/api/exercise-history-baselines", params={"before": "2026-06-03"}
    ).json()[0]
    assert baseline["strength_best"]["value"] == 1.8095
    assert baseline["strength_best"]["bodyweight_kg"] == 70
    assert baseline["best_relative_strength"] == 1.4286
    assert baseline["block_bests"][0]["block_id"] == current["id"]
    assert baseline["block_bests"][0]["strength_best"]["value"] == 1.5833
    assert baseline["block_bests"][0]["best_relative_strength"] == 1.25
    lifetime, _ = log(client, 100, "2026-06-03", bodyweight_kg=60)
    relative = [r for r in records(client, lifetime) if r["record_type"] == "relative_strength"]
    assert [(r["scope"], r["value"]) for r in relative] == [("all_time", 2.1111)]


def test_blocks_have_independent_records_and_reuse_progress(client):
    log(client, 120, "2026-01-01")
    current = block(client)
    first, exercise = log(client, 90, "2026-06-01")
    assert records(client, first) == []
    improved, _ = log(client, 95, "2026-06-02")
    assert [(r["scope"], r["record_type"]) for r in records(client, improved)] == [
        ("block", "estimated_1rm")
    ]
    # Without a bodyweight, sets compare estimated 1RM, so more reps count too.
    more_reps, _ = log(client, 95, "2026-06-03", reps=9)
    assert [(r["scope"], r["record_type"]) for r in records(client, more_reps)] == [
        ("block", "estimated_1rm")
    ]
    all_time, _ = log(client, 125, "2026-06-04")
    assert [(r["scope"], r["record_type"]) for r in records(client, all_time)] == [
        ("all_time", "estimated_1rm")
    ]
    progress = client.get(f"/api/progress/{exercise}", params={"block_id": current["id"]}).json()
    assert len(progress["points"]) == 4
    assert progress["points"][0]["workout_date"] == "2026-06-01"
    assert len(client.get(f"/api/progress/{exercise}").json()["points"]) == 5
    summary = client.get("/api/progress", params={"block_id": current["id"]}).json()
    assert next(e for e in summary if e["exercise_id"] == exercise)["session_count"] == 4


def test_boundary_edit_delete_and_older_baselines(client):
    log(client, 120, "2026-01-01")
    first = block(client, "First", "2026-02-01")
    log(client, 90, "2026-02-01")
    improved, exercise = log(client, 95, "2026-03-01")
    second = block(client, "Second", "2026-03-01")
    assert records(client, improved) == []  # Exact start belongs to the new block.
    baseline = next(
        b
        for b in client.get("/api/exercise-history-baselines?before=2026-04-01").json()
        if b["exercise_id"] == exercise
    )
    assert baseline["best_weight_kg"] == 120
    assert {b["block_id"]: b["best_weight_kg"] for b in baseline["block_bests"]} == {
        first["id"]: 90,
        second["id"]: 95,
    }
    assert baseline["latest"]["workout_id"] == improved["id"]
    response = client.put(
        f"/api/training-blocks/{second['id']}",
        json={
            "name": "Later",
            "start_date": "2026-04-01",
        },
    )
    assert response.status_code == 200
    assert records(client, improved)[0]["scope"] == "block"
    assert client.delete(f"/api/training-blocks/{first['id']}").status_code == 200
    assert records(client, improved) == []
    assert client.get("/api/workouts").status_code == 200
    assert len(client.get("/api/workouts").json()) == 3


def test_validation_isolation_and_revision(client, other_client):
    revision = client.get("/api/workouts/revision").json()
    current = block(client)
    assert client.get("/api/workouts/revision").json() != revision
    assert other_client.get("/api/training-blocks").json()["blocks"] == []
    assert other_client.delete(f"/api/training-blocks/{current['id']}").status_code == 404
    assert other_client.get("/api/progress", params={"block_id": current["id"]}).status_code == 404
    for name, start in [(" ", "2026-01-01"), ("Future", "2999-01-01"), ("Duplicate", "2026-06-01")]:
        assert (
            client.post(
                "/api/training-blocks", json={"name": name, "start_date": start}
            ).status_code
            == 422
        )


def test_saved_rollover_settings_no_longer_create_blocks(client):
    current = block(client, "2024", "2024-05-01")
    with SessionLocal() as db:
        set_setting(
            db,
            client.user["id"],
            "training_blocks",
            TrainingBlocks(blocks=training_blocks(db, client.user["id"]).blocks)
            .model_dump_json()
            .replace('"blocks"', '"auto_yearly":true,"blocks"'),
        )
        db.commit()
    assert [b["id"] for b in client.get("/api/training-blocks").json()["blocks"]] == [current["id"]]
    assert client.patch("/api/training-blocks", json={"auto_yearly": True}).status_code == 405


def test_editing_and_deleting_workouts_recalculates_block_prs(client):
    block(client)
    first, _ = log(client, 90, "2026-06-01")
    improved, _ = log(client, 95, "2026-06-02")
    assert records(client, improved)
    payload = {key: first[key] for key in ("name", "workout_date", "category")}
    payload["movements"] = [
        {
            "exercise_id": first["movements"][0]["exercise"]["id"],
            "sets": [{"weight_kg": 100, "reps": 8}],
        }
    ]
    assert client.put(f"/api/workouts/{first['id']}", json=payload).status_code == 200
    assert records(client, improved) == []
    assert client.delete(f"/api/workouts/{first['id']}").status_code == 204
    assert records(client, improved) == []


def test_imported_history_uses_the_block_dates(client):
    log(client, 120, "2026-01-01")
    block(client)
    log(client, 90, "2026-06-01")
    imported = client.post(
        "/api/workouts/import",
        files={
            "file": (
                "history.csv",
                "Date Lifted,Exercise,Weight (kg),Reps\n2026-06-02,Barbell Bench Press,95,8\n",
                "text/csv",
            )
        },
    )
    assert imported.status_code == 201, imported.text
    workout = next(
        w for w in client.get("/api/workouts").json() if w["workout_date"] == "2026-06-02"
    )
    assert [(r["scope"], r["record_type"]) for r in records(client, workout)] == [
        ("block", "estimated_1rm")
    ]


def test_block_list_counts_workouts_per_block_without_saving_counts(client):
    log(client, 100, "2025-03-01")
    log(client, 100, "2026-05-31")
    first = block(client, "Foundation", "2026-06-01")
    log(client, 100, "2026-06-01")
    log(client, 100, "2026-06-01")
    second = block(client, "Peak", "2026-07-01")
    log(client, 100, "2026-07-02")
    listed = client.get("/api/training-blocks").json()
    assert listed["history_start"] == "2025-03-01"
    assert listed["earlier_workout_count"] == 2
    assert [(b["id"], b["workout_count"]) for b in listed["blocks"]] == [
        (first["id"], 2),
        (second["id"], 1),
    ]
    with SessionLocal() as db:
        user_id = db.execute(text("select user_id from training_workouts limit 1")).scalar_one()
        assert "workout_count" not in get_setting(db, user_id, "training_blocks", "")


def test_planned_end_is_optional_validated_and_editable(client):
    created = client.post(
        "/api/training-blocks",
        json={"name": "Peak", "start_date": "2026-06-01", "planned_end_date": "2026-08-23"},
    )
    assert created.status_code == 201, created.text
    peak = created.json()["blocks"][0]
    assert peak["planned_end_date"] == "2026-08-23"
    assert peak["end_date"] is None
    invalid = client.put(
        f"/api/training-blocks/{peak['id']}",
        json={"name": "Peak", "start_date": "2026-06-01", "planned_end_date": "2026-06-01"},
    )
    assert invalid.status_code == 422
    cleared = client.put(
        f"/api/training-blocks/{peak['id']}",
        json={"name": "Peak", "start_date": "2026-06-01", "planned_end_date": None},
    ).json()
    assert cleared["blocks"][0]["planned_end_date"] is None


def test_summary_compares_a_block_with_the_previous_regular_block(client):
    base = block(client, "Base", "2026-06-01")
    log(client, 100, "2026-06-01")
    log(client, 105, "2026-06-02")  # Beats 100 kg: one PR for the whole account's history.
    nxt = block(client, "Next", "2026-07-01")
    log(client, 90, "2026-07-01")
    log(client, 95, "2026-07-02")  # Beats this block's 90 kg, but not the earlier 105 kg.

    first = client.get(f"/api/training-blocks/{base['id']}/summary").json()
    assert first["previous"] is None
    assert first["block"] == {
        "block_id": base["id"],
        "name": "Base",
        "start_date": "2026-06-01",
        "deload": False,
        "workout_count": 2,
        "strength_workout_count": 2,
        "set_count": 4,
        "volume_kg": 1680.0,  # (100 + 105) kg x 8 reps, plus a 20 kg single each day.
        "pr_count": 1,
    }

    second = client.get(f"/api/training-blocks/{nxt['id']}/summary").json()
    assert second["block"]["volume_kg"] == 1520.0
    assert second["block"]["pr_count"] == 1
    assert second["previous"] == first["block"]


def test_summary_skips_deloads_and_deloads_have_no_comparison(client):
    base = block(client, "Base", "2026-06-01")
    log(client, 100, "2026-06-01")
    deload = client.post(
        "/api/training-blocks",
        json={"name": "Deload", "start_date": "2026-07-01", "deload": True},
    ).json()["blocks"][1]
    assert deload["deload"] is True
    log(client, 60, "2026-07-02")
    nxt = block(client, "Next", "2026-07-08")

    summary = client.get(f"/api/training-blocks/{nxt['id']}/summary").json()
    assert summary["previous"]["block_id"] == base["id"]
    assert summary["previous"]["workout_count"] == 1  # The deload week is not part of Base.
    deload_summary = client.get(f"/api/training-blocks/{deload['id']}/summary").json()
    assert deload_summary["previous"] is None
    assert deload_summary["block"]["deload"] is True
    assert deload_summary["block"]["workout_count"] == 1

    # Apps that predate deloads omit the field on save; that must not turn the flag off.
    saved = client.put(
        f"/api/training-blocks/{deload['id']}",
        json={"name": "Easy week", "start_date": "2026-07-01"},
    ).json()
    assert next(b for b in saved["blocks"] if b["id"] == deload["id"])["deload"] is True
    saved = client.put(
        f"/api/training-blocks/{deload['id']}",
        json={"name": "Easy week", "start_date": "2026-07-01", "deload": False},
    ).json()
    assert next(b for b in saved["blocks"] if b["id"] == deload["id"])["deload"] is False


def test_summary_is_private_and_needs_an_existing_block(client, other_client):
    current = block(client)
    assert client.get("/api/training-blocks/missing/summary").status_code == 404
    assert other_client.get(f"/api/training-blocks/{current['id']}/summary").status_code == 404


def test_block_colour_is_optional_validated_and_kept_by_older_apps(client):
    created = client.post(
        "/api/training-blocks",
        json={"name": "Winter strength", "start_date": "2026-05-04", "color": "#F0A07F"},
    )
    assert created.status_code == 201, created.text
    saved = created.json()["blocks"][0]
    assert saved["color"] == "#F0A07F"
    assert block(client, "Rebuild", "2026-06-01")["color"] is None

    # An older app's edit omits the colour, so the saved colour stays.
    older = client.put(
        f"/api/training-blocks/{saved['id']}",
        json={"name": "Winter block", "start_date": "2026-05-04"},
    ).json()["blocks"]
    assert next(b for b in older if b["id"] == saved["id"])["color"] == "#F0A07F"

    cleared = client.put(
        f"/api/training-blocks/{saved['id']}",
        json={"name": "Winter block", "start_date": "2026-05-04", "color": None},
    ).json()["blocks"]
    assert next(b for b in cleared if b["id"] == saved["id"])["color"] is None

    for bad in ("red", "#fff", "#12345g"):
        response = client.post(
            "/api/training-blocks",
            json={"name": "Peak", "start_date": "2026-07-01", "color": bad},
        )
        assert response.status_code == 422, bad


def fresh_records(client, workout):
    return client.get(
        "/api/personal-records",
        params={"include_blocks": True, "include_fresh_start": True, "workout_id": workout["id"]},
    ).json()


def add_fresh_start(client, day):
    return client.post("/api/training-blocks/fresh-starts", json={"start_date": day})


def scopes(client, workout):
    return [
        (r["scope"], r["record_type"], r["fresh_start_date"])
        for r in fresh_records(client, workout)
    ]


def test_fresh_start_sets_a_new_baseline_without_blocks(client):
    log(client, 120, "2026-01-01")
    assert client.get("/api/training-blocks").json()["fresh_starts"] == []
    saved = add_fresh_start(client, "2026-06-01")
    assert saved.status_code == 201, saved.text
    assert saved.json()["fresh_starts"] == ["2026-06-01"]
    assert saved.json()["blocks"] == []

    first, exercise = log(client, 90, "2026-06-01")
    # The first lift since the fresh start is the baseline.
    assert fresh_records(client, first) == []
    improved, _ = log(client, 95, "2026-06-02")
    assert scopes(client, improved) == [("fresh_start", "estimated_1rm", "2026-06-01")]
    # Older apps do not ask for fresh-start records, so they never read them as all-time.
    assert records(client, improved) == []
    all_time, _ = log(client, 125, "2026-06-03")
    assert scopes(client, all_time) == [("all_time", "estimated_1rm", None)]

    baseline = next(
        b
        for b in client.get("/api/exercise-history-baselines?before=2026-06-03").json()
        if b["exercise_id"] == exercise
    )
    assert baseline["best_weight_kg"] == 120
    assert [(b["start_date"], b["best_weight_kg"]) for b in baseline["fresh_start_bests"]] == [
        ("2026-06-01", 95)
    ]
    assert baseline["block_bests"] == []

    # Removing it returns to all-time comparisons only; the workouts are untouched.
    removed = client.delete("/api/training-blocks/fresh-starts/2026-06-01")
    assert removed.json()["fresh_starts"] == []
    assert fresh_records(client, improved) == []
    assert len(client.get("/api/workouts").json()) == 4


def test_each_fresh_start_has_its_own_baseline_until_the_next(client):
    log(client, 120, "2026-01-01")
    add_fresh_start(client, "2026-06-01")
    log(client, 90, "2026-06-01")
    first_period, exercise = log(client, 100, "2026-06-02")
    # Added out of order; the list is kept oldest first.
    assert add_fresh_start(client, "2026-03-01").json()["fresh_starts"] == [
        "2026-03-01",
        "2026-06-01",
    ]
    assert add_fresh_start(client, "2026-08-01").status_code == 201
    log(client, 70, "2026-08-01")
    second_period, _ = log(client, 80, "2026-08-02")
    # 80 kg beats only the newest fresh start's 70 kg, not June's 100 kg.
    assert scopes(client, second_period) == [("fresh_start", "estimated_1rm", "2026-08-01")]
    assert scopes(client, first_period) == [("fresh_start", "estimated_1rm", "2026-06-01")]

    baseline = next(
        b
        for b in client.get("/api/exercise-history-baselines?before=2026-09-01").json()
        if b["exercise_id"] == exercise
    )
    assert sorted(
        (b["start_date"], b["best_weight_kg"]) for b in baseline["fresh_start_bests"]
    ) == [
        ("2026-06-01", 100),
        ("2026-08-01", 80),
    ]

    # Removing the newest merges its lifts back into June's baseline.
    client.delete("/api/training-blocks/fresh-starts/2026-08-01")
    assert fresh_records(client, second_period) == []


def test_fresh_starts_work_alongside_blocks_and_take_precedence_over_them(client):
    log(client, 120, "2026-01-01")
    current = block(client, "Rebuild", "2026-02-01")
    log(client, 110, "2026-02-01")
    assert add_fresh_start(client, "2026-03-01").status_code == 201
    log(client, 90, "2026-03-01")
    improved, _ = log(client, 100, "2026-03-02")
    # A fresh-start record only; the block's earlier 110 kg still stands.
    assert scopes(client, improved) == [("fresh_start", "estimated_1rm", "2026-03-01")]
    both, _ = log(client, 115, "2026-03-03")
    # Beating both baselines lists the broader fresh start once.
    assert scopes(client, both) == [("fresh_start", "estimated_1rm", "2026-03-01")]
    assert [(r["scope"], r["block_id"]) for r in records(client, both)] == [
        ("block", current["id"])
    ]
    # Blocks keep the fresh starts, and the block summary still counts block records only.
    assert block(client, "Peak", "2026-04-01")
    assert client.get("/api/training-blocks").json()["fresh_starts"] == ["2026-03-01"]
    summary = client.get(f"/api/training-blocks/{current['id']}/summary").json()
    assert summary["block"]["pr_count"] == 1  # 115 kg beat the block's 110 kg.


def test_fresh_starts_are_validated_and_private(client, other_client):
    assert add_fresh_start(client, "2999-01-01").status_code == 422
    assert add_fresh_start(client, "not a date").status_code == 422
    assert add_fresh_start(client, None).status_code == 422
    assert add_fresh_start(client, "2026-06-01").status_code == 201
    assert add_fresh_start(client, "2026-06-01").status_code == 422
    assert client.delete("/api/training-blocks/fresh-starts/2026-05-01").status_code == 404
    assert other_client.get("/api/training-blocks").json()["fresh_starts"] == []
    assert other_client.delete("/api/training-blocks/fresh-starts/2026-06-01").status_code == 404


def test_body_fresh_starts_are_kept_apart_from_training_fresh_starts(client, other_client):
    log(client, 100, "2026-05-01")
    saved = client.post("/api/training-blocks/body-fresh-starts", json={"start_date": "2026-06-01"})
    assert saved.status_code == 201
    assert (saved.json()["fresh_starts"], saved.json()["body_fresh_starts"]) == ([], ["2026-06-01"])
    # A body fresh start never resets PR baselines: 90 kg after 80 kg is no record.
    log(client, 80, "2026-06-02")
    improved, _ = log(client, 90, "2026-06-03")
    assert fresh_records(client, improved) == []
    # Each list keeps its own dates, and saving one or a block keeps the other.
    assert add_fresh_start(client, "2026-06-01").status_code == 201
    assert block(client, "Strength", "2026-06-04")
    config = client.get("/api/training-blocks").json()
    assert (config["fresh_starts"], config["body_fresh_starts"]) == (["2026-06-01"], ["2026-06-01"])
    path = "/api/training-blocks/body-fresh-starts"
    assert client.post(path, json={"start_date": "2026-06-01"}).status_code == 422
    assert client.post(path, json={"start_date": "2999-01-01"}).status_code == 422
    assert other_client.delete(f"{path}/2026-06-01").status_code == 404
    removed = client.delete(f"{path}/2026-06-01").json()
    assert (removed["fresh_starts"], removed["body_fresh_starts"]) == (["2026-06-01"], [])
    assert client.delete(f"{path}/2026-06-01").status_code == 404


def test_block_summary_counts_each_pr_set_once(client):
    current = block(client, "Strength", "2026-06-01")
    client.post("/api/body-measurements", json={"measurement_date": "2026-06-01", "weight_kg": 80})
    log(client, 100, "2026-06-01")
    # 105 kg is a weight PR and a relative-strength PR on the same set.
    log(client, 105, "2026-06-02")
    summary = client.get(f"/api/training-blocks/{current['id']}/summary").json()
    assert summary["block"]["pr_count"] == 1
