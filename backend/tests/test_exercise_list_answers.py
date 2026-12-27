"""The exercise list counts sessions in the database and reads only the sets its charts show.
Its answer must stay the one worked out from every saved set."""

from __future__ import annotations

import json
import random
from collections import defaultdict
from datetime import date, datetime, time, timedelta

import pytest
from conftest import make_user
from sqlalchemy import select

from app import tracker
from app.database import SessionLocal
from app.models import (
    Exercise,
    ExerciseKind,
    MachinePhoto,
    SetType,
    TrainingWorkout,
    User,
    UserSetting,
    WorkoutMovement,
    WorkoutSet,
)
from app.relative_strength import BodyweightHistory, body_load
from app.training_blocks import training_blocks
from app.training_metrics import estimated_one_rep_max, is_pr_eligible, is_working_set
from app.weight_factors import normalising_factors
from app.workout_order import oldest_first


def from_every_set(db, user_id, start=date.min, end=date.max):
    """The exercise list, worked out the long way."""
    factors = normalising_factors(db, user_id)
    bodyweights = BodyweightHistory(db, user_id)
    sessions = defaultdict(list)
    for saved in oldest_first(
        db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id == user_id))
    ):
        if not start <= saved.workout_date < end or saved.workout_date > date.today():
            continue
        best = {}
        for movement in saved.movements:
            lift = movement.exercise_id
            if movement.exercise.kind != ExerciseKind.STRENGTH:
                continue
            for item in filter(is_working_set, movement.sets):
                assisted = body_load(movement.exercise.name, movement.exercise.equipment).assisted
                weight = tracker.lifted_weight(item, saved.workout_date, assisted, bodyweights)
                estimate = estimated_one_rep_max(weight, item.reps or 0)
                estimate *= factors.get(lift, {}).get(item.machine_photo_id, 1)
                best[lift] = max(best.get(lift, 0), estimate if is_pr_eligible(item) else 0)
        for lift, estimate in best.items():
            sessions[lift].append((saved.workout_date, estimate))
    answer = []
    for lift, trained in sessions.items():
        last_day, latest = trained[-1]
        lifted = [(day, round(value, 1)) for day, value in trained if value]
        trend = {}
        for day, value in lifted:
            if day >= lifted[-1][0] - timedelta(days=56):
                trend[day] = max(value, trend.get(day, 0))
        change = percent = None
        if len(trend) > 1:
            first, last = trend[min(trend)], trend[max(trend)]
            change = round(last - first, 1)
            percent = round(change / first * 100, 1)
        answer.append(
            {
                "exercise_id": lift,
                "session_count": len(trained),
                "last_date": str(last_day),
                "latest_estimated_1rm": round(latest, 1) or None,
                "change_kg": change,
                "change_percent": percent,
                "trend": [{"date": str(day), "estimated_1rm": trend[day]} for day in trend],
                "normalised": lift in factors,
            }
        )
    return answer


def random_set(pick, index, photos):
    return WorkoutSet(
        order_index=index,
        weight_kg=pick.choice([None, 0, 0, 20, 42.5, 60, 61.3, 80]),
        reps=pick.choice([None, 0, 1, 5, 8, 12, 30, 31]),
        bodyweight_kg=pick.choice([None, None, 50, 70]),
        completed=pick.random() < 0.9,
        warmup=pick.random() < 0.1,
        set_type=pick.choice([SetType.NORMAL, SetType.NORMAL, *SetType]),
        failed=pick.random() < 0.3,
        target_reps=pick.choice([None, 0, 5, 8, 12]),
        machine_photo_id=pick.choice([None, *photos]),
    )


def save_random_history(db, seed):
    """Three years of an account with every kind of set, and lifts trained rarely and often."""
    pick = random.Random(seed)
    today = date.today()
    user_id = make_user(f"lifter{seed}")
    lifts = [
        Exercise(
            user_id=user_id,
            # An assisted lift is charted as the body less the help, where both are known.
            name="Assisted Pull-Up" if number == 5 else f"Lift {number}",
            category="push",
            kind=ExerciseKind.CARDIO if number == 0 else ExerciseKind.STRENGTH,
            muscle_group="Chest",
        )
        for number in range(10)
    ]
    db.add_all(lifts)
    db.flush()
    machines = [
        MachinePhoto(
            user_id=user_id,
            exercise_id=lifts[-1].id,
            caption=name,
            original_filename=name,
            full_filename=f"{name}{seed}",
            thumbnail_filename=f"{name}{seed} small",
            file_size=1,
            width=1,
            height=1,
        )
        for name in ("Home", "Travel")
    ]
    db.add_all(machines)
    db.flush()
    home, travel = (machine.id for machine in machines)
    mapping = {"enabled": True, "reference_machine_id": home, "machines": {travel: [150, 120]}}
    # The current block is younger than the eight weeks the charts cover.
    blocks = [
        {"id": f"block {days}", "name": "Block", "start_date": str(today - timedelta(days=days))}
        for days in (700, 400, 30)
    ]
    db.add_all(
        [
            UserSetting(
                user_id=user_id, key=f"weight_mapping:{lifts[-1].id}", value=json.dumps(mapping)
            ),
            UserSetting(
                user_id=user_id, key="training_blocks", value=json.dumps({"blocks": blocks})
            ),
        ]
    )
    for number in range(140):
        # Some days hold several sessions, a few lie ahead, and the last weeks are full.
        days_ago = pick.choice([0, 1, pick.randint(-3, 80), pick.randint(-3, 1100)])
        # Lift 1 is trained rarely, lift 9 most of the time, and only lift 9 has machines.
        trained = [lift for place, lift in enumerate(lifts) if pick.random() < place**2 / 90]
        # A lift can come twice in a session, which still counts once.
        trained += pick.sample(trained, min(len(trained), pick.randint(0, 1)))
        pick.shuffle(trained)
        db.add(
            TrainingWorkout(
                user_id=user_id,
                name=f"Session {number}",
                workout_date=today - timedelta(days=days_ago),
                category="push",
                start_time=(start := pick.choice([None, time(7), time(18)])),
                end_time=start and start.replace(minute=45),
                created_at=datetime(2026, 1, 1) + timedelta(minutes=pick.randint(0, 10**6)),
                movements=[
                    WorkoutMovement(
                        exercise_id=lift.id,
                        order_index=place,
                        sets=[
                            random_set(pick, index, [home, travel] if lift is lifts[-1] else [])
                            for index in range(pick.randint(0, 4))
                        ],
                    )
                    for place, lift in enumerate(trained)
                ],
            )
        )
    db.commit()
    return user_id


def answer(db, user_id, block_id=None):
    summaries = tracker.exercise_library_progress(db, db.get(User, user_id), block_id)
    return [summary.model_dump(mode="json") for summary in summaries]


@pytest.mark.parametrize("seed", range(4))
def test_every_history_gives_the_answer_worked_out_from_every_set(seed):
    """In the same order too: Home follows the first of the lifts trained equally often."""
    with SessionLocal() as db:
        save_random_history(db, seed + 100)
        user_id = save_random_history(db, seed)
        expected = from_every_set(db, user_id)
        assert len(expected) > 5
        assert answer(db, user_id) == expected
        for block in training_blocks(db, user_id).blocks:
            assert answer(db, user_id, block.id) == from_every_set(
                db, user_id, block.start_date, block.end_date or date.max
            )


def test_a_long_history_is_not_read_set_by_set(monkeypatch):
    looked_at = []

    def counting(item):
        looked_at.append(item)
        return is_pr_eligible(item)

    monkeypatch.setattr(tracker, "is_pr_eligible", counting)
    with SessionLocal() as db:
        user_id = make_user("regular")
        press, squat = (
            Exercise(user_id=user_id, name=name, category="push", muscle_group="Chest")
            for name in ("Press", "Bodyweight squat")
        )
        for days in range(0, 1200, 4):
            movements = [
                WorkoutMovement(
                    exercise=lift,
                    order_index=place,
                    sets=[WorkoutSet(order_index=n, weight_kg=weight, reps=5) for n in range(3)],
                )
                for place, (lift, weight) in enumerate([(press, 60), (squat, 0)])
            ]
            db.add(
                TrainingWorkout(
                    user_id=user_id,
                    name="Regular session",
                    workout_date=date.today() - timedelta(days=days),
                    category="push",
                    movements=movements,
                )
            )
        db.commit()
        summaries = answer(db, user_id)
    assert [summary["session_count"] for summary in summaries] == [300, 300]
    # Every fourth day of eight weeks, both ends included. Without a weight there is no trend, so
    # only the last day is read.
    assert [len(summary["trend"]) for summary in summaries] == [15, 0]
    assert len(looked_at) == (15 + 1) * 3


def test_a_session_of_warm_ups_does_not_hide_the_latest_estimate():
    with SessionLocal() as db:
        user_id = make_user("careful")
        lift = Exercise(user_id=user_id, name="Press", category="push", muscle_group="Chest")
        # The same day, and in the order the sessions are compared in, the warm-up comes last.
        for workout_id, warmup in (("a", False), ("b", True)):
            movement = WorkoutMovement(
                exercise=lift,
                order_index=0,
                sets=[WorkoutSet(order_index=0, weight_kg=60, reps=30, warmup=warmup)],
            )
            db.add(
                TrainingWorkout(
                    id=workout_id,
                    user_id=user_id,
                    name="Session",
                    workout_date=date.today(),
                    category="push",
                    movements=[movement],
                )
            )
        db.commit()
        [summary] = answer(db, user_id)
        assert [summary] == from_every_set(db, user_id)
    assert (summary["session_count"], summary["latest_estimated_1rm"]) == (1, 120)


def test_lifts_come_in_the_order_they_were_first_trained():
    """Within a day too, whichever session was saved first."""
    with SessionLocal() as db:
        user_id = make_user("orderly")
        lifts = {
            name: Exercise(user_id=user_id, name=name, category="push", muscle_group="Chest")
            for name in ("Evening", "Morning second", "Morning first")
        }
        for hour, names in ((18, ["Evening"]), (8, ["Morning first", "Morning second"])):
            db.add(
                TrainingWorkout(
                    user_id=user_id,
                    name="Session",
                    workout_date=date.today(),
                    category="push",
                    created_at=datetime(2026, 1, 1, hour),
                    movements=[
                        WorkoutMovement(
                            exercise=lifts[name],
                            order_index=place,
                            sets=[WorkoutSet(order_index=0, weight_kg=60, reps=5)],
                        )
                        for place, name in enumerate(names)
                    ],
                )
            )
            db.commit()
        order = [lifts[name].id for name in ("Morning first", "Morning second", "Evening")]
        assert [summary["exercise_id"] for summary in answer(db, user_id)] == order


def test_the_answer_follows_every_kind_of_save(client):
    """Nothing is carried over from the answer before a save, wherever in the history it lands."""
    lifts = [item for item in client.get("/api/exercises").json() if item["kind"] == "strength"]
    bench, curl = (lift["id"] for lift in lifts[:2])
    today = date.today()

    def session(days, weight, *exercises):
        return {
            "name": "Session",
            "workout_date": str(today - timedelta(days=days)),
            "category": "push",
            "movements": [
                {"exercise_id": lift, "sets": [{"weight_kg": weight, "reps": 5}]}
                for lift in exercises
            ],
        }

    def check(block_id=None):
        with SessionLocal() as db:
            user_id = db.scalar(select(User.id))
            blocks = training_blocks(db, user_id).blocks
            expected = from_every_set(db, user_id)
            assert client.get("/api/progress").json() == expected
            for block in blocks:
                assert client.get("/api/progress", params={"block_id": block.id}).json() == (
                    from_every_set(db, user_id, block.start_date, block.end_date or date.max)
                )
            return {item["exercise_id"]: item for item in expected}

    def save(method, path, body=None):
        response = client.request(method, path, json=body)
        assert response.status_code < 300, response.text
        return response.json() if response.content else None

    assert check() == {}
    row, own_lift = (
        save("POST", "/api/exercises", {"name": name, "category": "pull", "muscle_group": "Lats"})
        for name in ("Landmine Row", "My own row")
    )
    row = row["id"]
    old = save("POST", "/api/workouts", session(300, 50, bench, row))
    save("POST", "/api/workouts", session(290, 60, bench))
    check()
    recent = save("POST", "/api/workouts", session(20, 70, row, bench))
    assert len(check()[bench]["trend"]) == 1
    # Without a weight there is no estimate, so the chart stays at the sessions before.
    empty = save("POST", "/api/workouts", session(0, 0, bench))
    assert check()[bench]["latest_estimated_1rm"] is None
    assert check()[bench]["trend"][-1]["date"] == recent["workout_date"]
    block = save(
        "POST",
        "/api/training-blocks",
        {"name": "Block", "start_date": str(today - timedelta(days=295))},
    )
    check()
    save("PUT", f"/api/workouts/{old['id']}", session(299, 55, bench, curl))
    check()
    save("PUT", f"/api/workouts/{old['id']}", session(25, 55, bench, curl))
    assert len(check()[bench]["trend"]) == 2
    save("PUT", f"/api/workouts/{recent['id']}", session(200, 70, row, bench))
    check()
    save("DELETE", f"/api/workouts/{old['id']}")
    assert len(check()[bench]["trend"]) == 1
    save("DELETE", f"/api/workouts/{empty['id']}")
    check()
    save("POST", f"/api/exercises/{row}/merge", {"target_exercise_id": own_lift["id"]})
    assert check().keys() == {bench, own_lift["id"]}
    save("DELETE", f"/api/training-blocks/{block['blocks'][0]['id']}")
    check()


def test_an_assisted_lift_keeps_its_chart_when_its_latest_sets_have_no_estimate():
    """Its last sessions name no bodyweight, so the chart still ends at the one before them."""
    with SessionLocal() as db:
        user_id = make_user("assisted")
        lift = Exercise(
            user_id=user_id, name="Assisted Pull-Up", category="pull", muscle_group="Lats"
        )
        for days, bodyweight in ((120, 80), (100, 80), (70, 80), (10, None), (0, None)):
            movement = WorkoutMovement(
                exercise=lift,
                order_index=0,
                sets=[WorkoutSet(order_index=0, weight_kg=20, reps=5, bodyweight_kg=bodyweight)],
            )
            db.add(
                TrainingWorkout(
                    user_id=user_id,
                    name="Session",
                    workout_date=date.today() - timedelta(days=days),
                    category="pull",
                    movements=[movement],
                )
            )
        db.commit()
        [summary] = answer(db, user_id)
        assert [summary] == from_every_set(db, user_id)
    assert len(summary["trend"]) == 3


@pytest.mark.parametrize(
    "without_estimate",
    [
        {"weight_kg": 60, "reps": 31},
        {"weight_kg": 60, "reps": 5, "failed": True, "target_reps": 6},
        {"weight_kg": 60, "reps": 5, "failed": True, "target_reps": None},
        {"weight_kg": 60, "reps": 5, "set_type": SetType.DROP},
        {"weight_kg": 0, "reps": 5},
    ],
)
def test_a_later_set_without_an_estimate_does_not_shorten_the_chart(without_estimate):
    """The chart covers the eight weeks up to the latest estimate, not up to the latest set."""
    counted = {"weight_kg": 60, "reps": 5, "failed": True, "target_reps": 5}
    with SessionLocal() as db:
        user_id = make_user("charted")
        lift = Exercise(user_id=user_id, name="Bench", category="push", muscle_group="Chest")
        for days_ago, values in ((116, counted), (60, counted), (0, without_estimate)):
            db.add(
                TrainingWorkout(
                    user_id=user_id,
                    name="Session",
                    workout_date=date.today() - timedelta(days=days_ago),
                    category="push",
                    movements=[
                        WorkoutMovement(
                            exercise=lift, order_index=0, sets=[WorkoutSet(order_index=0, **values)]
                        )
                    ],
                )
            )
            db.commit()
        (summary,) = answer(db, user_id)
        assert (summary["session_count"], len(summary["trend"])) == (3, 2)
