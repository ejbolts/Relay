"""Which sets can be a record on assisted and bodyweight lifts, and the awards the former rule
earned (see app.former_records)."""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path

import pytest
from sqlalchemy import delete, select
from test_account_archive import download, rebuild, send
from test_profile_borders import borders, import_csv, named, stats, wear, weigh_in, workout

from app import derived_data, profile_borders
from app.database import SessionLocal
from app.derived_data import FINGERPRINT_KEY, RECORD_RULE_KEY, refresh_derived_data
from app.former_records import FORMER_RECORDS_KEY, former_records, read_records
from app.models import (
    Exercise,
    PersonalRecord,
    PersonalRecordType,
    ProfileBadgeUnlock,
    ProfileBorderUnlock,
    ServerSetting,
    TrainingWorkout,
    UserSetting,
    WorkoutMovement,
)

CASES = json.loads(
    (Path(__file__).parents[2] / "frontend" / "src" / "recordRuleCases.json").read_text("utf-8")
)
START = date(2026, 1, 5)


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def make(test_client, name: str, equipment: str | None = "Machine") -> str:
    response = test_client.post(
        "/api/exercises",
        json={"name": name, "category": "pull", "muscle_group": "Lats", "equipment": equipment},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def log(test_client, day: date, sets: dict[str, tuple[float | None, int]]) -> str:
    """One workout with one set of each named exercise."""
    response = test_client.post(
        "/api/workouts",
        json={
            "name": "Pull",
            "workout_date": str(day),
            "category": "pull",
            "movements": [
                {
                    "exercise_id": named(test_client, name)["id"],
                    "sets": [{"weight_kg": weight, "reps": reps}],
                }
                for name, (weight, reps) in sets.items()
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def record_values(test_client) -> dict[str, float]:
    return {
        item["workout_id"]: item["value"]
        for item in test_client.get("/api/personal-records").json()
    }


def as_before_the_rule(test_client, *held: tuple[str, str]) -> None:
    """Leave the database as the release before did: these (exercise, workout) records, and no
    start with the present rule yet."""
    with SessionLocal() as db:
        user_id = test_client.user["id"]
        db.execute(delete(PersonalRecord).where(PersonalRecord.user_id == user_id))
        for name, workout_id in held:
            movement = db.scalar(
                select(WorkoutMovement)
                .join(Exercise)
                .where(WorkoutMovement.workout_id == workout_id, Exercise.name == name)
            )
            db.add(
                PersonalRecord(
                    user_id=user_id,
                    exercise_id=movement.exercise_id,
                    workout_id=workout_id,
                    set_id=movement.sets[0].id,
                    achieved_date=db.get(TrainingWorkout, workout_id).workout_date,
                    record_type=PersonalRecordType.RELATIVE_STRENGTH,
                    value=1,
                    unit="× BW",
                )
            )
        db.execute(
            delete(ServerSetting).where(ServerSetting.key.in_([RECORD_RULE_KEY, FINGERPRINT_KEY]))
        )
        db.commit()


def start_server() -> None:
    with SessionLocal() as db:
        refresh_derived_data(db)


def badges(test_client) -> dict[str, str]:
    listed = test_client.get("/api/profile/badges").json()["badges"]
    return {item["key"]: item["earned_on"] for item in listed if item["earned_on"]}


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_records_match_the_shared_cases(client, case):
    # The same cases check the live workout's records in frontend/src/recordRule.test.ts.
    if case["bodyweight_kg"]:
        weigh_in(client, START, case["bodyweight_kg"])
    make(client, **case["exercise"])
    name = case["exercise"]["name"]
    workouts = [
        log(client, START + timedelta(days=index), {name: tuple(entry)})
        for index, entry in enumerate(case["sets"])
    ]
    found = record_values(client)
    assert [found.get(workout_id) for workout_id in workouts] == case["records"]

    # The best a live workout has to beat is the one those records leave.
    if case["bodyweight_kg"]:
        baseline = next(
            item
            for item in client.get(
                "/api/exercise-history-baselines", params={"before": "2026-03-01"}
            ).json()
            if item["exercise_id"] == named(client, name)["id"]
        )
        assert baseline["strength_best"]["value"] == [v for v in case["records"] if v][-1]


def test_a_set_with_less_help_shows_what_it_lifted(client):
    weigh_in(client, START, 80)
    make(client, "Assisted Pull-up")
    log(client, START, {"Assisted Pull-up": (40, 8)})
    better = log(client, START + timedelta(days=1), {"Assisted Pull-up": (20, 8)})
    (record,) = client.get("/api/personal-records").json()
    assert (record["workout_id"], record["record_type"]) == (better, "relative_strength")
    # Help stays as typed, for apps of any version.
    assert (record["weight_kg"], record["normalized_weight"], record["unit"]) == (20, 20, "× BW")


THREE = ("Assisted Pull-up", "Assisted Dips", "Assisted Chin-up")


def more_help(test_client) -> str:
    """Three assisted lifts with more help the second time: three "records" and a Hat-trick
    before 1.5.0, none since. Returns the workout with them."""
    weigh_in(test_client, START, 80)
    for name in THREE:
        make(test_client, name)
    log(test_client, START, dict.fromkeys(THREE, (20, 8)))
    earning = log(test_client, START + timedelta(days=2), dict.fromkeys(THREE, (60, 8)))
    as_before_the_rule(test_client, *((name, earning) for name in THREE))
    return earning


def test_awards_earned_under_the_former_rule_are_kept(client):
    """Holders keep a border worn and a badge pinned, with their dates, while the records behind
    them are corrected."""
    earning = more_help(client)
    day = str(START + timedelta(days=2))
    assert borders(client)["hat-trick"]["unlocked_on"] == day
    assert badges(client)["first-pr"] == day
    assert wear(client, "hat-trick").status_code == 200
    pinned = client.put("/api/profile/badges/pins", json={"badges": ["first-pr"]})
    assert pinned.status_code == 200

    # The server is updated and restarted, and training goes on.
    start_server()
    start_server()
    assert record_values(client) == {}
    log(client, START + timedelta(days=4), dict.fromkeys(THREE, (70, 8)))
    held = borders(client)["hat-trick"]
    assert (held["unlocked_on"], held["unlocked_workout_id"]) == (day, earning)
    assert client.get("/api/profile/borders").json()["selected"] == "hat-trick"
    collection = client.get("/api/profile/badges").json()
    assert collection["pinned"] == ["first-pr"]
    assert badges(client)["first-pr"] == day

    # Deleting the training behind them costs them, and the app says so first.
    impact = client.get(f"/api/workouts/{earning}/border-impact").json()
    assert "hat-trick" in [item["key"] for item in impact["borders"]]
    assert "first-pr" in [item["key"] for item in impact["badges"]]
    assert client.delete(f"/api/workouts/{earning}").status_code == 204
    assert borders(client)["hat-trick"]["unlocked"] is False
    assert "first-pr" not in badges(client)


def test_a_holder_who_never_opened_the_collection_keeps_the_day_too(client):
    weigh_in(client, START, 80)
    log(client, START, {"Pull-up": (0, 5)})
    empty = log(client, START + timedelta(days=1), {"Pull-up": (None, 6)})
    typed = log(client, START + timedelta(days=2), {"Pull-up": (0, 7)})
    as_before_the_rule(client, ("Pull-up", typed))
    start_server()
    # The empty set now holds an earlier record, which moves no date.
    assert set(record_values(client)) == {empty, typed}
    assert badges(client)["first-pr"] == str(START + timedelta(days=2))


def test_a_record_over_the_same_pounds_is_corrected_and_its_badge_kept(client):
    # 100 lb imported, which rounds it down to grams, then typed in the app.
    import_csv(client, f"{START},Sample Press,,100,9,,,,FALSE\n")
    again = log(client, START + timedelta(days=1), {"Sample Press": (100 / 2.2046226218, 9)})
    assert record_values(client) == {}
    assert "first-pr" not in badges(client)
    as_before_the_rule(client, ("Sample Press", again))
    start_server()
    assert record_values(client) == {}
    assert badges(client)["first-pr"] == str(START + timedelta(days=1))


def test_pounds_on_a_quarter_kilogram_are_no_record_over_themselves(client):
    # 167 lb typed is stored as 75.749926 kg. An import rounds it up to 75.75 kg.
    make(client, "Sample Press")
    log(client, START, {"Sample Press": (167 / 2.2046226218, 8)})
    import_csv(client, f"{START + timedelta(days=1)},Sample Press,,167,8,,,,FALSE\n")
    assert record_values(client) == {}
    # 44.1 lb, finer than half pounds, is no record over itself either.
    make(client, "Sample Row")
    import_csv(client, f"{START},Sample Row,,44.1,8,,,,FALSE\n")
    log(client, START + timedelta(days=1), {"Sample Row": (44.1 / 2.2046226218, 8)})
    import_csv(client, f"{START + timedelta(days=2)},Sample Row,,44.1,8,,,,FALSE\n")
    assert record_values(client) == {}
    # Half a pound more is one.
    more = log(client, START + timedelta(days=2), {"Sample Press": (167.5 / 2.2046226218, 8)})
    assert set(record_values(client)) == {more}


def test_a_badge_from_pounds_on_a_quarter_kilogram_is_kept(client):
    # 619.5 lb is the other way round: an import rounds it down to 281 kg.
    import_csv(client, f"{START},Sample Press,,619.5,9,,,,FALSE\n")
    again = log(client, START + timedelta(days=1), {"Sample Press": (619.5 / 2.2046226218, 9)})
    assert record_values(client) == {}
    assert "first-pr" not in badges(client)
    as_before_the_rule(client, ("Sample Press", again))
    start_server()
    assert record_values(client) == {}
    assert badges(client)["first-pr"] == str(START + timedelta(days=1))


def test_the_same_body_weight_in_pounds_is_no_record_over_itself(client):
    # 60 lb x 8 at 131 lb, imported with its body weight and then typed on a day with a weigh-in.
    import_csv(client, f"{START},Sample Press,,60,8,,131,,FALSE\n")
    weigh_in(client, START + timedelta(days=1), 131 / 2.2046226218)
    log(client, START + timedelta(days=1), {"Sample Press": (60 / 2.2046226218, 8)})
    assert record_values(client) == {}
    # Half a pound lighter is stronger for its size.
    weigh_in(client, START + timedelta(days=2), 130.5 / 2.2046226218)
    lighter = log(client, START + timedelta(days=2), {"Sample Press": (60 / 2.2046226218, 8)})
    assert set(record_values(client)) == {lighter}


def test_a_server_that_ran_the_rule_before_this_one_keeps_its_awards_too(client):
    import_csv(client, f"{START},Sample Press,,619.5,9,,,,FALSE\n")
    again = log(client, START + timedelta(days=1), {"Sample Press": (619.5 / 2.2046226218, 9)})
    as_before_the_rule(client, ("Sample Press", again))
    with SessionLocal() as db:
        db.add(ServerSetting(key="record_rule_since", value="2026-01-01T00:00:00+00:00"))
        db.commit()
    start_server()
    assert record_values(client) == {}
    assert badges(client)["first-pr"] == str(START + timedelta(days=1))


def test_everyone_else_earns_them_under_the_present_rule(client):
    more_help(client)
    as_before_the_rule(client)
    start_server()
    assert borders(client)["hat-trick"]["unlocked"] is False
    assert "first-pr" not in badges(client)
    # Less help, on all three.
    log(client, START + timedelta(days=4), dict.fromkeys(THREE, (10, 8)))
    assert borders(client)["hat-trick"]["unlocked_on"] == str(START + timedelta(days=4))


def test_an_old_rival_that_empty_weights_now_break_up_is_kept(client):
    weigh_in(client, START, 80)
    log(client, START, {"Pull-up": (0, 5)})
    second = log(client, START + timedelta(days=1), {"Pull-up": (0, 6)})
    # Left empty: no record before, the best since. Then a set the empty one stands above.
    empty = log(client, START + timedelta(days=50), {"Pull-up": (None, 9)})
    beaten = log(client, START + timedelta(days=120), {"Pull-up": (0, 7)})
    as_before_the_rule(client, ("Pull-up", second), ("Pull-up", beaten))
    start_server()
    assert set(record_values(client)) == {second, empty}
    assert borders(client)["old-rival"]["unlocked_on"] == str(START + timedelta(days=120))
    # Each workout's records count once, under either rule.
    assert stats(client)["records"] == 3
    # The archive holds the records of both rules. Taken together, the later rule's record would
    # shorten the time the old best stood.
    for _ in range(2):
        assert send(client, download(client)).status_code == 200
        assert borders(client)["old-rival"]["unlocked_on"] == str(START + timedelta(days=120))
        assert stats(client)["records"] == 3


def test_an_old_rival_is_kept_when_the_rule_changes_again(client):
    weigh_in(client, START, 80)
    log(client, START, {"Pull-up": (0, 5)})
    second = log(client, START + timedelta(days=1), {"Pull-up": (0, 6)})
    between = log(client, START + timedelta(days=50), {"Pull-up": (0, 7)})
    beaten = log(client, START + timedelta(days=120), {"Pull-up": (0, 8)})
    # One rule left the set in between out, the next one the last set, the present one neither.
    as_before_the_rule(client, ("Pull-up", second), ("Pull-up", beaten))
    start_server()
    as_before_the_rule(client, ("Pull-up", second), ("Pull-up", between))
    start_server()
    # A third rule that kept both: its day counts once.
    third = log(client, START + timedelta(days=130), {"Pull-up": (0, 9)})
    as_before_the_rule(client, ("Pull-up", second), ("Pull-up", beaten), ("Pull-up", third))
    start_server()
    assert set(record_values(client)) == {second, between, beaten, third}
    assert borders(client)["old-rival"]["unlocked_on"] == str(START + timedelta(days=120))
    assert stats(client)["old_rivals"] == 1


@pytest.mark.parametrize(
    "value",
    ["", "7", "[" * 200_000, '[7, {"a": 7}, {"b": ["c", 7]}]'],
    ids=["empty", "a number", "too deep", "partly right"],
)
def test_kept_records_of_another_shape_are_left_out(value):
    assert [records for records in read_records(value) if records] in ([], [{"b": {"c"}}])


def test_records_kept_before_there_was_a_list_for_each_rule_still_count(client):
    earning = more_help(client)
    start_server()
    kept = {named(client, name)["id"]: [earning] for name in THREE}
    with SessionLocal() as db:
        db.get(UserSetting, (client.user["id"], FORMER_RECORDS_KEY)).value = json.dumps(kept)
        db.commit()
        assert former_records(db, client.user["id"]) == [
            sorted((exercise_id, earning) for exercise_id in kept)
        ]
    assert borders(client)["hat-trick"]["unlocked"] is True


def test_kept_records_follow_a_merged_exercise(client):
    earning = more_help(client)
    start_server()
    assert stats(client)["records"] == 3
    target = make(client, "Sample Pulldown")
    source = named(client, THREE[0])["id"]
    merged = client.post(f"/api/exercises/{source}/merge", json={"target_exercise_id": target})
    assert merged.status_code == 200, merged.text
    with SessionLocal() as db:
        [kept] = former_records(db, client.user["id"])
    assert (target, earning) in kept and source not in [exercise for exercise, _ in kept]


def test_a_first_start_that_is_cut_short_keeps_them_at_the_next(client, monkeypatch):
    earning = more_help(client)
    with monkeypatch.context() as patched:

        def stop(*_):
            raise KeyboardInterrupt

        patched.setattr(derived_data, "keep_former_records", stop)
        with pytest.raises(KeyboardInterrupt):
            start_server()
    start_server()
    assert record_values(client) == {}
    assert borders(client)["hat-trick"]["unlocked_workout_id"] == earning


def test_a_first_pr_from_cardio_keeps_its_day(client):
    """An account with no strength record yet, whose empty weights now hold an earlier one."""
    weigh_in(client, START, 80)
    log(client, START, {"Pull-up": (None, 5)})
    lifted = log(client, START + timedelta(days=2), {"Pull-up": (None, 8)})
    ran = [START + timedelta(days=5), START + timedelta(days=20)]
    workout(client, ran[0], "Running", [{"distance_km": 3, "duration_seconds": 1200}])
    workout(client, ran[1], "Running", [{"distance_km": 5, "duration_seconds": 1800}])
    with SessionLocal() as db:
        strength = PersonalRecord.record_type == PersonalRecordType.RELATIVE_STRENGTH
        db.execute(delete(PersonalRecord).where(strength))
        db.execute(
            delete(ServerSetting).where(ServerSetting.key.in_([RECORD_RULE_KEY, FINGERPRINT_KEY]))
        )
        db.commit()
    start_server()
    assert lifted in record_values(client)
    assert badges(client)["first-pr"] == str(ran[1])


@pytest.mark.parametrize("made", ["before the update", "after it"])
def test_a_backup_restored_on_another_server_keeps_them(client, made):
    earning = more_help(client)
    day = str(START + timedelta(days=2))
    if made == "before the update":
        archive = download(client)
        start_server()
    else:
        start_server()
        archive = download(client)
    # The same account on a new server, which holds nothing of it.
    with SessionLocal() as db:
        user_id = client.user["id"]
        for model in (
            UserSetting,
            ProfileBadgeUnlock,
            ProfileBorderUnlock,
            PersonalRecord,
            TrainingWorkout,
        ):
            db.execute(delete(model).where(model.user_id == user_id))
        db.execute(
            delete(Exercise).where(Exercise.user_id == user_id, Exercise.is_custom.is_(True))
        )
        db.commit()
    assert borders(client)["hat-trick"]["unlocked"] is False
    restored = send(client, archive)
    assert restored.status_code == 200, restored.text
    assert record_values(client) == {}
    held = borders(client)["hat-trick"]
    assert (held["unlocked_on"], held["unlocked_workout_id"]) == (day, earning)
    assert badges(client)["first-pr"] == day


def test_a_backup_from_before_restored_on_the_same_server_keeps_them(client):
    more_help(client)
    archive = download(client)
    start_server()
    assert send(client, archive).status_code == 200
    assert borders(client)["hat-trick"]["unlocked_on"] == str(START + timedelta(days=2))


def test_a_plain_restore_keeps_nothing(client):
    """Records the present rule gives as well are not kept, or edits could never take them away."""
    start_server()
    weigh_in(client, START, 80)
    for name in THREE:
        make(client, name)
    log(client, START, dict.fromkeys(THREE, (40, 8)))
    log(client, START + timedelta(days=2), dict.fromkeys(THREE, (20, 8)))
    assert borders(client)["hat-trick"]["unlocked"] is True
    assert send(client, download(client)).status_code == 200
    with SessionLocal() as db:
        assert db.get(UserSetting, (client.user["id"], FORMER_RECORDS_KEY)) is None
    assert borders(client)["hat-trick"]["unlocked"] is True


def test_a_backup_without_its_records_is_still_restored(client, tmp_path):
    more_help(client)
    start_server()

    def drop_records(folder: Path) -> None:
        with closing(sqlite3.connect(next(folder.rglob("*.db")))) as database:
            database.execute("DROP TABLE personal_records")
            database.commit()

    archive = rebuild(download(client), tmp_path, drop_records)
    assert send(client, archive).status_code == 200
    assert borders(client)["hat-trick"]["unlocked"] is True


def test_taking_the_lifts_out_of_the_workout_costs_them_like_deleting_it(client):
    earning = more_help(client)
    start_server()
    make(client, "Sample Pulldown")

    def edit(day: date, lifts: dict[str, float]) -> None:
        saved = client.put(
            f"/api/workouts/{earning}",
            json={
                "name": "Pull",
                "workout_date": str(day),
                "category": "pull",
                "movements": [
                    {
                        "exercise_id": named(client, name)["id"],
                        "sets": [{"weight_kg": weight, "reps": 8}],
                    }
                    for name, weight in lifts.items()
                ],
            },
        )
        assert saved.status_code == 200, saved.text

    # An app that asks first is told what taking the lifts out costs.
    asked = client.put(
        f"/api/workouts/{earning}",
        params={"check_awards": "true"},
        json={
            "name": "Pull",
            "workout_date": str(START + timedelta(days=2)),
            "category": "pull",
            "movements": [
                {
                    "exercise_id": named(client, "Sample Pulldown")["id"],
                    "sets": [{"weight_kg": 40, "reps": 8}],
                }
            ],
        },
    )
    assert asked.status_code == 409, asked.text
    assert "hat-trick" in [item["key"] for item in asked.json()["error"]["awards"]["borders"]]
    assert borders(client)["hat-trick"]["unlocked"] is True
    # Moved to another day, they are still there.
    edit(START + timedelta(days=9), dict.fromkeys(THREE, 60))
    assert borders(client)["hat-trick"]["unlocked"] is True
    edit(START + timedelta(days=9), {"Sample Pulldown": 40})
    assert borders(client)["hat-trick"]["unlocked"] is False
    assert "first-pr" not in badges(client)


def test_sample_workouts_keep_no_record(client):
    earning = more_help(client)
    start_server()
    with SessionLocal() as db:
        db.get(TrainingWorkout, earning).is_sample = True
        db.commit()
    assert borders(client)["hat-trick"]["unlocked"] is False


def test_the_exercise_page_and_list_take_the_least_help_as_best(client):
    weigh_in(client, START, 80)
    lift = make(client, "Assisted Pull-up")
    workout(client, START, "Assisted Pull-up", [{"weight_kg": 30, "reps": 6}])
    day = START + timedelta(days=2)
    helped = [
        {"weight_kg": 40, "reps": 6},
        {"weight_kg": 20, "reps": 6},
        {"weight_kg": None, "reps": 6},
        {"weight_kg": 55, "reps": 6},
    ]
    workout(client, day, "Assisted Pull-up", helped)

    progress = client.get(f"/api/progress/{lift}").json()
    first, second = progress["points"]
    assert (first["best_weight_kg"], first["estimated_1rm"]) == (30, 60)
    # The body less the help, as the record's detail says it: (80 - 20) x (1 + 6 / 30).
    assert (second["best_weight_kg"], second["best_reps"]) == (20, 6)
    assert (second["estimated_1rm"], second["relative_strength"]) == (72, 0.75)
    assert progress["machine_points"][1]["best_weight_kg"] == 20
    assert progress["personal_best_weight_kg"] == 20
    assert progress["personal_best_estimated_1rm"] == 72
    (listed,) = client.get("/api/progress").json()
    assert (listed["latest_estimated_1rm"], listed["change_kg"]) == (72, 12)


def test_assisted_lifts_have_no_estimate_without_a_body_weight(client):
    lift = make(client, "Assisted Pull-up")
    workout(client, START, "Assisted Pull-up", [{"weight_kg": 30, "reps": 6}])
    (point,) = client.get(f"/api/progress/{lift}").json()["points"]
    assert (point["best_weight_kg"], point["estimated_1rm"]) == (30, 0)
    assert point["relative_strength"] is None


def test_only_a_logged_0_has_a_ratio_on_an_assisted_lift(client):
    """Both read as 0 kg; the apps tell no help from an empty weight by the ratio
    (`hasProgressValue` in frontend/src/progressChart.ts)."""
    lift = make(client, "Assisted Pull-up")
    days = [START + timedelta(days=days) for days in range(4)]
    empty, none = {"weight_kg": None, "reps": 6}, {"weight_kg": 0, "reps": 5}
    workout(client, days[0], "Assisted Pull-up", [none])
    weigh_in(client, days[1], 80)
    workout(client, days[1], "Assisted Pull-up", [empty])
    workout(client, days[2], "Assisted Pull-up", [empty, none])
    workout(client, days[3], "Assisted Pull-up", [empty, {"weight_kg": 20, "reps": 8}])
    points = client.get(f"/api/progress/{lift}").json()["points"]
    assert [
        (point["best_weight_kg"], point["best_reps"], point["relative_strength"])
        for point in points
    ] == [(0, 5, None), (0, 6, None), (0, 5, 1), (20, 8, 0.75)]


def test_a_warmup_or_missed_empty_set_is_still_no_record(client):
    weigh_in(client, START, 80)
    workout(client, START, "Pull-up", [{"weight_kg": None, "reps": 5}])
    workout(
        client,
        START + timedelta(days=1),
        "Pull-up",
        [
            {"weight_kg": None, "reps": 9, "set_type": "warmup"},
            {"weight_kg": None, "reps": 9, "failed": True, "target_reps": 10},
            {"weight_kg": None, "reps": 9, "set_type": "drop"},
        ],
    )
    assert record_values(client) == {}
