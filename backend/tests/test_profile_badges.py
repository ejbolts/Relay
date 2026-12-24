from __future__ import annotations

import importlib.util
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from conftest import TEST_PASSWORD, make_user
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select, text, update
from test_profile_borders import cardio, set_sex, weigh_in, workout
from test_sharing import befriend, profile, share

from app import profile_borders
from app.accounts import delete_account
from app.config import get_settings
from app.database import Base, SessionLocal
from app.models import (
    BodyMeasurement,
    CardioSession,
    ProfileBadgeUnlock,
    ProfileChallengeRun,
    TrainingWorkout,
    TrainTogetherInvite,
    TrainTogetherMember,
    TrainTogetherSession,
    User,
    WorkoutCategory,
)
from app.profile_badges import (
    BADGES,
    BUDDY_WORKOUTS,
    FAMILIES,
    TOGETHER_WORKOUTS,
    badges_for,
    bodyweight_bench_days,
    history_days,
    start_challenge,
    stop_challenge,
    trained_together,
)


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
    assert {badge.kind for badge in BADGES} == {"badge", "challenge"}


def test_badge_families_have_three_tiers_of_one_kind():
    assert set(FAMILIES) == {
        "distance",
        "trained-together",
        "gym-buddies",
        "there-and-back",
        "long-way-up",
    }
    for tiers in FAMILIES.values():
        assert [badge.tier for badge in tiers] == [1, 2, 3]
        assert len({badge.kind for badge in tiers}) == 1
    # A challenge's run is kept under its family, which is also its first tier's key.
    assert [badge.key for badge in FAMILIES["long-way-up"]] == [
        "long-way-up",
        "long-way-up-2",
        "long-way-up-3",
    ]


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
    assert badges["first-10k"]["progress"] is None
    assert badges["first-half"]["progress"] == {
        "label": "Best session",
        "current": 10,
        "target": 21.1,
        "unit": "km",
        "kind": None,
    }
    assert badges["first-pr"]["kind"] == "badge" and badges["first-pr"]["run"] is None
    assert (badges["first-10k"]["family"], badges["first-10k"]["tier"]) == ("distance", 2)
    assert badges["first-pr"]["family"] is None


def test_a_badge_goes_with_the_training_that_earned_it(client):
    cardio(client, "2026-03-10", 32, distance_km=5.2)
    cardio(client, "2026-03-20", 35, distance_km=5.5)
    assert listing(client)["first-5k"]["earned_on"] == "2026-03-10"

    def delete_cardio(day: str) -> None:
        with SessionLocal() as db:
            db.query(CardioSession).filter(
                CardioSession.session_date == date.fromisoformat(day)
            ).delete()
            db.commit()

    # Still earned by the later run, it keeps the day it was first earned.
    delete_cardio("2026-03-10")
    assert listing(client)["first-5k"]["earned_on"] == "2026-03-10"
    # With no 5 km left, it is lost; earned again, it has the new day.
    delete_cardio("2026-03-20")
    assert listing(client)["first-5k"]["earned_on"] is None
    cardio(client, "2026-04-02", 33, distance_km=5.1)
    assert listing(client)["first-5k"]["earned_on"] == "2026-04-02"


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
    second = badges["trained-together-25"]
    assert (second["name"], second["kind"], second["tier"]) == ("Trained Together ×25", "badge", 2)
    assert second["requirement"] == "Save 25 workouts you trained together with a friend"
    # The rejoined first workout counts once.
    assert second["progress"] == {
        "label": "Together",
        "current": 3,
        "target": 25,
        "unit": "workouts",
        "kind": None,
    }
    assert second["earned_on"] is None
    assert badges["trained-together-150"]["progress"]["target"] == 150
    assert badges["first-pr"]["progress"] is None

    train_together(
        client, other_client, [first + timedelta(days=offset) for offset in range(3, 26)]
    )
    badges = listing(client)
    # Earned on the day of the 25th workout, not the 26th.
    assert badges["trained-together-25"]["earned_on"] == "2026-05-25"
    assert badges["trained-together-25"]["progress"] is None
    assert badges["trained-together-150"]["progress"]["current"] == 26


def test_first_pull_up_needs_an_unassisted_rep(client):
    assisted = {"name": "Assisted Pull-up", "category": "pull", "muscle_group": "Lats"}
    assert client.post("/api/exercises", json=assisted).status_code == 201
    workout(client, "2026-02-01", "Assisted Pull-up", [{"weight_kg": 30, "reps": 8}])
    # Reps done only with help, and a warm-up, are not a pull-up; neither is a dip.
    workout(
        client,
        "2026-02-02",
        "Pull-up",
        [{"reps": 0, "assisted_reps": 5}, {"reps": 3, "set_type": "warmup"}],
    )
    workout(client, "2026-02-03", "Dips", [{"reps": 10}])
    badge = listing(client)["first-pull-up"]
    assert (badge["name"], badge["kind"], badge["earned_on"]) == ("First Pull-up", "badge", None)
    assert badge["requirement"] == "Do a pull-up or chin-up, with no assistance"

    workout(client, "2026-02-05", "Chin-up", [{"reps": 2}])
    workout(client, "2026-02-09", "Pull-up", [{"reps": 5}])
    assert listing(client)["first-pull-up"]["earned_on"] == "2026-02-05"


def test_bodyweight_bar_needs_a_bench_at_body_weight_known_that_day(client, other_client):
    weigh_in(client, "2026-01-01", 80)
    workout(client, "2026-01-20", sets=[{"weight_kg": 75, "reps": 5}])
    # Thirty-five days after the last weigh-in, body weight is not known.
    workout(client, "2026-02-05", sets=[{"weight_kg": 85, "reps": 3}])
    # A sample weigh-in is no reference.
    weigh_in(client, "2026-02-08", 60)
    with SessionLocal() as db:
        db.execute(
            update(BodyMeasurement)
            .where(BodyMeasurement.measurement_date == date(2026, 2, 8))
            .values(is_sample=True)
        )
        db.commit()
    workout(client, "2026-02-10", sets=[{"weight_kg": 70, "reps": 3}])
    weigh_in(client, "2026-02-14", 85)
    # The body weight recorded with a set comes before the weigh-in.
    workout(client, "2026-02-15", sets=[{"weight_kg": 90, "reps": 2, "bodyweight_kg": 95}])
    # Other benches and warm-ups don't count.
    workout(client, "2026-02-16", "Dumbbell Bench Press", [{"weight_kg": 100, "reps": 5}])
    workout(client, "2026-02-17", sets=[{"weight_kg": 100, "reps": 5, "set_type": "warmup"}])
    badge = listing(client)["bodyweight-bar"]
    assert (badge["name"], badge["kind"], badge["earned_on"]) == ("Bodyweight Bar", "badge", None)
    assert badge["requirement"] == (
        "Bench press your own body weight (men) or 0.7 × your body weight (women)"
    )

    # Thirty days after the 85 kg weigh-in, it still stands.
    workout(client, "2026-03-16", sets=[{"weight_kg": 85, "reps": 1}])
    workout(client, "2026-03-20", sets=[{"weight_kg": 100, "reps": 1}])
    assert listing(client)["bodyweight-bar"]["earned_on"] == "2026-03-16"

    # A set's own body weight is enough without any weigh-in.
    workout(
        other_client, "2026-04-02", sets=[{"weight_kg": 72.5, "reps": 1, "bodyweight_kg": 72.5}]
    )
    assert listing(other_client)["bodyweight-bar"]["earned_on"] == "2026-04-02"


def test_bodyweight_bar_takes_seven_tenths_of_body_weight_for_women(client, other_client):
    for lifter in (client, other_client):
        weigh_in(lifter, "2026-01-01", 70)
        workout(lifter, "2026-01-05", sets=[{"weight_kg": 48.5, "reps": 3}])
        workout(lifter, "2026-01-08", sets=[{"weight_kg": 49, "reps": 1}])
    # With no sex set, an account is held to the men's standard.
    assert listing(client)["bodyweight-bar"]["earned_on"] is None

    set_sex(client, "female")
    set_sex(other_client, "male")
    hers, his = listing(client)["bodyweight-bar"], listing(other_client)["bodyweight-bar"]
    # 49 kg is 0.7 of 70 kg; 48.5 kg three days earlier fell short.
    assert hers["requirement"] == "Bench press 0.7 × your body weight"
    assert hers["earned_on"] == "2026-01-08"
    assert his["requirement"] == "Bench press your own body weight"
    assert his["earned_on"] is None


def logged_workouts(test_client: TestClient, days: list[date]) -> None:
    """Workouts saved on their own day."""
    with SessionLocal() as db:
        db.add_all(
            TrainingWorkout(
                user_id=test_client.user["id"],
                name="Logged",
                workout_date=day,
                category=WorkoutCategory.PUSH,
                created_at=datetime.combine(day, datetime.min.time()) + timedelta(hours=19),
            )
            for day in days
        )
        db.commit()


def test_one_year_strong_needs_a_year_and_fifty_workouts(client, other_client):
    first = date(2025, 1, 6)
    # Forty-nine workouts, then the fiftieth a day short of a year after the first.
    logged_workouts(client, [first + timedelta(days=3 * n) for n in range(49)])
    logged_workouts(client, [first + timedelta(days=364)])
    badge = listing(client)["one-year-strong"]
    assert (badge["name"], badge["kind"], badge["earned_on"]) == (
        "One Year Strong",
        "badge",
        None,
    )
    assert badge["requirement"] == (
        "Log a workout a year or more after your first, with 50 workouts logged"
    )
    logged_workouts(client, [first + timedelta(days=365), first + timedelta(days=400)])
    assert listing(client)["one-year-strong"]["earned_on"] == str(first + timedelta(days=365))

    # Well over a year, but 49 workouts, two of them on one day; the next makes 50.
    later = [first + timedelta(days=500 + n) for n in range(47)]
    logged_workouts(other_client, [first, later[0], *later])
    assert listing(other_client)["one-year-strong"]["earned_on"] is None
    logged_workouts(other_client, [first + timedelta(days=560)])
    assert listing(other_client)["one-year-strong"]["earned_on"] == str(first + timedelta(days=560))


def train_with(client, friends: list[str], days: list[date]) -> None:
    """One shared session a day with the friends, each with a workout the account saved.

    Everyone leaves and rejoins once, which must not count the workout twice.
    """
    with SessionLocal() as db:
        for day in days:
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
            db.add_all(
                TrainTogetherMember(
                    user_id=user_id,
                    session_id=session.id,
                    workout_id=saved.id if user_id == client.user["id"] else None,
                    left_at=datetime(2030, 1, 1),
                )
                for user_id in [client.user["id"], *friends] * 2
            )
        db.commit()


def test_gym_buddies_count_workouts_with_the_same_friend(client, other_client):
    friend, third = other_client.user["id"], make_user("third")
    first = date(2026, 7, 1)
    days = [first + timedelta(days=offset) for offset in range(20)]
    # Six workouts with each of two friends: twelve together, but six with either.
    train_with(client, [friend], days[:6])
    train_with(client, [third], days[6:12])
    badges = listing(client)
    assert badges["trained-together-25"]["progress"]["current"] == 12
    ten = badges["gym-buddies-10"]
    assert (ten["name"], ten["kind"], ten["earned_on"]) == ("Gym Buddies ×10", "badge", None)
    assert ten["requirement"] == "Save 10 workouts you trained together with the same friend"
    # The best friend's count, without saying who it is.
    assert ten["progress"] == {
        "label": "Same friend",
        "current": 6,
        "target": 10,
        "unit": "workouts",
        "kind": None,
    }

    # A workout with both friends counts once for each of them: nine and nine.
    train_with(client, [friend, third], days[12:15])
    assert listing(client)["gym-buddies-10"]["progress"]["current"] == 9
    train_with(client, [third], days[15:17])
    badges = listing(client)
    # Earned with the workout that took one friend's count to ten.
    assert badges["gym-buddies-10"]["earned_on"] == str(days[15])
    assert badges["gym-buddies-10"]["progress"] is None
    assert badges["gym-buddies-50"]["progress"] == {
        "label": "Same friend",
        "current": 11,
        "target": 50,
        "unit": "workouts",
        "kind": None,
    }
    assert badges["gym-buddies-100"]["earned_on"] is None
    assert badges["trained-together-150"]["progress"]["current"] == 17
    # The friend saved none of these workouts.
    assert listing(other_client)["gym-buddies-10"]["progress"]["current"] == 0


def test_sample_workouts_earn_none_of_the_new_badges(client, other_client):
    weigh_in(client, "2026-01-01", 80)
    workout(client, "2026-01-05", "Pull-up", [{"reps": 5}])
    workout(client, "2026-01-06", sets=[{"weight_kg": 100, "reps": 1}])
    logged_workouts(client, [date(2025, 1, 6) + timedelta(days=8 * n) for n in range(60)])
    train_with(
        client, [other_client.user["id"]], [date(2026, 8, 1) + timedelta(days=n) for n in range(10)]
    )
    new = {"first-pull-up", "bodyweight-bar", "one-year-strong", "gym-buddies-10"}

    def found() -> set[str]:
        with SessionLocal() as db:
            user = db.get(User, client.user["id"])
            history = profile_borders.load_border_history(db, user, date.today())
            days = history_days(
                history,
                trained_together(db, user.id),
                bodyweight_bench_days(history),
            )
        return set(days)

    assert new <= found()
    with SessionLocal() as db:
        db.execute(
            update(TrainingWorkout)
            .where(TrainingWorkout.user_id == client.user["id"])
            .values(is_sample=True)
        )
        db.commit()
    assert not new & found()
    badges = listing(client)
    assert not any(badges[key]["earned_on"] for key in new)
    assert badges["gym-buddies-10"]["progress"]["current"] == 0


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

    badges = read_at(client, start + timedelta(days=1))
    run = badges["long-way-up"]["run"]
    assert run["status"] == "active" and run["days_left"] == 6
    assert run["ends_on"] == str(start + timedelta(days=6))
    assert run["goals"] == [
        {"label": "Climb", "current": 200, "target": 300, "unit": "m", "kind": None},
        {"label": "Distance", "current": 6.0, "target": 10.0, "unit": "km", "kind": None},
    ]
    # The same run counts for every tier, each with its own targets.
    assert [goal["target"] for goal in badges["long-way-up-3"]["run"]["goals"]] == [2000, 40]
    assert badges["long-way-up-2"]["requirement"] == (
        "Climb 800 m and cover 25 km on foot, over any number of walks, hikes or runs"
    )

    logged_cardio(
        client, start + timedelta(days=3), "Walking", 60, distance_km=4.5, elevation_gain_m=120
    )
    badges = read_at(client, start + timedelta(days=4))
    assert badges["long-way-up"]["earned_on"] == str(start + timedelta(days=3))
    assert badges["long-way-up"]["run"] is None
    # Tier II is still to earn, in the same run.
    assert badges["long-way-up-2"]["earned_on"] is None
    assert badges["long-way-up-2"]["run"]["goals"][0]["current"] == 320


def test_there_and_back_times_3_km_on_foot_inside_the_run(client, other_client):
    assert listing(client)["there-and-back"]["requirement"] == (
        "Run or walk 3 km in 21:00 (men) or 24:00 (women) or faster"
    )
    set_sex(other_client, "female")
    hers = listing(other_client)
    assert hers["there-and-back"]["requirement"] == "Run or walk 3 km in 24:00 or faster"
    assert hers["there-and-back-3"]["requirement"] == "Run or walk 3 km in 17:30 or faster"

    start = date(2026, 6, 1)
    start_at(client, "there-and-back", start)
    run = read_at(client, start)["there-and-back"]["run"]
    assert (run["goals"], run["note"]) == ([], None)
    # 3.2 km in 23 minutes is 21:34 for 3 km; a faster ride and an impossible time don't count.
    logged_cardio(client, start, "Run", 23, distance_km=3.2)
    logged_cardio(client, start + timedelta(days=1), "Cycling", 9, distance_km=3.5)
    logged_cardio(client, start + timedelta(days=1), "Run", 5, distance_km=3)
    badges = read_at(client, start + timedelta(days=1))
    assert badges["there-and-back"]["run"]["goals"] == [
        {"label": "Best 3 km", "current": 1294, "target": 1260, "unit": "", "kind": "time"}
    ]
    assert badges["there-and-back"]["earned_on"] is None
    assert badges["there-and-back-2"]["run"]["goals"][0]["target"] == 1080

    # Without a sex the men's time stands: 3 km in 20 minutes earns tier I only.
    logged_cardio(client, start + timedelta(days=2), "Walk", 20, distance_km=3)
    badges = read_at(client, start + timedelta(days=2))
    assert badges["there-and-back"]["earned_on"] == str(start + timedelta(days=2))
    assert badges["there-and-back-2"]["earned_on"] is None
    assert badges["there-and-back-2"]["run"]["goals"][0]["current"] == 1200


def test_there_and_back_reads_a_workout_set_to_the_second(client):
    today = date.today()
    start_at(client, "there-and-back", today)
    # 17:59 for 3 km earns tiers I and II in one go, and leaves III to go.
    workout(client, str(today), "Running", [{"distance_km": 3, "duration_seconds": 1079}])
    badges = listing(client)
    assert badges["there-and-back"]["earned_on"] == str(today)
    assert badges["there-and-back-2"]["earned_on"] == str(today)
    assert badges["there-and-back-3"]["earned_on"] is None
    assert badges["there-and-back-3"]["run"]["status"] == "active"


def test_a_challenge_tier_stays_with_the_run_that_reached_it(client):
    start = date(2026, 6, 1)
    start_at(client, "there-and-back", start)
    logged_cardio(client, start + timedelta(days=1), "Run", 20, distance_km=3)
    # A later run doesn't hide the tier an earlier one reached.
    start_at(client, "there-and-back", start + timedelta(days=10))
    later = read_at(client, start + timedelta(days=11))
    assert later["there-and-back"]["earned_on"] == str(start + timedelta(days=1))
    assert later["there-and-back-2"]["run"]["started_on"] == str(start + timedelta(days=10))
    assert later["there-and-back-2"]["run"]["tiers_reached"] == 0

    # Deleting the run that reached it takes the tier away.
    with SessionLocal() as db:
        db.query(CardioSession).delete()
        db.commit()
    assert read_at(client, start + timedelta(days=11))["there-and-back"]["earned_on"] is None


def test_a_run_that_reached_a_tier_runs_to_its_end(client):
    client.post("/api/profile/badges/there-and-back/run")
    cardio(client, date.today(), 20, distance_km=3)
    badges = listing(client)
    assert badges["there-and-back"]["earned_on"] == str(date.today())
    assert badges["there-and-back-2"]["run"]["tiers_reached"] == 1
    refused = client.delete("/api/profile/badges/there-and-back-2/run")
    assert refused.status_code == 409
    assert refused.json()["error"]["code"] == "challenge_tier_reached"
    assert listing(client)["there-and-back"]["earned_on"] == str(date.today())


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

    # Any tier starts the family's run.
    assert client.post("/api/profile/badges/long-way-up-2/run").status_code == 200
    cardio(client, date.today(), 150, activity_type="Hiking", distance_km=11, elevation_gain_m=320)
    badges = listing(client)
    assert badges["long-way-up"]["earned_on"] == str(date.today())
    assert badges["long-way-up-2"]["run"]["status"] == "active"
    again = client.post("/api/profile/badges/long-way-up/run")
    assert again.json()["error"]["code"] == "challenge_running"
    # Every tier done today, so it cannot be started again.
    cardio(client, date.today(), 600, activity_type="Hiking", distance_km=30, elevation_gain_m=1700)
    assert all(listing(client)[key]["earned_on"] for key in ("long-way-up-2", "long-way-up-3"))
    assert (
        client.post("/api/profile/badges/long-way-up-3/run").json()["error"]["code"]
        == "badge_earned"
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
        {
            "key": "first-10k",
            "name": "First 10 km",
            "kind": "badge",
            "requirement": "Run or walk 10 km in one session",
            "family": "distance",
            "tier": 2,
            "earned_on": "2026-03-10",
        },
        {
            "key": "first-pr",
            "name": "First PR",
            "kind": "badge",
            "requirement": "Set your first personal record",
            "family": None,
            "tier": None,
            "earned_on": "2026-03-09",
        },
    ]
    # A pinned tier shows as its family's best tier earned, once.
    assert pin("first-5k", "first-pr").json()["pinned"] == ["first-10k", "first-pr"]
    assert pin("first-5k", "first-10k").json()["pinned"] == ["first-10k"]
    assert pin().json()["pinned"] == []
    assert client.get("/api/auth/me").json()["profile_badges"] == []


def test_deleting_a_workout_removes_its_pinned_badge_before_reopening_collection(
    client, other_client
):
    share(client, "public")
    share(other_client, "public")
    workout(client, "2026-03-02", sets=[{"weight_kg": 60, "reps": 5}])
    record = workout(client, "2026-03-09", sets=[{"weight_kg": 62.5, "reps": 5}])
    assert client.put("/api/profile/badges/pins", json={"badges": ["first-pr"]}).is_success
    assert profile(other_client, client).json()["profile_badges"]
    assert client.delete(f"/api/workouts/{record['id']}").is_success
    assert not profile(other_client, client).json()["profile_badges"]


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
        {
            "key": "first-5k",
            "name": "First 5 km",
            "kind": "badge",
            "requirement": "Run or walk 5 km in one session",
            "family": "distance",
            "tier": 1,
            "earned_on": None,
        }
    ]
    # The worn border's requirement is for viewers who can see the profile.
    assert stranger.get("profile_border_requirement") is None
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
    assert (badges["long-way-up-3"]["family"], badges["long-way-up-3"]["tier"]) == (
        "long-way-up",
        3,
    )
    borders = {item["key"]: item for item in body["borders"]}
    assert borders["seven-straight"]["unlocked"] is False
    assert "progress" not in borders["seven-straight"]
    assert all(item["unlocked"] for item in body["borders"] if item["group"] == "Past events")
    # Every border, locked or not, says what it takes, as the owner's own collection does.
    own = {
        item["key"]: item["requirement"]
        for item in client.get("/api/profile/borders").json()["borders"]
    }
    assert borders["seven-straight"]["requirement"] == own["seven-straight"]
    assert all(item["requirement"] == own[item["key"]] for item in body["borders"])


def test_profile_badges_migration_adds_and_removes_its_tables():
    path = Path(__file__).resolve().parents[1] / "migrations/versions/0072_profile_badges.py"
    spec = importlib.util.spec_from_file_location("profile_badges_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    assert migration.down_revision == "0071_profile_border_unlocks"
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
    response = client.request("DELETE", "/api/profile", json={"password": TEST_PASSWORD})
    assert response.status_code == 204, response.text
    with SessionLocal() as db:
        assert db.query(ProfileBadgeUnlock).count() == 0
        assert db.query(ProfileChallengeRun).count() == 0


def account_deleted(user_id: str) -> None:
    with SessionLocal() as db:
        delete_account(db, get_settings(), db.get(User, user_id))


def everything_stored() -> str:
    with SessionLocal() as db:
        return repr([db.execute(select(table)).all() for table in Base.metadata.sorted_tables])


def test_badges_earned_with_a_friend_outlive_the_friends_account(client, other_client):
    friend = other_client.user
    days = [date(2026, 7, 1) + timedelta(days=offset) for offset in range(12)]
    train_with(client, [friend["id"]], days[:11])
    before = listing(client)
    assert before["gym-buddies-10"]["earned_on"] == str(days[9])
    pinned = client.put("/api/profile/badges/pins", json={"badges": ["gym-buddies-10"]})
    assert pinned.status_code == 200, pinned.text

    response = other_client.request("DELETE", "/api/profile", json={"password": TEST_PASSWORD})
    assert response.status_code == 204, response.text
    # Days, progress to the next tiers and the pin.
    keys = [*TOGETHER_WORKOUTS, *BUDDY_WORKOUTS]
    after = client.get("/api/profile/badges").json()
    listed = {item["key"]: item for item in after["badges"]}
    assert [listed[key] for key in keys] == [
        {**before[key], "pinned": key == "gym-buddies-10"} for key in keys
    ]
    assert listed["gym-buddies-50"]["progress"]["current"] == 11
    assert after["pinned"] == ["gym-buddies-10"]

    # Nothing says who it was.
    stored = everything_stored()
    assert client.user["id"] in stored
    assert friend["id"] not in stored and friend["username"] not in stored

    # Training goes on with someone else, who starts at one.
    train_with(client, [make_user("third")], [days[11]])
    badges = listing(client)
    assert badges["trained-together-25"]["progress"]["current"] == 12
    assert badges["gym-buddies-50"]["progress"]["current"] == 11


def test_deleting_the_training_still_takes_a_kept_buddy_badge(client, other_client):
    days = [date(2026, 7, 1) + timedelta(days=offset) for offset in range(10)]
    train_with(client, [other_client.user["id"]], days)
    account_deleted(other_client.user["id"])
    assert listing(client)["gym-buddies-10"]["earned_on"] == str(days[9])
    with SessionLocal() as db:
        tenth = db.scalar(select(TrainingWorkout.id).where(TrainingWorkout.workout_date == days[9]))
    warned = client.get(f"/api/workouts/{tenth}/border-impact").json()["badges"]
    assert "gym-buddies-10" in [item["key"] for item in warned]
    assert client.delete(f"/api/workouts/{tenth}").status_code == 204
    badges = listing(client)
    assert badges["gym-buddies-10"]["earned_on"] is None
    assert badges["gym-buddies-10"]["progress"]["current"] == 9
    assert badges["trained-together-25"]["progress"]["current"] == 9


def test_an_early_workout_deleted_after_the_friend_left_counts_down(client, other_client):
    days = [date(2026, 7, 1) + timedelta(days=offset) for offset in range(11)]
    train_with(client, [other_client.user["id"]], days)
    assert listing(client)["gym-buddies-10"]["earned_on"] == str(days[9])
    account_deleted(other_client.user["id"])
    with SessionLocal() as db:
        ids = dict(db.execute(select(TrainingWorkout.workout_date, TrainingWorkout.id)).all())

    def warned(day: date) -> list[str]:
        impact = client.get(f"/api/workouts/{ids[day]}/border-impact").json()
        return [item["key"] for item in impact["badges"]]

    # Eleven less one are still ten.
    assert "gym-buddies-10" not in warned(days[2])
    assert client.delete(f"/api/workouts/{ids[days[2]]}").status_code == 204
    badges = listing(client)
    assert badges["gym-buddies-10"]["earned_on"] == str(days[9])
    assert badges["gym-buddies-50"]["progress"]["current"] == 10

    assert "gym-buddies-10" in warned(days[3])
    assert client.delete(f"/api/workouts/{ids[days[3]]}").status_code == 204
    badges = listing(client)
    assert badges["gym-buddies-10"]["earned_on"] is None
    assert badges["gym-buddies-50"]["progress"]["current"] == 9
    assert badges["trained-together-25"]["progress"]["current"] == 9


def test_a_shared_workout_of_tomorrow_counts_once_the_day_comes(client, other_client):
    # A phone further east than the server: its workout is dated a day ahead.
    today = date.today()
    train_with(
        client,
        [other_client.user["id"]],
        [today + timedelta(days=offset) for offset in range(-8, 2)],
    )
    account_deleted(other_client.user["id"])
    assert listing(client)["gym-buddies-10"]["progress"]["current"] == 9
    tomorrow = read_at(client, today + timedelta(days=1))
    assert tomorrow["gym-buddies-10"]["earned_on"] == str(today + timedelta(days=1))


def test_two_friends_who_left_do_not_add_up_to_one(client):
    first, second = make_user("first"), make_user("second")
    days = [date(2026, 7, 1) + timedelta(days=offset) for offset in range(14)]
    train_with(client, [first], days[:6])
    train_with(client, [second], days[6:10])
    train_with(client, [first, second], days[10:12])
    account_deleted(first)
    account_deleted(second)
    badges = listing(client)
    assert badges["gym-buddies-10"]["earned_on"] is None
    assert badges["gym-buddies-10"]["progress"]["current"] == 8
    assert badges["trained-together-25"]["progress"]["current"] == 12


def test_badges_lost_to_an_account_deleted_earlier_come_back(client):
    # Accounts deleted before friends kept anything: only the session shows someone is gone.
    train_with(client, [], [date(2026, 7, day) for day in (1, 2, 3)])
    with SessionLocal() as db:
        alone, joined, made = db.scalars(
            select(TrainTogetherSession).order_by(TrainTogetherSession.created_at)
        )
        made.created_by = None
        for session, used_at in ((alone, None), (joined, datetime(2026, 7, 2))):
            db.add(
                TrainTogetherInvite(
                    token_hash=session.id,
                    session_id=session.id,
                    created_by=client.user["id"],
                    expires_at=datetime(2026, 7, 9),
                    used_at=used_at,
                )
            )
        db.commit()
    badges = listing(client)
    assert badges["trained-together"]["earned_on"] == "2026-07-02"
    assert badges["trained-together-25"]["progress"]["current"] == 2
    # Whether they were one friend is not known.
    assert badges["gym-buddies-10"]["progress"]["current"] == 0


def test_challenge_totals_round_only_for_display(client):
    day = date.today()
    start_at(client, "long-way-up", day)
    for distance in [7.6, 8.7, 8.7]:
        cardio(client, day, 90, distance_km=distance, elevation_gain_m=300)
    assert listing(client)["long-way-up-2"]["earned_on"] == str(day)
    cardio(client, day, 90, distance_km=14.99, elevation_gain_m=1099.9)
    third = listing(client)["long-way-up-3"]
    assert third["earned_on"] is None
    assert [goal["current"] for goal in third["run"]["goals"]] == [1999, 39.9]


def test_social_badges_only_count_eligible_dates(client, other_client, monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 2)
    today = date.today()
    train_with(client, [other_client.user["id"]], [today + timedelta(days=1)])
    assert listing(client)["trained-together"]["earned_on"] is None
    train_with(client, [other_client.user["id"]], [today - timedelta(days=n) for n in range(5, 15)])
    badges = listing(client)
    assert badges["trained-together-25"]["progress"]["current"] == 2
    assert badges["gym-buddies-10"]["progress"]["current"] == 2


def test_imported_lifts_earn_the_lift_badges_and_nothing_else(client):
    from test_profile_borders import BENCH, import_csv

    set_sex(client, "male")
    day = date.today() - timedelta(days=20)
    rows = "".join(
        f"{day.isoformat()},{lift},{weight},,{reps},80,,,FALSE\n"
        for lift, weight, reps in (("Pull-up", 0, 6), (BENCH, 80, 1))
    )
    imported = import_csv(client, rows)
    badges = listing(client)
    for key in ("first-pull-up", "bodyweight-bar"):
        assert badges[key]["earned_on"] == str(day), key
        assert badges[key]["earned_workout_id"] == imported[0]["id"], key
    # A first PR still has to be set in Relay.
    assert badges["first-pr"]["earned_on"] is None
