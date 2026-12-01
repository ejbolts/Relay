from __future__ import annotations

import importlib.util
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from test_profile_borders import cardio, workout
from test_sharing import befriend, profile, share

from app import profile_borders
from app.database import SessionLocal
from app.models import (
    CardioSession,
    ProfileBadgeUnlock,
    ProfileChallengeRun,
    TrainingWorkout,
    TrainTogetherMember,
    TrainTogetherSession,
    User,
    WorkoutCategory,
)
from app.profile_badges import BADGES, badges_for, start_challenge, stop_challenge


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def listing(test_client: TestClient) -> dict[str, dict]:
    response = test_client.get("/api/profile/badges")
    assert response.status_code == 200, response.text
    return {item["key"]: item for item in response.json()["badges"]}


def read_at(test_client: TestClient, today: date) -> dict[str, dict]:
    with SessionLocal() as db:
        read = badges_for(db, db.get(User, test_client.user["id"]), today)
    return {item.key: item.model_dump(mode="json") for item in read.badges}


def start_at(test_client: TestClient, key: str, today: date) -> None:
    with SessionLocal() as db:
        start_challenge(db, db.get(User, test_client.user["id"]), key, today)


def logged_cardio(test_client: TestClient, day: date, activity: str, minutes: int, **fields):
    """Cardio saved on its own day, as if logged then."""
    with SessionLocal() as db:
        db.add(
            CardioSession(
                user_id=test_client.user["id"],
                session_date=day,
                activity_type=activity,
                duration_minutes=minutes,
                created_at=datetime.combine(day, datetime.min.time()) + timedelta(hours=19),
                **fields,
            )
        )
        db.commit()


def test_every_badge_has_one_key_and_challenges_have_a_length():
    assert len({badge.key for badge in BADGES}) == len(BADGES)
    assert all((badge.kind == "challenge") == (badge.days is not None) for badge in BADGES)


def test_firsts_are_dated_by_the_first_session_that_earns_them(client):
    workout(client, "2026-03-02", sets=[{"weight_kg": 60, "reps": 5}])
    workout(client, "2026-03-09", sets=[{"weight_kg": 62.5, "reps": 5}])
    # A long ride is not a run or walk.
    cardio(client, "2026-03-03", 40, activity_type="Cycling", distance_km=20)
    cardio(client, "2026-03-10", 32, distance_km=5.2)
    cardio(client, "2026-04-12", 70, activity_type="Walking", distance_km=10)

    badges = listing(client)
    assert badges["first-pr"]["earned_on"] == "2026-03-09"
    assert badges["first-5k"]["earned_on"] == "2026-03-10"
    assert badges["first-10k"]["earned_on"] == "2026-04-12"
    assert badges["first-half"]["earned_on"] is None
    assert badges["first-pr"]["kind"] == "first" and badges["first-pr"]["run"] is None


def test_a_badge_stays_earned_when_its_session_is_deleted(client):
    cardio(client, "2026-03-10", 32, distance_km=5.2)
    assert listing(client)["first-5k"]["earned_on"] == "2026-03-10"
    with SessionLocal() as db:
        db.query(CardioSession).delete()
        db.commit()
    assert listing(client)["first-5k"]["earned_on"] == "2026-03-10"


def test_trained_together_needs_a_saved_workout_from_a_shared_session(client, other_client):
    def attend(user_id: str, session_id: str, workout_id: str | None = None):
        return TrainTogetherMember(
            user_id=user_id,
            session_id=session_id,
            workout_id=workout_id,
            left_at=datetime(2026, 5, 1, 12),
        )

    with SessionLocal() as db:
        alone, shared = TrainTogetherSession(), TrainTogetherSession()
        for session in (alone, shared):
            session.created_by = client.user["id"]
            session.expires_at = datetime(2026, 6, 1)
        saved = [
            TrainingWorkout(
                user_id=client.user["id"],
                name="Linked",
                workout_date=day,
                category=WorkoutCategory.PUSH,
            )
            for day in (date(2026, 5, 1), date(2026, 5, 8))
        ]
        db.add_all([alone, shared, *saved])
        db.flush()
        db.add_all(
            [
                # Nobody else joined the first session.
                attend(client.user["id"], alone.id, saved[0].id),
                attend(client.user["id"], shared.id, saved[1].id),
                attend(other_client.user["id"], shared.id),
            ]
        )
        db.commit()
    assert listing(client)["trained-together"]["earned_on"] == "2026-05-08"
    assert listing(other_client)["trained-together"]["earned_on"] is None


def train_together(client, other_client, days: list[date]) -> None:
    """One shared session a day, each with a saved workout; the first is left and rejoined."""
    with SessionLocal() as db:
        for index, day in enumerate(days):
            session = TrainTogetherSession(
                created_by=client.user["id"], expires_at=datetime(2030, 1, 1)
            )
            saved = TrainingWorkout(
                user_id=client.user["id"],
                name="Linked",
                workout_date=day,
                category=WorkoutCategory.PUSH,
            )
            db.add_all([session, saved])
            db.flush()
            members = [(client.user["id"], saved.id), (other_client.user["id"], None)]
            if index == 0:
                members.append((client.user["id"], saved.id))
            db.add_all(
                TrainTogetherMember(
                    user_id=user_id,
                    session_id=session.id,
                    workout_id=workout_id,
                    left_at=datetime(2030, 1, 1),
                )
                for user_id, workout_id in members
            )
        db.commit()


def test_trained_together_milestones_count_workouts_and_show_progress(client, other_client):
    first = date(2026, 5, 1)
    train_together(client, other_client, [first + timedelta(days=offset) for offset in range(3)])
    badges = listing(client)
    assert badges["trained-together"]["earned_on"] == "2026-05-01"
    assert badges["trained-together"]["progress"] is None
    ten = badges["trained-together-10"]
    assert (ten["name"], ten["kind"]) == ("Trained Together ×10", "milestone")
    assert ten["requirement"] == "Save 10 workouts you trained together with a friend"
    # The rejoined first workout counts once.
    assert ten["progress"] == {"label": "Together", "current": 3, "target": 10, "unit": "workouts"}
    assert ten["earned_on"] is None
    assert badges["trained-together-100"]["progress"]["target"] == 100
    assert badges["first-pr"]["progress"] is None

    train_together(
        client, other_client, [first + timedelta(days=offset) for offset in range(3, 11)]
    )
    badges = listing(client)
    # Earned on the day of the tenth workout, not the eleventh.
    assert badges["trained-together-10"]["earned_on"] == "2026-05-10"
    assert badges["trained-together-10"]["progress"] is None
    assert badges["trained-together-100"]["progress"]["current"] == 11


def test_the_long_way_up_counts_only_on_foot_cardio_inside_the_run(client):
    start = date(2026, 6, 1)
    logged_cardio(
        client, start - timedelta(days=1), "Hiking", 120, distance_km=9, elevation_gain_m=400
    )
    start_at(client, "long-way-up", start)
    logged_cardio(client, start, "Hiking", 90, distance_km=6, elevation_gain_m=200)
    logged_cardio(
        client, start + timedelta(days=1), "Cycling", 60, distance_km=25, elevation_gain_m=300
    )

    run = read_at(client, start + timedelta(days=1))["long-way-up"]["run"]
    assert run["status"] == "active" and run["days_left"] == 6
    assert run["ends_on"] == str(start + timedelta(days=6))
    assert run["goals"] == [
        {"label": "Climb", "current": 200, "target": 300, "unit": "m"},
        {"label": "Distance", "current": 6.0, "target": 10.0, "unit": "km"},
    ]

    logged_cardio(
        client, start + timedelta(days=3), "Walking", 60, distance_km=4.5, elevation_gain_m=120
    )
    badge = read_at(client, start + timedelta(days=4))["long-way-up"]
    assert badge["earned_on"] == str(start + timedelta(days=3))
    assert badge["run"] is None


def test_there_and_back_beats_a_session_on_a_later_day(client):
    start = date(2026, 6, 1)
    start_at(client, "there-and-back", start)
    assert read_at(client, start)["there-and-back"]["run"]["note"] == (
        "Log 3 km or more to set your target"
    )
    logged_cardio(client, start, "Run", 20, distance_km=3.2)
    # Faster the same day, and faster on a bike, don't count.
    logged_cardio(client, start, "Run", 18, distance_km=3.2)
    logged_cardio(client, start + timedelta(days=1), "Cycling", 9, distance_km=3.5)
    run = read_at(client, start + timedelta(days=1))["there-and-back"]["run"]
    assert run["note"] == "Target: Cycling 3.5 km in under 9 min, on a later day"

    logged_cardio(client, start + timedelta(days=2), "Run", 19, distance_km=3.2)
    assert read_at(client, start + timedelta(days=2))["there-and-back"]["earned_on"] == str(
        start + timedelta(days=2)
    )


def test_a_run_ends_after_its_days_and_can_be_started_again(client):
    start = date(2026, 6, 1)
    start_at(client, "long-way-up", start)
    # Logged two days after the last day: too late for the run.
    with SessionLocal() as db:
        db.add(
            CardioSession(
                user_id=client.user["id"],
                session_date=start + timedelta(days=6),
                activity_type="Hiking",
                duration_minutes=200,
                distance_km=12,
                elevation_gain_m=500,
                created_at=datetime.combine(start + timedelta(days=8), datetime.min.time()),
            )
        )
        db.commit()
    ended = read_at(client, start + timedelta(days=7))["long-way-up"]
    assert ended["earned_on"] is None
    assert ended["run"]["status"] == "ended" and ended["run"]["days_left"] == 0

    start_at(client, "long-way-up", start + timedelta(days=7))
    with SessionLocal() as db:
        runs = db.query(ProfileChallengeRun).filter_by(user_id=client.user["id"]).count()
    assert runs == 2


def test_challenge_routes_start_refuse_and_stop(client):
    assert (
        client.post("/api/profile/badges/first-pr/run").json()["error"]["code"] == "not_a_challenge"
    )
    assert client.post("/api/profile/badges/nope/run").status_code == 404

    started = client.post("/api/profile/badges/long-way-up/run")
    assert started.status_code == 200, started.text
    run = {item["key"]: item for item in started.json()["badges"]}["long-way-up"]["run"]
    assert run["status"] == "active" and run["days_left"] == 7
    again = client.post("/api/profile/badges/long-way-up/run")
    assert again.status_code == 409 and again.json()["error"]["code"] == "challenge_running"

    stopped = client.delete("/api/profile/badges/long-way-up/run")
    assert stopped.status_code == 200, stopped.text
    assert {item["key"]: item for item in stopped.json()["badges"]}["long-way-up"]["run"] is None
    assert client.delete("/api/profile/badges/long-way-up/run").status_code == 404

    # Completed today, so it cannot be started again.
    client.post("/api/profile/badges/long-way-up/run")
    cardio(client, date.today(), 150, activity_type="Hiking", distance_km=11, elevation_gain_m=320)
    assert listing(client)["long-way-up"]["earned_on"] == str(date.today())
    assert (
        client.post("/api/profile/badges/long-way-up/run").json()["error"]["code"] == "badge_earned"
    )


def test_stop_refuses_an_ended_run(client):
    start = date(2026, 6, 1)
    start_at(client, "there-and-back", start)
    with SessionLocal() as db:
        user = db.get(User, client.user["id"])
        with pytest.raises(Exception) as refused:
            stop_challenge(db, user, "there-and-back", start + timedelta(days=7))
    assert refused.value.status_code == 404


def test_pins_take_up_to_four_earned_badges(client):
    cardio(client, "2026-03-10", 75, distance_km=12)
    workout(client, "2026-03-02", sets=[{"weight_kg": 60, "reps": 5}])
    workout(client, "2026-03-09", sets=[{"weight_kg": 62.5, "reps": 5}])

    def pin(*keys: str):
        return client.put("/api/profile/badges/pins", json={"badges": list(keys)})

    assert pin("first-half").json()["error"]["code"] == "badge_locked"
    assert pin("first-5k", "first-5k").json()["error"]["code"] == "badge_repeated"
    assert pin("first-5k", "first-10k", "first-pr", "first-5k", "first-10k").json()["error"][
        "code"
    ] == ("too_many_badges")
    assert pin("nope").status_code == 404

    pinned = pin("first-10k", "first-pr")
    assert pinned.status_code == 200, pinned.text
    assert pinned.json()["pinned"] == ["first-10k", "first-pr"]
    assert listing(client)["first-pr"]["pinned"] is True
    me = client.get("/api/auth/me").json()
    assert me["profile_badges"] == [
        {"key": "first-10k", "name": "First 10 km", "kind": "first", "earned_on": "2026-03-10"},
        {"key": "first-pr", "name": "First PR", "kind": "first", "earned_on": "2026-03-09"},
    ]
    assert pin().json()["pinned"] == []
    assert client.get("/api/auth/me").json()["profile_badges"] == []


def test_friends_see_pinned_badges_and_the_collection(client, other_client):
    share(client, "followers")
    share(other_client, "followers")
    cardio(client, "2026-03-10", 32, distance_km=5.2)
    workout(client, "2026-03-11")
    client.put("/api/profile/badges/pins", json={"badges": ["first-5k"]})

    # Not friends yet: the pinned badge shows without its date, and the collection is closed.
    stranger = profile(other_client, client).json()
    assert stranger["can_view"] is False
    assert stranger["profile_badges"] == [
        {"key": "first-5k", "name": "First 5 km", "kind": "first", "earned_on": None}
    ]
    closed = other_client.get(f"/api/sharing/profiles/{client.user['id']}/collection")
    assert closed.status_code == 403

    befriend(other_client, client)
    friend = profile(other_client, client).json()
    assert friend["profile_badges"][0]["earned_on"] == "2026-03-10"
    collection = other_client.get(f"/api/sharing/profiles/{client.user['id']}/collection")
    assert collection.status_code == 200, collection.text
    body = collection.json()
    badges = {item["key"]: item for item in body["badges"]}
    assert badges["first-5k"]["earned_on"] == "2026-03-10"
    assert (
        badges["long-way-up"]["kind"] == "challenge" and badges["long-way-up"]["earned_on"] is None
    )
    borders = {item["key"]: item for item in body["borders"]}
    assert borders["seven-straight"]["unlocked"] is False
    assert "progress" not in borders["seven-straight"]
    assert all(item["unlocked"] for item in body["borders"] if item["group"] == "Past events")


def test_profile_badges_migration_adds_and_removes_its_tables():
    path = Path(__file__).resolve().parents[1] / "migrations/versions/0071_profile_badges.py"
    spec = importlib.util.spec_from_file_location("profile_badges_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    assert migration.down_revision == "0070_profile_border_unlocks"
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("PRAGMA foreign_keys=ON"))
        connection.execute(text("CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT)"))
        connection.execute(text("INSERT INTO users VALUES ('owner', 'owner')"))
        migration.op = Operations(MigrationContext.configure(connection))
        migration.upgrade()
        tables = set(inspect(connection).get_table_names())
        assert {"profile_badge_unlocks", "profile_challenge_runs"} <= tables
        assert connection.execute(text("SELECT profile_badges FROM users")).scalar() is None
        connection.execute(
            text(
                "INSERT INTO profile_badge_unlocks (user_id, badge_key, earned_on)"
                " VALUES ('owner', 'first-pr', '2026-01-01')"
            )
        )
        connection.execute(text("DELETE FROM users"))
        assert connection.scalar(text("SELECT COUNT(*) FROM profile_badge_unlocks")) == 0
        migration.downgrade()
        assert set(inspect(connection).get_table_names()) == {"users"}
        columns = {column["name"] for column in inspect(connection).get_columns("users")}
        assert columns == {"id", "username"}


def test_badge_rows_go_with_the_account(client):
    cardio(client, "2026-03-10", 32, distance_km=5.2)
    client.post("/api/profile/badges/long-way-up/run")
    listing(client)
    with SessionLocal() as db:
        assert db.query(ProfileBadgeUnlock).count() == 1
    from conftest import TEST_PASSWORD

    response = client.request("DELETE", "/api/profile", json={"password": TEST_PASSWORD})
    assert response.status_code == 204, response.text
    with SessionLocal() as db:
        assert db.query(ProfileBadgeUnlock).count() == 0
        assert db.query(ProfileChallengeRun).count() == 0
