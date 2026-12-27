from __future__ import annotations

import importlib.util
import re
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select, text, update
from test_auth import named
from test_sharing import befriend, profile, share

from app import profile_borders
from app.database import SessionLocal
from app.models import TrainingWorkout, User
from app.profile_borders import (
    BORDERS,
    METRICS,
    RUN_RULES,
    Window,
    border_stats,
    counted_days,
    find_border,
    limited_borders,
    plates,
    run_details,
)

BENCH, SQUAT, DEADLIFT = "Barbell Bench Press", "Back Squat", "Deadlift"


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    """Most tests log months of history at once; the backdate allowance has its own test."""
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)
    return monkeypatch


def workout(
    test_client: TestClient,
    day: date | str,
    exercise: str = BENCH,
    sets: list[dict] | None = None,
    **fields,
) -> dict:
    response = test_client.post(
        "/api/workouts",
        json={
            "name": "Border session",
            "workout_date": str(day),
            "category": "push",
            "movements": [
                {
                    "exercise_id": named(test_client, exercise)["id"],
                    "sets": sets or [{"weight_kg": 40, "reps": 8}],
                }
            ],
            **fields,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def cardio(test_client: TestClient, day: date | str, minutes: int = 30, **fields) -> None:
    response = test_client.post(
        "/api/cardio",
        json={
            "session_date": str(day),
            "activity_type": "Run",
            "duration_minutes": minutes,
            **fields,
        },
    )
    assert response.status_code == 201, response.text


def weigh_in(test_client: TestClient, day: date | str, weight_kg: float = 80) -> None:
    response = test_client.post(
        "/api/body-measurements", json={"measurement_date": str(day), "weight_kg": weight_kg}
    )
    assert response.status_code == 200, response.text


def set_sex(test_client: TestClient, sex: str):
    return test_client.patch("/api/profile", json={"sex": sex})


def borders(test_client: TestClient) -> dict[str, dict]:
    response = test_client.get("/api/profile/borders")
    assert response.status_code == 200, response.text
    return {item["key"]: item for item in response.json()["borders"]}


def wear(test_client: TestClient, key: str | None):
    return test_client.put("/api/profile/border", json={"border": key})


def stats(test_client: TestClient, today: date | None = None) -> dict[str, float]:
    with SessionLocal() as db:
        return border_stats(db, db.get(User, test_client.user["id"]), today).values


def test_every_border_has_one_key_and_a_known_metric():
    assert len({border.key for border in BORDERS}) == len(BORDERS)
    assert all(border.metric in METRICS for border in BORDERS)
    by_sex = {border.family or border.key for border in BORDERS if isinstance(border.target, tuple)}
    assert by_sex == {
        "bench",
        "squat",
        "deadlift",
        "press",
        "pound-for-pound",
        "bodyweight",
        "pace-5k",
    }


RARITY_ORDER = ["common", "rare", "epic", "legendary", "mythic"]


def test_each_family_climbs_in_target_and_rarity_from_tier_one():
    families: dict[str, list] = {}
    for border in BORDERS:
        if border.family:
            families.setdefault(border.family, []).append(border)
    assert len(families) == 17
    for family, tiers in families.items():
        assert [border.tier for border in tiers] == list(range(1, len(tiers) + 1)), family
        # One measure per family, with four exceptions: the Iron tiers count weeks of four
        # training days, then of five, the climbs and the logged days count over longer
        # windows, and the seasons count a year of months in a row, then all there are.
        metrics = list(dict.fromkeys(border.metric for border in tiers))
        assert len(metrics) == {"iron": 2, "climb": 2, "streak": 3, "seasons": 2}.get(family, 1), (
            family
        )
        for metric in metrics:
            same = [border for border in tiers if border.metric == metric]
            for lower, higher in zip(same, same[1:], strict=False):
                for sex in ("male", "female"):
                    easier, harder = lower.target_for(sex), higher.target_for(sex)
                    # A faster time is the harder target.
                    if METRICS[metric].time:
                        easier, harder = harder, easier
                    assert easier < harder, family
        ranks = [RARITY_ORDER.index(border.rarity) for border in tiers]
        assert ranks == sorted(ranks) and ranks[-1] > ranks[0], family


def test_only_ability_reaches_mythic_and_effort_alone_stays_below_it():
    mythic = {border.family for border in BORDERS if border.rarity == "mythic"}
    # Strength, and speed over 5 km.
    assert mythic == {"bench", "squat", "deadlift", "press", "bodyweight", "pace-5k"}
    for family in mythic:
        tiers = [border for border in BORDERS if border.family == family]
        assert [border.rarity for border in tiers] == [
            "common",
            "rare",
            "epic",
            "legendary",
            "mythic",
        ]
    # A big week of cardio is effort anyone can add, so it looks no rarer than epic.
    assert find_border("cardiomaniac-3").rarity == "epic"
    # Years of effort reach legendary at most.
    for key in (
        "thousand-hours",
        "long-haul-4",
        "seven-summits",
        "iron-legion",
        "living-legend",
        "iron-lady",
        "twenty-seasons",
    ):
        assert find_border(key).rarity == "legendary", key


def test_plates_count_twenty_kilo_plates_a_side_on_a_twenty_kilo_bar():
    assert [plates(weight) for weight in (60, 100, 140, 180, 220)] == [1, 2, 3, 4, 5]
    assert plates(20) is None and plates(40) is None and plates(80) is None


def test_a_run_counts_each_monday_once_and_goes_on_after_two_missed():
    day = date(2026, 3, 2)
    rule = RUN_RULES["monday_streak"]

    def best(*weeks: int) -> int:
        days = [day + timedelta(weeks=week) for week in weeks]
        # A Tuesday is no Monday, and a day trained twice is one day.
        counted = counted_days([*days, *days, day + timedelta(days=1)], rule, lambda one: one)
        through = day + timedelta(weeks=60)
        return run_details(list(counted), rule, through, lambda one: one).best

    assert best() == 0
    assert best(0, 0, 1, 3) == 3
    assert best(0, 1, 4) == 3
    assert best(0, 1, 5) == 2


def test_a_new_account_has_no_progress_because_sample_workouts_never_count(client):
    with SessionLocal() as db:
        db.execute(update(TrainingWorkout).values(is_sample=True))
        db.commit()
    workout(client, "2026-01-05")
    with SessionLocal() as db:
        db.execute(update(TrainingWorkout).values(is_sample=True))
        db.commit()

    listed = borders(client)
    assert len([item for item in listed.values() if not item["kind"]]) == len(BORDERS)
    assert not any(item["unlocked"] for item in listed.values())
    assert listed["first-steps"]["progress"] == {"current": 0, "target": 5, "unit": "workouts"}
    assert listed["first-steps"]["requirement"] == "Log 5 workouts"
    assert listed["first-steps"]["group"] == "Consistency"
    assert listed["everest"]["rarity"] == "epic"


def test_a_border_is_worn_only_once_it_is_earned(client):
    assert wear(client, "first-steps").status_code == 403
    assert wear(client, "first-steps").json()["error"]["code"] == "border_locked"
    assert wear(client, "no-such-border").status_code == 404

    for offset in range(5):
        workout(client, date(2026, 1, 5) + timedelta(days=offset * 2))
    assert borders(client)["first-steps"]["unlocked"] is True
    assert borders(client)["centurion"]["progress"]["current"] == 5

    worn = wear(client, "first-steps")
    assert worn.status_code == 200, worn.text
    assert worn.json()["profile_border"] == "first-steps"
    assert worn.json()["profile_border_name"] == "First Steps"
    assert client.get("/api/auth/me").json()["profile_border"] == "first-steps"
    assert client.get("/api/profile/borders").json()["selected"] == "first-steps"

    assert wear(client, "centurion").status_code == 403
    assert client.get("/api/auth/me").json()["profile_border"] == "first-steps"
    assert wear(client, None).json()["profile_border"] is None


def test_strength_borders_use_the_standard_for_the_accounts_sex(client, other_client):
    for lifter in (client, other_client):
        workout(lifter, "2026-01-05", BENCH, [{"weight_kg": 25, "reps": 3}])

    waiting = borders(client)["bench-club-1"]
    assert waiting["needs_sex"] is True and waiting["progress"] is None
    assert waiting["requirement"] == "Bench press 40 kg (men) or 20 kg (women)"
    assert waiting["unlocked"] is False
    assert (waiting["family"], waiting["tier"]) == ("bench", 1)
    assert wear(client, "bench-club-1").status_code == 403

    assert set_sex(client, "female").status_code == 200
    assert set_sex(other_client, "male").status_code == 200
    hers, his = borders(client), borders(other_client)
    # Her first tier is the empty bar.
    assert hers["bench-club-1"]["requirement"] == "Bench press 20 kg"
    assert hers["bench-club-1"]["unlocked"] is True
    assert hers["bench-club-1"]["progress"] == {"current": 25, "target": 20, "unit": "kg"}
    assert hers["bench-club-2"]["requirement"] == "Bench press 30 kg"
    assert hers["bench-club-2"]["unlocked"] is False
    assert his["bench-club-1"]["requirement"] == "Bench press 40 kg"
    assert his["bench-club-1"]["unlocked"] is False
    assert his["bench-club-1"]["progress"] == {"current": 25, "target": 40, "unit": "kg"}
    assert his["bench-club-2"]["requirement"] == "Bench press 60 kg · 1 plate"
    assert wear(client, "bench-club-1").status_code == 200
    assert wear(client, "bench-club-2").status_code == 403
    assert wear(other_client, "bench-club-1").status_code == 403


def test_strength_borders_read_working_sets_of_the_barbell_lifts(client):
    set_sex(client, "male")
    weigh_in(client, "2026-01-01", 80)
    workout(
        client,
        "2026-01-05",
        BENCH,
        [
            {"weight_kg": 120, "reps": 5, "set_type": "warmup"},
            {"weight_kg": 110, "reps": 0, "failed": True},
            {"weight_kg": 84, "reps": 5},
        ],
    )
    workout(client, "2026-01-06", "Dumbbell Bench Press", [{"weight_kg": 150, "reps": 1}])
    workout(client, "2026-01-07", SQUAT, [{"weight_kg": 140, "reps": 1}])
    workout(client, "2026-01-08", DEADLIFT, [{"weight_kg": 180, "reps": 2}])

    numbers = stats(client)
    assert numbers["bench_kg"] == 84
    assert numbers["squat_kg"] == 140
    assert numbers["deadlift_kg"] == 180
    # 84 x 5, 150 x 1, 140 x 1 and 180 x 2: warm-ups and failed sets add nothing.
    assert numbers["tonnes"] == (420 + 150 + 140 + 360) / 1000

    listed = borders(client)
    earned = {key for key, item in listed.items() if item["unlocked"]}
    # Men: bench 40 / 60 / 100, squat 60 / 100 / 140 / 180, deadlift 100 / 140 / 180 / 220.
    assert {"bench-club-1", "bench-club-2", "squat-club-3", "deadlift-club-3"} <= earned
    assert not earned & {"bench-club-3", "squat-club-4", "deadlift-club-4"}
    # The barbell lifts say nothing about bodyweight strength.
    assert not any(key.startswith("gravity-defier") for key in earned)
    assert listed["deadlift-club-4"]["requirement"] == "Deadlift 220 kg · 5 plates"
    assert listed["bench-club-4"]["requirement"] == "Bench press 130 kg"
    assert listed["bench-club-5"]["requirement"] == "Bench press 160 kg"
    assert listed["bench-club-5"]["rarity"] == "mythic"


def test_weight_targets_are_shown_in_the_accounts_unit(client):
    set_sex(client, "male")
    saved = client.put(
        "/api/training-preferences",
        json={"preferred_weight_unit": "lb", "week_start": "monday", "zone2_goal_minutes": 150},
    )
    assert saved.status_code == 200, saved.text
    workout(client, "2026-01-05", BENCH, [{"weight_kg": 100, "reps": 1}])

    bench = borders(client)["bench-club-3"]
    # 100 kg is 220.46 lb: shown as 220.5, so lifting what it shows earns it.
    assert bench["requirement"] == "Bench press 220.5 lb · 2 plates"
    assert bench["progress"] == {"current": 220.4, "target": 220.5, "unit": "lb"}
    assert bench["unlocked"] is True


def test_logged_days_join_workouts_cardio_and_weigh_ins(client):
    start = date(2026, 2, 2)
    workout(client, start)
    cardio(client, start + timedelta(days=1))
    for offset in range(2, 6):
        weigh_in(client, start + timedelta(days=offset))
    assert stats(client)["logged_21_days"] == 6
    assert not borders(client)["seven-straight"]["unlocked"]

    cardio(client, start + timedelta(days=6))
    assert borders(client)["seven-straight"]["unlocked"]
    # The last of the 21 days counts, and later, quieter weeks do not lower the best ones.
    workout(client, start + timedelta(days=20))
    assert stats(client)["logged_21_days"] == 8
    workout(client, start + timedelta(days=28))
    numbers = stats(client)
    assert numbers["logged_21_days"] == 8
    assert numbers["logged_90_days"] == numbers["logged_200_days"] == 9


def test_schedule_borders_count_mondays_weeks_months_and_start_times(client):
    monday = date(2025, 1, 6)
    # Five days in the first two weeks and four in the third.
    for week, days in enumerate(((0, 1, 2, 3, 4), (0, 1, 2, 3, 4), (0, 1, 2, 4))):
        for offset in days:
            workout(client, monday + timedelta(weeks=week, days=offset))
    # The fourth week has a Monday session only, too few for the four-a-week run.
    workout(client, monday + timedelta(weeks=3), start_time="06:10", end_time="07:00")
    workout(client, monday + timedelta(weeks=5), start_time="21:30", end_time="22:15")
    workout(client, monday + timedelta(weeks=5, days=1), start_time="00:20", end_time="01:00")
    workout(client, date(2025, 6, 10), start_time="12:00", end_time="13:00")

    numbers = stats(client)
    # The fifth week's Monday is missed, which the run allows.
    assert numbers["monday_streak"] == 5
    assert numbers["week_streak"] == 3
    assert numbers["legion_weeks"] == 2
    assert numbers["early_starts"] == 1
    assert numbers["late_starts"] == 2
    # Only January has four or more training days.
    assert numbers["months_trained"] == 1
    assert numbers["workouts"] == 18
    assert numbers["training_hours"] == (50 + 45 + 40 + 60) / 60
    hours = [
        find_border(key) for key in ("on-the-clock", "hundred-hours", "clockwork", "thousand-hours")
    ]
    assert [(border.family, border.tier, border.target) for border in hours] == [
        ("hours", 1, 25),
        ("hours", 2, 100),
        ("hours", 3, 300),
        ("hours", 4, 1000),
    ]
    assert find_border("time-under-tension") is None
    listed = borders(client)
    assert listed["clockwork"]["requirement"] == "Log 300 training hours"
    assert listed["thousand-hours"]["requirement"] == "Log 1,000 training hours"
    assert listed["record-breaker-3"]["requirement"] == (
        "Set 600 strength PRs, counting one per exercise a workout"
    )
    assert listed["record-breaker-4"]["progress"]["target"] == 1000
    assert [listed[f"record-breaker-{tier}"]["rarity"] for tier in (1, 2, 3, 4)] == [
        "common",
        "rare",
        "epic",
        "legendary",
    ]
    assert listed["thousand-hours"]["progress"] == {
        "current": round(numbers["training_hours"], 1),
        "target": 1000,
        "unit": "hours",
    }


def test_cardio_borders_take_the_best_week_and_month(client):
    monday = date(2025, 3, 3)
    for offset in (0, 2, 4):
        workout(client, monday + timedelta(days=offset))
        cardio(client, monday + timedelta(days=offset), 120, distance_km=12)
    cardio(client, monday + timedelta(days=7), 60, distance_km=10, elevation_gain_m=250)
    cardio(client, date(2025, 4, 20), 45, distance_km=5, incline_percent=10)
    # Distance and climbing count on foot, so a long, hilly ride adds nothing to them.
    cardio(
        client,
        monday + timedelta(days=9),
        90,
        activity_type="Cycling",
        distance_km=40,
        elevation_gain_m=600,
    )

    numbers = stats(client)
    assert numbers["cardio_week_minutes"] == 360
    assert numbers["cardio_month_km"] == 46
    assert numbers["on_foot_km"] == 36 + 10 + 5
    assert numbers["hybrid_weeks"] == 1
    # 250 m logged, plus the climb estimated from 5 km at a 10% incline.
    assert numbers["climb_45_m"] == numbers["climb_180_m"] == 250 + 498

    listed = borders(client)
    assert listed["cardiomaniac-1"]["unlocked"] and listed["cardiomaniac-2"]["unlocked"]
    assert not listed["cardiomaniac-3"]["unlocked"]
    assert listed["cardiomaniac-3"]["progress"] == {"current": 360, "target": 720, "unit": "min"}
    assert listed["marathon-month"]["unlocked"]
    assert listed["marathon-month"]["family"] is None and listed["marathon-month"]["tier"] is None
    assert listed["marathon-month"]["requirement"] == "Run or walk 42.2 km in one calendar month"
    assert listed["marathon-month"]["rarity"] == "common"
    assert listed["hybrid"]["progress"] == {"current": 1, "target": 20, "unit": "weeks"}
    assert listed["hybrid"]["requirement"] == (
        "Lift on 3 days and do 150 minutes of cardio in the same week, 20 times"
    )
    assert listed["everest"]["progress"] == {"current": 748, "target": 8849, "unit": "m"}
    assert listed["everest"]["requirement"] == "Climb 8,849 m on foot within 45 days"
    assert (listed["seven-summits"]["family"], listed["seven-summits"]["tier"]) == ("climb", 2)
    assert listed["long-haul-1"]["progress"] == {"current": 51, "target": 100, "unit": "km"}


def test_record_borders_count_one_pr_per_exercise_a_workout(client):
    workout(client, "2026-01-05", BENCH, [{"weight_kg": 60, "reps": 5}])
    workout(client, "2026-01-07", SQUAT, [{"weight_kg": 80, "reps": 5}])
    assert stats(client)["records"] == 0

    both = client.post(
        "/api/workouts",
        json={
            "name": "PR day",
            "workout_date": "2026-01-12",
            "category": "full_body",
            "movements": [
                {
                    "exercise_id": named(client, BENCH)["id"],
                    "sets": [{"weight_kg": 60, "reps": 6}, {"weight_kg": 65, "reps": 3}],
                },
                {
                    "exercise_id": named(client, SQUAT)["id"],
                    "sets": [{"weight_kg": 90, "reps": 3}],
                },
            ],
        },
    )
    assert both.status_code == 201, both.text
    # Bench beats its best twice in the workout but counts once, as squat does.
    numbers = stats(client)
    assert numbers["records"] == 2
    assert numbers["records_in_workout"] == 2
    assert not borders(client)["hat-trick"]["unlocked"]

    workout(client, "2026-01-14", DEADLIFT, [{"weight_kg": 100, "reps": 5}])
    third = client.post(
        "/api/workouts",
        json={
            "name": "Three PRs",
            "workout_date": "2026-01-21",
            "category": "full_body",
            "movements": [
                {"exercise_id": named(client, name)["id"], "sets": [sets]}
                for name, sets in (
                    (BENCH, {"weight_kg": 67.5, "reps": 3}),
                    (SQUAT, {"weight_kg": 92.5, "reps": 3}),
                    (DEADLIFT, {"weight_kg": 110, "reps": 5}),
                )
            ],
        },
    )
    assert third.status_code == 201, third.text
    assert stats(client)["records_in_workout"] == 3
    listed = borders(client)
    assert listed["hat-trick"]["unlocked"]
    assert (
        listed["hat-trick"]["requirement"]
        == "Set strength PRs on 3 different exercises in one workout"
    )


def test_record_borders_count_the_apps_strength_prs(client, other_client):
    # With no body weight known, a PR is a better estimated 1RM: more reps count, a lighter
    # set that estimates lower does not.
    workout(client, "2026-01-05", sets=[{"weight_kg": 60, "reps": 5}])
    workout(client, "2026-01-07", sets=[{"weight_kg": 60, "reps": 6}])
    workout(client, "2026-01-09", sets=[{"weight_kg": 50, "reps": 5}])
    assert stats(client)["records"] == 1

    # With a weigh-in, a PR is a better estimated 1RM for that body weight, and counts the same.
    weigh_in(other_client, "2026-01-01", 80)
    workout(other_client, "2026-01-05", sets=[{"weight_kg": 60, "reps": 5}])
    workout(other_client, "2026-01-07", sets=[{"weight_kg": 62.5, "reps": 5}])
    assert stats(other_client)["records"] == 1


def test_future_workouts_do_not_count_yet(client):
    workout(client, "2026-01-05")
    workout(client, "2026-01-09")
    assert stats(client, date(2026, 1, 6))["workouts"] == 1
    assert stats(client, date(2026, 1, 9))["workouts"] == 2


def test_friends_see_the_worn_border_and_sex(client, other_client):
    share(client)
    share(other_client)
    befriend(other_client, client)
    for offset in range(5):
        workout(client, date(2026, 1, 5) + timedelta(days=offset))
    set_sex(client, "female")
    assert wear(client, "first-steps").status_code == 200

    seen = profile(other_client, client).json()
    assert seen["profile_border"] == "first-steps"
    assert seen["profile_border_name"] == "First Steps"
    assert seen["profile_border_requirement"] == "Log 5 workouts"
    assert seen["sex"] == "female"

    # A strength border reads at the wearer's standard, in the viewer's unit.
    assert wear(client, "bench-club-2").status_code == 200
    assert profile(other_client, client).json()["profile_border_requirement"] == (
        "Bench press 30 kg"
    )
    saved = other_client.put(
        "/api/training-preferences",
        json={"preferred_weight_unit": "lb", "week_start": "monday", "zone2_goal_minutes": 150},
    )
    assert saved.status_code == 200, saved.text
    assert profile(other_client, client).json()["profile_border_requirement"] == (
        "Bench press 66.2 lb"
    )
    assert wear(client, "first-steps").status_code == 200

    friends = other_client.get("/api/sharing/friends").json()["friends"]
    assert [friend["profile_border"] for friend in friends] == ["first-steps"]
    feed = other_client.get("/api/sharing/feed").json()
    assert feed["items"][0]["friend"]["profile_border"] == "first-steps"

    # A border the app no longer knows is not sent to anyone.
    with SessionLocal() as db:
        db.execute(update(User).where(User.id == client.user["id"]).values(profile_border="gone"))
        db.commit()
    assert profile(other_client, client).json()["profile_border"] is None
    assert client.get("/api/auth/me").json()["profile_border"] is None


def test_profile_borders_migration_adds_and_removes_the_border_column():
    path = Path(__file__).resolve().parents[1] / "migrations/versions/0070_profile_borders.py"
    spec = importlib.util.spec_from_file_location("profile_borders_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    assert migration.down_revision == "0069_merge_0068_heads"
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("PRAGMA foreign_keys=ON"))
        connection.execute(text("CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT)"))
        connection.execute(text("INSERT INTO users VALUES ('owner', 'owner')"))
        connection.execute(text("CREATE TABLE child (user_id TEXT REFERENCES users(id))"))
        connection.execute(text("INSERT INTO child VALUES ('owner')"))
        migration.op = Operations(MigrationContext.configure(connection))
        migration.upgrade()
        assert connection.execute(
            text("SELECT username, profile_border FROM users WHERE id='owner'")
        ).one() == ("owner", None)
        assert connection.execute(text("PRAGMA foreign_key_check")).all() == []
        migration.downgrade()
        columns = {column["name"] for column in inspect(connection).get_columns("users")}
        assert columns == {"id", "username"}
        assert connection.scalar(text("SELECT COUNT(*) FROM child")) == 1


def test_every_border_has_artwork_in_the_app_at_its_rarity():
    shapes = Path(__file__).resolve().parents[2] / "frontend/src/profileBorderShapes.tsx"
    source = shapes.read_text(encoding="utf-8")
    table = source[source.index("const SPECS: Record<string, Spec> = {") :]
    table = table[: table.index("\n};")]
    drawn = dict(re.findall(r"^  '?([a-z0-9-]+)'?: \{\s*grade: (\d)", table, re.M))
    assert set(drawn) == {border.key for border in BORDERS}
    for border in BORDERS:
        assert int(drawn[border.key]) == RARITY_ORDER.index(border.rarity) + 1, border.key


def test_events_open_yearly_and_show_a_month_ahead():
    keys = lambda today: [border.key for border in limited_borders(today)]  # noqa: E731
    # Christmas 2026 is the first event; it shows from 1 November.
    assert keys(date(2026, 10, 31)) == []
    assert keys(date(2026, 11, 19)) == ["christmas-2026"]
    christmas = find_border("christmas-2027", date(2027, 11, 15))
    assert christmas.name == "Christmas 2027"
    assert christmas.window == Window("event", date(2027, 12, 1), date(2027, 12, 31))
    assert find_border("christmas-2027", date(2027, 10, 1)) is None
    # Summer is no longer an event.
    assert find_border("summer-2026", date(2026, 12, 15)) is None
    assert find_border("halloween-2026", date(2026, 11, 19)) is None
    assert find_border("new-year-2027", date(2027, 1, 5)).window.describe() == "in January 2027"
    assert find_border("nonsense-2027", date(2027, 1, 5)) is None


STRONG_HEADER = (
    "Date Lifted,Exercise,Weight (kg),Weight (lb),Reps,Bodyweight (kg),"
    "Bodyweight (lb),Percentile (%),Warmup\n"
)


def import_csv(test_client: TestClient, rows: str) -> list[dict]:
    """Import Strong-style rows; returns the account's workouts."""
    imported = test_client.post(
        "/api/workouts/import",
        files={"file": ("strong.csv", (STRONG_HEADER + rows).encode(), "text/csv")},
    )
    assert imported.status_code == 201, imported.text
    return test_client.get("/api/workouts").json()


def test_csv_imports_count_for_lift_standards_only(client):
    set_sex(client, "male")
    start = date.today() - timedelta(days=12)
    rows = "".join(
        f"{(start + timedelta(days=day)).isoformat()},{lift},{150 + day},,5,80,,,FALSE\n"
        for day in range(10)
        for lift in (BENCH, "Pull-up")
    )
    assert len(import_csv(client, rows)) == 10

    with SessionLocal() as db:
        imported_stats = border_stats(db, db.get(User, client.user["id"]))
    # Ten imported days of heavy benching, weighted pull-ups and weigh-ins: the lifts count for
    # the lift standards, and nothing else does.
    assert imported_stats.activity == []
    numbers = imported_stats.values
    assert numbers["bench_kg"] == 159 and numbers["bodyweight_reps"] == 5
    for metric in ("workouts", "logged_21_days", "records", "tonnes", "training_hours"):
        assert numbers[metric] == 0, metric
    listed = borders(client)
    assert {key for key, item in listed.items() if item["unlocked"]} == {
        "bench-club-1",
        "bench-club-2",
        "bench-club-3",
        "bench-club-4",
        "gravity-defier-1",
    }
    # Dated to the imported day that reached it, and linked to that workout.
    assert listed["bench-club-4"]["unlocked_on"] == str(start)
    assert listed["bench-club-4"]["unlocked_workout_id"] is not None

    # A workout logged in Relay counts for everything as usual.
    workout(client, date.today(), BENCH, [{"weight_kg": 60, "reps": 5}])
    numbers = stats(client)
    assert numbers["workouts"] == 1 and numbers["bench_kg"] == 159
    assert numbers["tonnes"] == 0.3
    listed = borders(client)
    assert listed["first-steps"]["progress"] == {"current": 1, "target": 5, "unit": "workouts"}


def test_an_imported_lift_unlocks_its_border_on_its_own_day(client):
    set_sex(client, "male")
    day = date.today() - timedelta(days=40)
    rows = f"{day.isoformat()},{DEADLIFT},230,,1,90,,,FALSE\n"
    imported = import_csv(client, rows)
    listed = borders(client)
    club = listed["deadlift-club-4"]
    assert club["unlocked"] and club["unlocked_on"] == str(day)
    assert club["unlocked_workout_id"] == imported[0]["id"]
    assert not listed["deadlift-club-5"]["unlocked"]
    assert not listed["first-steps"]["unlocked"]
    assert listed["first-steps"]["progress"]["current"] == 0


def test_a_lift_beyond_the_backdated_allowance_still_counts_for_its_standard(
    client, backdates_allowed
):
    backdates_allowed.setattr(profile_borders, "BACKDATES_PER_WEEK", 0)
    set_sex(client, "male")
    day = date.today() - timedelta(days=10)
    late = workout(client, day, DEADLIFT, [{"weight_kg": 230, "reps": 1}])
    numbers = stats(client)
    assert numbers["workouts"] == 0 and numbers["tonnes"] == 0
    assert numbers["deadlift_kg"] == 230
    listed = borders(client)
    assert listed["deadlift-club-4"]["unlocked_on"] == str(day)
    assert listed["deadlift-club-4"]["unlocked_workout_id"] == late["id"]
    assert not listed["first-steps"]["unlocked"]


def test_imported_squat_and_deadlift_count_towards_pound_for_pound(client):
    set_sex(client, "male")
    day = date.today() - timedelta(days=3)
    rows = "".join(
        f"{day.isoformat()},{lift},{weight},,1,70,,,FALSE\n"
        for lift, weight in ((BENCH, 80), (SQUAT, 100), (DEADLIFT, 120))
    )
    import_csv(client, rows)
    # 300 kg at 70 kg of body weight, recorded on the imported sets.
    assert round(stats(client)["total_ratio"], 2) == 4.29
    assert borders(client)["pound-for-pound-1"]["unlocked_on"] == str(day)


def test_an_imported_body_weight_never_lowers_a_logged_days_pound_for_pound(client):
    set_sex(client, "male")
    day = date.today() - timedelta(days=3)
    weigh_in(client, day, 75)
    for lift, weight in ((BENCH, 80), (SQUAT, 100), (DEADLIFT, 120)):
        workout(client, day, lift, [{"weight_kg": weight, "reps": 1}])
    assert round(stats(client)["total_ratio"], 2) == 4.0
    assert borders(client)["pound-for-pound-1"]["unlocked"]

    # A set imported on the same day at a heavier recorded body weight: the day keeps the body
    # weight it was earned at, so the border stays earned.
    import_csv(client, f"{day.isoformat()},{BENCH},40,,5,85,,,FALSE\n")
    assert round(stats(client)["total_ratio"], 2) == 4.0
    assert borders(client)["pound-for-pound-1"]["unlocked"]


def test_imported_workout_durations_count_towards_training_hours_borders(client):
    from test_workout_app_import import STRONG, csv_file, strong_row, upload

    start = date.today() - timedelta(days=20)
    rows = [
        strong_row(
            Date=f"{(start + timedelta(days=day)).isoformat()} 08:30:00",
            **{"Workout Name": f"Session {day}", "Duration": "2h 0m"},
        )
        for day in range(12)
    ]
    crossing_day = start + timedelta(days=12)
    rows.append(
        strong_row(
            Date=f"{crossing_day.isoformat()} 08:30:00",
            **{"Workout Name": "Session 12", "Duration": "1h 0m"},
        )
    )
    response = upload(client, csv_file(STRONG, *rows), "strong")
    assert response.status_code == 201, response.text

    numbers = stats(client)
    assert numbers["training_hours"] == 25.0
    assert numbers["workouts"] == 0
    assert numbers["tonnes"] == 0

    listed = borders(client)
    on_the_clock = listed["on-the-clock"]
    assert on_the_clock["unlocked"]
    assert on_the_clock["unlocked_on"] == str(crossing_day)
    crossing_workout = next(
        item
        for item in client.get("/api/workouts").json()
        if item["workout_date"] == str(crossing_day)
    )
    assert on_the_clock["unlocked_workout_id"] == crossing_workout["id"]
    assert not listed["hundred-hours"]["unlocked"]
    assert not listed["first-steps"]["unlocked"]


def test_backdated_workout_durations_beyond_allowance_count_towards_training_hours(
    client, backdates_allowed
):
    backdates_allowed.setattr(profile_borders, "BACKDATES_PER_WEEK", 0)
    start = date.today() - timedelta(days=20)
    for offset in range(12):
        workout(client, start + timedelta(days=offset), BENCH, duration_minutes=120)
    crossing_day = start + timedelta(days=12)
    crossing = workout(client, crossing_day, BENCH, duration_minutes=60)

    numbers = stats(client)
    assert numbers["workouts"] == 0 and numbers["tonnes"] == 0
    assert numbers["training_hours"] == 25.0
    listed = borders(client)
    assert listed["on-the-clock"]["unlocked_on"] == str(crossing_day)
    assert listed["on-the-clock"]["unlocked_workout_id"] == crossing["id"]


def test_existing_hours_border_holder_keeps_original_unlock_date_when_imports_added(client):
    from test_workout_app_import import STRONG, csv_file, strong_row, upload

    today = date.today()
    for offset in range(13):
        workout(client, today - timedelta(days=12 - offset), BENCH, duration_minutes=120)
    assert borders(client)["on-the-clock"]["unlocked_on"] == str(today)
    assert wear(client, "on-the-clock").status_code == 200

    # Import older timed sessions: training_hours rises, while the worn border keeps its
    # original stored unlock date.
    earlier = today - timedelta(days=60)
    rows = [
        strong_row(
            Date=f"{(earlier + timedelta(days=day)).isoformat()} 08:30:00",
            **{"Workout Name": f"Old {day}", "Duration": "2h 0m"},
        )
        for day in range(15)
    ]
    assert upload(client, csv_file(STRONG, *rows), "strong").status_code == 201

    assert stats(client)["training_hours"] == 56.0
    payload = client.get("/api/profile/borders").json()
    assert payload["selected"] == "on-the-clock"
    by_key = {item["key"]: item for item in payload["borders"]}
    assert by_key["on-the-clock"]["unlocked"]
    assert by_key["on-the-clock"]["unlocked_on"] == str(today)


def test_only_two_backdated_entries_a_week_count(client, backdates_allowed):
    backdates_allowed.setattr(profile_borders, "BACKDATES_PER_WEEK", 2)
    today = date.today()
    # Saved today: yesterday and two days ago are on time; anything older is backdated.
    for days_ago in (1, 2, 10, 11, 12, 13):
        workout(client, today - timedelta(days=days_ago), BENCH, [{"weight_kg": 50, "reps": 5}])
    weigh_in(client, today - timedelta(days=20))
    numbers = stats(client)
    # Two on time plus the first two backdated workouts; the rest, and the weigh-in, wait.
    assert numbers["workouts"] == 4
    assert numbers["logged_21_days"] == 4

    # The allowance is per week the entries were saved in: a week later, two more count.
    with SessionLocal() as db:
        late = db.scalars(
            select(TrainingWorkout)
            .where(TrainingWorkout.workout_date < today - timedelta(days=11))
            .order_by(TrainingWorkout.workout_date)
        ).all()
        for item in late:
            item.created_at = datetime.combine(today, datetime.min.time()) + timedelta(days=7)
        db.commit()
    assert stats(client, today + timedelta(days=8))["workouts"] == 6

    # Editing an on-time workout to an old date makes it backdated too.
    with SessionLocal() as db:
        recent = db.scalar(
            select(TrainingWorkout).where(TrainingWorkout.workout_date == today - timedelta(days=1))
        )
        recent.workout_date = today - timedelta(days=40)
        db.commit()
    # It now takes one of this week's two places, so one fewer workout counts.
    assert stats(client)["workouts"] == 5


def test_log_borders_start_their_families_and_hours_climb_from_common(client):
    listed = borders(client)
    families = {
        "workouts": [
            "first-steps",
            "regular",
            "centurion",
            "veteran",
            "old-guard",
            "living-legend",
        ],
        "streak": ["seven-straight", "locked-in", "hundred-days"],
        "hours": ["on-the-clock", "hundred-hours", "clockwork", "thousand-hours"],
    }
    for family, keys in families.items():
        assert [(listed[key]["family"], listed[key]["tier"]) for key in keys] == [
            (family, tier) for tier in range(1, len(keys) + 1)
        ]
    assert [listed[key]["rarity"] for key in families["hours"]] == [
        "common",
        "rare",
        "epic",
        "legendary",
    ]
    # A hundred workouts is rare, like a hundred hours; the epic takes 250 and the legendary 1,000.
    assert [
        (listed[key]["rarity"], listed[key]["progress"]["target"]) for key in families["workouts"]
    ] == [
        ("common", 5),
        ("rare", 50),
        ("rare", 100),
        ("epic", 250),
        ("epic", 500),
        ("legendary", 1000),
    ]


def routine(test_client: TestClient, day: date, exercises: list[str]) -> None:
    response = test_client.post(
        "/api/workouts",
        json={
            "name": "Border session",
            "workout_date": str(day),
            "category": "full_body",
            "movements": [
                {
                    "exercise_id": named(test_client, name)["id"],
                    "sets": [{"weight_kg": 40, "reps": 8}],
                }
                for name in exercises
            ],
        },
    )
    assert response.status_code == 201, response.text


def test_the_specialist_counts_the_same_exercises_in_any_order(client):
    first = date(2026, 1, 5)
    for week in range(3):
        routine(client, first + timedelta(weeks=week), [BENCH, SQUAT, DEADLIFT])
    # The same exercises in another order are the same workout.
    routine(client, first + timedelta(days=2), [SQUAT, BENCH, DEADLIFT])
    # Two exercises are too few, and a fourth makes another workout.
    routine(client, first + timedelta(days=3), [BENCH, SQUAT])
    routine(client, first + timedelta(days=4), [BENCH, SQUAT, DEADLIFT, "Overhead Press"])

    assert stats(client)["same_workout"] == 4
    specialist = borders(client)["specialist"]
    assert specialist["requirement"] == (
        "Log 25 workouts with the same three or more exercises, in any order"
    )
    assert specialist["progress"] == {"current": 4, "target": 25, "unit": "workouts"}


def test_old_rival_beats_a_best_that_stood_for_ninety_days(client):
    start = date(2026, 1, 5)
    workout(client, start, sets=[{"weight_kg": 60, "reps": 5}])
    # Beaten 89 days later: the best had not stood long enough.
    workout(client, start + timedelta(days=89), sets=[{"weight_kg": 62.5, "reps": 5}])
    assert stats(client)["old_rivals"] == 0
    assert not borders(client)["old-rival"]["unlocked"]

    # That PR then stands for 90 days before it falls.
    workout(client, start + timedelta(days=179), sets=[{"weight_kg": 65, "reps": 5}])
    # A lift's first PR is measured from the day it was first logged.
    workout(client, start, SQUAT, [{"weight_kg": 80, "reps": 5}])
    workout(client, start + timedelta(days=100), SQUAT, [{"weight_kg": 85, "reps": 5}])
    assert stats(client)["old_rivals"] == 2
    rival = borders(client)["old-rival"]
    assert rival["unlocked"]
    assert rival["requirement"] == "Beat a strength PR that had stood for 90 days or more"


def test_a_run_of_months_crosses_new_year_and_goes_on_after_two_missed():
    rule = RUN_RULES["months_trained"]

    def best(*months: tuple[int, int]) -> int:
        days = [date(year, month, 1 + day) for year, month in months for day in range(4)]
        counted = counted_days(days, rule, lambda one: one)
        return run_details(list(counted), rule, date(2028, 1, 1), lambda one: one).best

    assert best((2025, 11), (2025, 12), (2026, 1), (2026, 3)) == 4
    assert best((2025, 11), (2025, 12), (2026, 3)) == 3
    assert best((2025, 11), (2025, 12), (2026, 4)) == 2
    assert best() == 0


def test_four_seasons_counts_months_of_four_training_days(client):
    for month_start in (date(2025, 11, 3), date(2025, 12, 1), date(2026, 1, 5)):
        for offset in (0, 2, 4, 7):
            workout(client, month_start + timedelta(days=offset))
    # Three days in February are too few to count.
    for offset in (0, 2, 4):
        workout(client, date(2026, 2, 2) + timedelta(days=offset))
    numbers = stats(client)
    assert numbers["months_trained"] == 3
    assert borders(client)["four-seasons"]["requirement"] == (
        "Train on 4 or more days a month for 12 months. "
        "Once you start, you can miss up to two of the eleven before each one."
    )


def test_iron_habit_and_iron_legion_count_weeks_of_four_and_five_days(client):
    listed = borders(client)
    habit, legion = listed["iron-habit"], listed["iron-legion"]
    assert habit["requirement"] == (
        "Work out 4 or more days a week for 16 weeks. "
        "Once you start, up to two of the seven before each one can be lighter."
    )
    assert legion["requirement"] == (
        "Work out 5 or more days a week for 26 weeks. "
        "Once you start, up to two of the seven before each one can be lighter."
    )
    # They are two tiers of one family.
    assert (habit["rarity"], habit["family"], habit["tier"]) == ("epic", "iron", 1)
    assert (legion["rarity"], legion["family"], legion["tier"]) == ("legendary", "iron", 2)
    assert habit["group"] == legion["group"] == "Consistency"
    assert legion["progress"] == {"current": 0, "target": 26, "unit": "weeks"}
    assert find_border("unbreakable") is None


def test_achievement_calendar_survives_week_start_change(client):
    for day in ["2026-03-07", "2026-03-08"]:
        cardio(client, day, 75)
    key = "cardiomaniac-1"
    assert borders(client)[key]["unlocked_on"] == "2026-03-08"
    assert (
        client.put(
            "/api/training-preferences",
            json={"preferred_weight_unit": "kg", "week_start": "sunday", "zone2_goal_minutes": 150},
        ).status_code
        == 200
    )
    assert borders(client)[key]["unlocked_on"] == "2026-03-08"


def test_pound_target_is_enough_even_at_220kg(client):
    set_sex(client, "male")
    client.put(
        "/api/training-preferences",
        json={"preferred_weight_unit": "lb", "week_start": "monday", "zone2_goal_minutes": 150},
    )
    for name, key in [(SQUAT, "squat-club-5"), (DEADLIFT, "deadlift-club-4")]:
        for pounds in (485, 485.1):
            workout(
                client,
                "2026-01-05",
                name,
                [{"weight_kg": pounds / profile_borders.KG_TO_LB, "reps": 1}],
            )
            item = borders(client)[key]
            assert item["progress"]["target"] == 485.1
            assert item["unlocked"] == (pounds == 485.1)


def test_new_year_previews_in_december():
    upcoming = {item.key: item for item in limited_borders(date(2026, 12, 2))}
    assert upcoming["new-year-2027"].target == 12
