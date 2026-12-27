"""Regression tests for backend query-count, indexing, caching, and WebSocket revision push."""

from __future__ import annotations

import gc
from datetime import date, timedelta
from itertools import product

from fastapi.testclient import TestClient
from sqlalchemy import event, select, text

from app import main
from app.database import SessionLocal, engine
from app.models import (
    CommentNotification,
    Exercise,
    ExerciseKind,
    Friendship,
    ProfileSharing,
    SetType,
    TrainingWorkout,
    User,
    WorkoutCategory,
    WorkoutComment,
    WorkoutMovement,
    WorkoutSet,
)
from app.sharing import ACCEPTED, PUBLIC, member_pair
from app.tracker import (
    build_heatmap,
    sync_all_workout_cardio_sessions,
    weekly_sets,
    workout_cache_revision,
    workout_options,
    workouts_between,
)
from app.training_metrics import (
    is_working_set,
    muscle_volume,
    summary_workouts,
    working_set_rows,
)
from app.workout_types import workout_type_catalog


class SqlCounter:
    """Counts SQL statements executed against SQLite inside a block."""

    def __init__(self) -> None:
        self.statements: list[str] = []

    def _before(self, _conn, _cursor, statement, _parameters, _context, _executemany) -> None:
        self.statements.append(statement)

    def __enter__(self) -> SqlCounter:
        event.listen(engine, "before_cursor_execute", self._before)
        return self

    def __exit__(self, *_args) -> None:
        event.remove(engine, "before_cursor_execute", self._before)

    @property
    def count(self) -> int:
        return len(self.statements)


def _create_member(client: TestClient, username: str, display_name: str) -> dict:
    response = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "display_name": display_name,
            "password": "StrongPassword123!",
            "invite_code": "test-invite-code",
        },
    )
    assert response.status_code == 201, response.text
    login = client.post(
        "/api/auth/login",
        json={"username": username, "password": "StrongPassword123!", "session": "token"},
    )
    assert login.status_code == 200, login.text
    client.headers["Authorization"] = f"Bearer {login.json()['session_token']}"
    return response.json()


def test_list_exercises_eager_loads_muscle_contributions(client: TestClient) -> None:
    """Exercise catalogue must not issue one query per exercise for muscle_contributions."""
    with SqlCounter() as counter:
        response = client.get("/api/exercises")
    assert response.status_code == 200
    exercises = response.json()
    assert len(exercises) >= 30
    assert any(item["muscle_set_credits"] for item in exercises)
    # Auth + exercises + selectin(muscle_contributions) + selectin(partial_set_weeks) + settings.
    assert counter.count <= 12, f"Expected <=12 SQL queries, got {counter.count}"


def test_performance_indexes_exist_and_are_used() -> None:
    """Composite SQLite indexes exist and are chosen by SQLite's query planner."""
    expected = {
        "ix_training_workouts_user_date",
        "ix_workout_movements_exercise_workout",
        "ix_movement_machine_photos_photo_movement",
        "ix_cardio_sessions_user_date",
        "ix_comment_notifications_recipient_created",
    }
    with SessionLocal() as db:
        found = {
            row[0]
            for row in db.execute(text("SELECT name FROM sqlite_master WHERE type = 'index'")).all()
        }
        assert expected.issubset(found)

        plan_workouts = " ".join(
            row[3]
            for row in db.execute(
                text(
                    "EXPLAIN QUERY PLAN SELECT id FROM training_workouts "
                    "WHERE user_id = 'u1' AND workout_date >= '2026-01-01' "
                    "ORDER BY workout_date DESC, created_at DESC"
                )
            ).all()
        )
        assert "ix_training_workouts_user_date" in plan_workouts

        plan_movements = " ".join(
            row[3]
            for row in db.execute(
                text(
                    "EXPLAIN QUERY PLAN SELECT workout_id FROM workout_movements "
                    "WHERE exercise_id = 'e1'"
                )
            ).all()
        )
        assert "ix_workout_movements_exercise_workout" in plan_movements


def test_notifications_and_comments_batch_queries_and_preserve_visibility(
    client: TestClient,
) -> None:
    """20 comment notifications must stay bounded in SQL count and obey visibility/blocks."""
    owner_id = client.get("/api/auth/me").json()["id"]
    exercises = client.get("/api/exercises").json()
    strength = next(item for item in exercises if item["kind"] == "strength")

    created = client.post(
        "/api/workouts",
        json={
            "name": "Push session",
            "workout_date": str(date.today()),
            "category": "push",
            "movements": [
                {
                    "exercise_id": strength["id"],
                    "sets": [{"reps": 8, "weight_kg": 80, "completed": True}],
                }
            ],
        },
    )
    assert created.status_code == 201
    workout_id = created.json()["id"]

    with TestClient(client.app) as friend_client:
        friend = _create_member(friend_client, "commentfriend", "Comment Friend")
        friend_id = friend["id"]
        with SessionLocal() as db:
            for uid in (owner_id, friend_id):
                sharing = db.get(ProfileSharing, uid)
                if sharing is None:
                    db.add(ProfileSharing(user_id=uid, visibility=PUBLIC))
                else:
                    sharing.visibility = PUBLIC
            a_id, b_id = member_pair(owner_id, friend_id)
            db.add(
                Friendship(
                    member_a_id=a_id,
                    member_b_id=b_id,
                    requested_by_id=owner_id,
                    status=ACCEPTED,
                )
            )
            for idx in range(20):
                comment = WorkoutComment(
                    workout_id=workout_id,
                    user_id=friend_id,
                    body=f"Nice lift #{idx}",
                )
                db.add(comment)
                db.flush()
                db.add(
                    CommentNotification(
                        comment_id=comment.id,
                        recipient_id=owner_id,
                        actor_id=friend_id,
                        kind="comment",
                    )
                )
            db.commit()

    with SqlCounter() as counter:
        notices_res = client.get("/api/sharing/notifications")
    assert notices_res.status_code == 200
    notices = notices_res.json()
    assert len(notices["comments"]) == 20
    # Previously ~306 SQL queries; batched resolution keeps this small and constant.
    assert counter.count <= 25, f"Expected <=25 SQL queries, got {counter.count}"

    with SqlCounter() as comment_counter:
        comments_res = client.get(f"/api/sharing/workouts/{workout_id}/comments")
    assert comments_res.status_code == 200
    assert comments_res.json()["total"] == 20
    assert len(comments_res.json()["items"]) == 20
    assert comment_counter.count <= 20, f"Expected <=20 SQL queries, got {comment_counter.count}"

    # A friend going private doesn't take back what they wrote on the owner's workout: the owner
    # must be able to see and delete it (test_comment_visibility.py). A block hides it at once.
    with SessionLocal() as db:
        db.get(ProfileSharing, friend_id).visibility = "private"
        db.commit()
    assert len(client.get("/api/sharing/notifications").json()["comments"]) == 20
    assert client.post(f"/api/sharing/blocks/{friend_id}").status_code == 204
    hidden_notices = client.get("/api/sharing/notifications").json()
    assert hidden_notices["comments"] == []


def test_shared_profile_photo_etag_304_and_revocation(client: TestClient) -> None:
    """Shared profile photos support conditional 304 after auth, and still 404 once private."""
    from io import BytesIO

    from PIL import Image

    buf = BytesIO()
    Image.new("RGB", (64, 64), color=(20, 120, 220)).save(buf, format="PNG")
    buf.seek(0)

    owner_id = client.get("/api/auth/me").json()["id"]
    with TestClient(client.app) as friend_client:
        friend = _create_member(friend_client, "photofriend", "Photo Friend")
        friend_id = friend["id"]
        upload = friend_client.put(
            "/api/profile/photo",
            files={"file": ("avatar.png", buf.getvalue(), "image/png")},
        )
        assert upload.status_code == 200
        with SessionLocal() as db:
            for uid in (owner_id, friend_id):
                sharing = db.get(ProfileSharing, uid)
                if sharing is None:
                    db.add(ProfileSharing(user_id=uid, visibility=PUBLIC))
                else:
                    sharing.visibility = PUBLIC
            db.commit()

        first = client.get(f"/api/sharing/profiles/{friend_id}/photo")
        assert first.status_code == 200
        etag = first.headers.get("etag")
        assert etag
        assert first.headers.get("cache-control") == "private, no-cache"

        cached = client.get(
            f"/api/sharing/profiles/{friend_id}/photo", headers={"If-None-Match": etag}
        )
        assert cached.status_code == 304

        # Going private must refuse even when the client sends the matching ETag.
        with SessionLocal() as db:
            db.get(ProfileSharing, friend_id).visibility = "private"
            db.commit()
        revoked = client.get(
            f"/api/sharing/profiles/{friend_id}/photo", headers={"If-None-Match": etag}
        )
        assert revoked.status_code == 404


def test_shared_consistency_matches_build_heatmap_exactly(client: TestClient) -> None:
    """Lightweight shared_consistency projection must match build_heatmap day for day."""
    user_id = client.get("/api/auth/me").json()["id"]
    exercises = client.get("/api/exercises").json()
    strength = next(item for item in exercises if item["kind"] == "strength")
    cardio = next(item for item in exercises if item["kind"] == "cardio")

    custom_type = client.post(
        "/api/workout-types", json={"name": "Hypertrophy", "color": "#ff5500"}
    ).json()

    today = date.today()
    for payload in [
        {
            "name": "Mixed day",
            "workout_date": str(today - timedelta(days=2)),
            "category": "other",
            "workout_type_id": custom_type["id"],
            "movements": [
                {
                    "exercise_id": strength["id"],
                    "sets": [
                        {"reps": 8, "weight_kg": 70, "completed": True, "warmup": True},
                        {"reps": 8, "weight_kg": 90, "completed": True},
                    ],
                },
                {
                    "exercise_id": cardio["id"],
                    "sets": [{"duration_seconds": 600, "completed": True}],
                },
            ],
        },
        {
            "name": "Pull day",
            "workout_date": str(today - timedelta(days=1)),
            "category": "pull",
            "movements": [
                {
                    "exercise_id": strength["id"],
                    "sets": [{"reps": 10, "weight_kg": 60, "completed": True}],
                }
            ],
        },
    ]:
        res = client.post("/api/workouts", json=payload)
        assert res.status_code == 201, res.text

    profile = client.get(f"/api/sharing/profiles/{user_id}").json()
    actual = profile["consistency"]["heatmap"]

    with SessionLocal() as db:
        workouts = list(
            db.scalars(
                select(TrainingWorkout)
                .where(TrainingWorkout.user_id == user_id, TrainingWorkout.is_sample.is_(False))
                .order_by(TrainingWorkout.workout_date, TrainingWorkout.created_at.desc())
                .options(*workout_options())
            )
        )
        expected_days = build_heatmap(workouts, [], workout_type_catalog(db, user_id))
        for day in expected_days:
            day.workouts = []
        expected = [day.model_dump(mode="json") for day in expected_days]

    assert actual == expected


def test_preferences_and_body_measurement_skip_unrelated_pr_rebuilds(
    client: TestClient, monkeypatch
) -> None:
    """Changing rest/goals or check-in notes/body-fat must not trigger rebuild_personal_records."""
    import app.tracker as tracker_module

    rebuilds = 0

    def spy(name):
        real = getattr(tracker_module, name)

        def counted(*args, **kwargs):
            nonlocal rebuilds
            rebuilds += 1
            return real(*args, **kwargs)

        monkeypatch.setattr(tracker_module, name, counted)

    # Weigh-ins bring records up to date with refresh_records_after_weigh_in.
    spy("rebuild_personal_records")
    spy("refresh_records_after_weigh_in")

    # Initial weigh-in DOES rebuild PRs (new bodyweight history point).
    today = str(date.today())
    res = client.post(
        "/api/body-measurements",
        json={"measurement_date": today, "weight_kg": 80.0, "body_fat_pct": 15.0, "notes": "am"},
    )
    assert res.status_code == 200
    assert rebuilds == 1

    # Editing notes & body_fat with unchanged weight_kg skips rebuild_personal_records.
    res = client.post(
        "/api/body-measurements",
        json={
            "measurement_date": today,
            "weight_kg": 80.0,
            "body_fat_pct": 14.5,
            "notes": "edited",
        },
    )
    assert res.status_code == 200
    assert rebuilds == 1

    # Changing weight_kg DOES rebuild PRs.
    res = client.post(
        "/api/body-measurements",
        json={
            "measurement_date": today,
            "weight_kg": 79.2,
            "body_fat_pct": 14.5,
            "notes": "edited",
        },
    )
    assert res.status_code == 200
    assert rebuilds == 2

    # Updating default rest time / goals without changing unit skips rebuild AND bumps revision.
    user_id = client.get("/api/auth/me").json()["id"]
    with SessionLocal() as db:
        before_rev = workout_cache_revision(db, user_id)
    prefs = client.get("/api/training-preferences").json()
    prefs["default_rest_seconds"] = 120
    res = client.put("/api/training-preferences", json=prefs)
    assert res.status_code == 200
    assert rebuilds == 2
    with SessionLocal() as db:
        after_rev = workout_cache_revision(db, user_id)
    assert after_rev != before_rev

    # Changing weight unit DOES rebuild PRs.
    prefs["preferred_weight_unit"] = "lb" if prefs["preferred_weight_unit"] == "kg" else "kg"
    res = client.put("/api/training-preferences", json=prefs)
    assert res.status_code == 200
    assert rebuilds == 3


def test_training_revision_pushes_over_presence_websocket_after_commit(client: TestClient) -> None:
    """Saving a workout pushes an additive training_revision event to the account's open socket."""
    exercises = client.get("/api/exercises").json()
    strength = next(item for item in exercises if item["kind"] == "strength")
    with client.websocket_connect("/api/presence/ws") as ws:
        res = client.post(
            "/api/workouts",
            json={
                "name": "Socket Push Check",
                "workout_date": str(date.today()),
                "category": "upper",
                "movements": [
                    {
                        "exercise_id": strength["id"],
                        "sets": [{"reps": 5, "weight_kg": 100, "completed": True}],
                    }
                ],
            },
        )
        assert res.status_code == 201
        expected_revision = res.headers["X-Workout-Revision"]
        # Also active_workout and the account's own friend_activity hint, in any order.
        messages = [ws.receive_json() for _ in range(3)]
        assert {"type": "training_revision", "revision": expected_revision} in messages


def test_sync_all_workout_cardio_sessions_batches_lookups(client: TestClient) -> None:
    """Startup cardio sync must not issue one CardioSession query per strength workout."""
    exercises = client.get("/api/exercises").json()
    strength = next(item for item in exercises if item["kind"] == "strength")
    user_id = client.get("/api/auth/me").json()["id"]
    with SessionLocal() as db:
        exercise = db.get(Exercise, strength["id"])
        assert exercise is not None and exercise.kind == ExerciseKind.STRENGTH
        for day_offset in range(25):
            workout = TrainingWorkout(
                user_id=user_id,
                name=f"Strength {day_offset}",
                workout_date=date.today() - timedelta(days=day_offset),
                category=WorkoutCategory.PUSH,
            )
            movement = WorkoutMovement(exercise_id=exercise.id, order_index=0)
            movement.sets.append(WorkoutSet(order_index=0, reps=8, weight_kg=80, completed=True))
            workout.movements.append(movement)
            db.add(workout)
        db.commit()

    with SessionLocal() as db:
        with SqlCounter() as counter:
            sync_all_workout_cardio_sessions(db, user_id=user_id)
        # Batched: workouts + eager options + 1 existing CardioSession query + 1 prefs query.
        assert counter.count <= 15, f"Expected <=15 SQL queries, got {counter.count}"


def test_rollback_discards_pending_revision_and_exercise_creation_bumps_revision(
    client: TestClient,
) -> None:
    """Rolled-back bumps must never push WS events; creating an exercise must bump revision."""
    from app.presence import hub as presence_hub
    from app.tracker import bump_workout_cache_revision

    user_id = client.get("/api/auth/me").json()["id"]
    sent: list[tuple[str, str]] = []
    original = presence_hub.training_revision_changed

    def capture(uid: str, rev: str) -> None:
        sent.append((uid, rev))

    presence_hub.training_revision_changed = capture  # type: ignore[method-assign]
    try:
        with SessionLocal() as db:
            bump_workout_cache_revision(db, user_id)
            db.rollback()
        assert sent == []

        before = client.get("/api/workouts/revision").json()["revision"]
        created = client.post(
            "/api/exercises",
            json={
                "name": "Cable Reverse Fly",
                "category": "pull",
                "muscle_group": "Shoulders",
                "equipment": "Cable",
            },
        )
        assert created.status_code == 201, created.text
        after = client.get("/api/workouts/revision").json()["revision"]
        assert after != before
        assert any(uid == user_id and rev == after for uid, rev in sent)
    finally:
        presence_hub.training_revision_changed = original  # type: ignore[method-assign]


def test_working_set_rows_match_is_working_set(client: TestClient) -> None:
    """The dashboard asks the database for working sets; the rest of the app asks the object."""
    exercise_id = client.get("/api/exercises").json()[0]["id"]
    kinds = list(product((True, False), (True, False), SetType, (True, False), (None, 0, 1)))
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id))
        movement = WorkoutMovement(exercise_id=exercise_id, order_index=0)
        movement.sets = [
            WorkoutSet(
                order_index=index,
                completed=completed,
                warmup=warmup,
                set_type=set_type,
                failed=failed,
                reps=reps,
            )
            for index, (completed, warmup, set_type, failed, reps) in enumerate(kinds)
        ]
        db.add(
            TrainingWorkout(
                user_id=user_id,
                name="Every kind of set",
                workout_date=date(2026, 1, 1),
                category="push",
                movements=[movement],
            )
        )
        db.commit()
        by_row = set(db.scalars(select(WorkoutSet.order_index).where(working_set_rows())))
        by_object = {
            item.order_index for item in db.scalars(select(WorkoutSet)) if is_working_set(item)
        }
    assert 0 < len(by_row) < len(kinds)
    assert by_row == by_object


def test_summary_rows_total_as_saved_workouts_do(client: TestClient) -> None:
    """Dashboard totals and the calendar read plain rows (``summary_workouts``); they must come
    out as they do from the saved workout objects."""
    exercises = {item["name"]: item["id"] for item in client.get("/api/exercises").json()}
    bench, row, running = (
        exercises[name] for name in ("Barbell Bench Press", "Barbell Row", "Running")
    )
    working = {"weight_kg": 60, "reps": 8, "rpe": 9}
    warmup = {"weight_kg": 20, "reps": 10, "set_type": "warmup"}
    missed = {"weight_kg": 90, "reps": 0, "failed": True}
    today = date(2026, 3, 18)
    for days_ago, movements in (
        (0, [(bench, [warmup, working, missed]), (row, [working, working])]),
        (0, [(running, [{"duration_seconds": 1800, "distance_km": 5}])]),
        (6, [(row, [working]), (bench, [{**working, "set_type": "drop"}])]),
        (20, [(bench, [warmup, working])]),
    ):
        response = client.post(
            "/api/workouts",
            json={
                "name": f"{days_ago} days ago",
                "category": "push",
                "workout_date": (today - timedelta(days=days_ago)).isoformat(),
                "movements": [
                    {"exercise_id": exercise_id, "sets": sets} for exercise_id, sets in movements
                ],
            },
        )
        assert response.status_code == 201, response.text

    with SessionLocal() as db:
        user_id = db.scalar(select(TrainingWorkout.user_id))
        saved = workouts_between(db, user_id)
        summary = summary_workouts(db, user_id)
        assert [workout.id for workout in summary] == [workout.id for workout in saved]
        catalog = workout_type_catalog(db, user_id)

        def totals(workouts):
            return (
                build_heatmap(workouts, [], catalog),
                [weekly_sets(workouts, today, weeks_ago=weeks) for weeks in range(4)],
                muscle_volume(workouts, today - timedelta(days=27), today),
            )

        assert totals(summary) == totals(saved)
        assert totals(summary)[2]
        window = summary_workouts(db, user_id, today - timedelta(days=6), today - timedelta(days=1))
        assert [workout.name for workout in window] == ["6 days ago"]


def test_startup_objects_leave_the_garbage_collectors_searches(monkeypatch) -> None:
    frozen = gc.get_freeze_count()
    thresholds = gc.get_threshold()
    gc.unfreeze()
    try:
        main.settle_garbage_collector()
        settled = gc.get_freeze_count()
        assert settled > 10_000
        assert gc.get_threshold()[0] == main.GARBAGE_THRESHOLD
        assert gc.isenabled()
        # Another app in the same process does not add to them.
        kept = [[] for _ in range(1000)]
        main.settle_garbage_collector()
        assert gc.get_freeze_count() <= settled
        del kept
    finally:
        gc.set_threshold(*thresholds)
        if not frozen:
            gc.unfreeze()
