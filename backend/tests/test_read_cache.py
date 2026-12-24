"""The conditional-read foundation: write tracing, keys, ETags and the bounded cache."""

from __future__ import annotations

import random
from datetime import date

import pytest
from conftest import make_user
from sqlalchemy import delete, insert, select, text, update

from app import read_cache
from app.database import SessionLocal, engine
from app.models import (
    Exercise,
    ExerciseMuscleContribution,
    Friendship,
    LiveWorkout,
    MuscleRole,
    PersonalRecord,
    ProfileBorderUnlock,
    ServerSetting,
    TrainingWorkout,
    User,
    UserSession,
    UserSetting,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutReaction,
    WorkoutSet,
)
from app.training_metrics import rebuild_personal_records


def generation(user_id: str) -> tuple[int, int, int]:
    return read_cache.generations.of(user_id)


def moved(before: tuple[int, int, int], after: tuple[int, int, int]) -> set[str]:
    names = ("everyone", "social", "account")
    return {name for name, old, new in zip(names, before, after, strict=True) if old != new}


def workout_for(db, user_id: str) -> TrainingWorkout:
    exercise = Exercise(
        user_id=user_id,
        name=f"Press {user_id[:4]}",
        category=WorkoutCategory.PUSH,
        muscle_group="Chest",
        equipment="Barbell",
    )
    workout = TrainingWorkout(
        user_id=user_id,
        name="Push",
        workout_date=date(2026, 1, 5),
        category=WorkoutCategory.PUSH,
    )
    movement = WorkoutMovement(exercise=exercise, order_index=0)
    movement.sets = [WorkoutSet(order_index=0, weight_kg=60, reps=5, completed=True)]
    workout.movements = [movement]
    db.add(workout)
    return workout


def test_saving_traces_child_rows_to_their_owner_only():
    owner, other = make_user("owner"), make_user("other")
    before_owner, before_other = generation(owner), generation(other)
    with SessionLocal() as db:
        workout = workout_for(db, owner)
        db.commit()
        workout_id = workout.id
    assert moved(before_owner, generation(owner)) == {"account"}
    assert generation(other) == before_other

    # A set changed on its own, in a new session: traced through its movement and workout.
    before = generation(owner)
    with SessionLocal() as db:
        item = db.query(WorkoutSet).one()
        item.reps = 6
        db.commit()
    assert moved(before, generation(owner)) == {"account"}

    # Deleting the workout cascades to its children; still only the owner.
    before, before_other = generation(owner), generation(other)
    with SessionLocal() as db:
        db.delete(db.get(TrainingWorkout, workout_id))
        db.commit()
    assert moved(before, generation(owner)) == {"account"}
    assert generation(other) == before_other


def test_unchanged_dirty_objects_and_rollbacks_move_nothing():
    owner = make_user("owner")
    with SessionLocal() as db:
        db.add(UserSetting(user_id=owner, key="preferred_weight_unit", value="kg"))
        db.commit()
    before = generation(owner)
    with SessionLocal() as db:
        setting = db.get(UserSetting, (owner, "preferred_weight_unit"))
        setting.value = "kg"  # the same value: no UPDATE
        db.commit()
    assert generation(owner) == before
    with SessionLocal() as db:
        db.get(UserSetting, (owner, "preferred_weight_unit")).value = "lb"
        db.flush()
        db.rollback()
    assert generation(owner) == before


def test_bookkeeping_writes_are_ignored():
    owner = make_user("owner")
    before = generation(owner)
    with SessionLocal() as db:
        user = db.get(User, owner)
        user.last_active_at = read_cache_now()
        db.add(UserSetting(user_id=owner, key="tip_state", value="{}"))
        db.add(
            LiveWorkout(
                user_id=owner,
                device_id="phone",
                name="Push",
                kind="strength",
                started_at=read_cache_now(),
                expires_at=read_cache_now(),
            )
        )
        db.commit()
    with SessionLocal() as db:
        db.execute(delete(UserSession).where(UserSession.user_id == owner))
        db.commit()
    assert generation(owner) == before


def read_cache_now():
    from app.models import utc_now

    return utc_now()


def test_account_and_relationship_rows_move_the_social_generation():
    owner, other = make_user("owner"), make_user("other")
    before = generation(owner)
    with SessionLocal() as db:
        db.get(User, owner).display_name = "Renamed"
        db.commit()
    assert moved(before, generation(owner)) == {"social", "account"}

    before_owner, before_other = generation(owner), generation(other)
    first, second = sorted((owner, other))
    with SessionLocal() as db:
        db.add(
            Friendship(
                member_a_id=first, member_b_id=second, requested_by_id=owner, status="pending"
            )
        )
        db.commit()
    assert moved(before_owner, generation(owner)) == {"social", "account"}
    assert moved(before_other, generation(other)) == {"social", "account"}


def test_a_reaction_moves_the_reactor_and_the_workout_owner():
    owner, other = make_user("owner"), make_user("other")
    with SessionLocal() as db:
        workout = workout_for(db, owner)
        db.commit()
        workout_id = workout.id
    before_owner, before_other = generation(owner), generation(other)
    with SessionLocal() as db:
        db.add(WorkoutReaction(workout_id=workout_id, user_id=other, reaction="like"))
        db.commit()
    assert "account" in moved(before_owner, generation(owner))
    assert "account" in moved(before_other, generation(other))


def test_statements_are_traced_by_their_account_filter():
    owner, other = make_user("owner"), make_user("other")
    before_owner, before_other = generation(owner), generation(other)
    with SessionLocal() as db:
        db.execute(
            insert(ProfileBorderUnlock).values(
                [
                    {"user_id": owner, "border_key": "first", "unlocked_on": date(2026, 1, 1)},
                    {"user_id": owner, "border_key": "second", "unlocked_on": date(2026, 1, 2)},
                ]
            )
        )
        db.commit()
    assert moved(before_owner, generation(owner)) == {"account"}
    assert generation(other) == before_other

    before_owner = generation(owner)
    with SessionLocal() as db:
        db.execute(
            update(ProfileBorderUnlock)
            .where(ProfileBorderUnlock.user_id == owner, ProfileBorderUnlock.border_key == "first")
            .values(unlocked_on=date(2026, 1, 3))
        )
        db.commit()
    assert moved(before_owner, generation(owner)) == {"account"}
    assert generation(other) == before_other

    # A statement that changes nothing moves nothing.
    before_owner = generation(owner)
    with SessionLocal() as db:
        db.execute(delete(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id == other))
        db.commit()
    assert generation(owner) == before_owner


def test_untraceable_and_shared_writes_move_every_account():
    owner = make_user("owner")
    before = generation(owner)
    # No account filter.
    with SessionLocal() as db:
        db.execute(update(UserSetting).values(value="x").where(UserSetting.key == "nothing"))
        db.add(ServerSetting(key="allow_registration", value="false"))
        db.commit()
    assert moved(before, generation(owner)) == {"everyone"}

    # A shared (unclaimed) exercise's muscles, written through the ORM.
    before = generation(owner)
    with SessionLocal() as db:
        shared = Exercise(
            user_id=None,
            name="Shared",
            category=WorkoutCategory.PUSH,
            muscle_group="Chest",
            equipment="Cable",
        )
        db.add(shared)
        db.flush()
        db.add(
            ExerciseMuscleContribution(
                exercise_id=shared.id,
                muscle_name="Chest",
                role=MuscleRole.PRIMARY,
                contribution_factor=1,
            )
        )
        db.commit()
    assert "everyone" in moved(before, generation(owner))

    # Raw SQL, and writes on a connection outside any session.
    before = generation(owner)
    with SessionLocal() as db:
        db.execute(
            text("UPDATE user_settings SET value = 'kg' WHERE key = 'preferred_weight_unit'")
        )
        db.execute(text("INSERT INTO server_settings (key, value) VALUES ('x', 'y')"))
        db.commit()
    assert moved(before, generation(owner)) == {"everyone"}
    before = generation(owner)
    with engine.begin() as connection:
        connection.execute(delete(ServerSetting.__table__))
    assert moved(before, generation(owner)) == {"everyone"}


def test_generations_move_before_and_after_the_commit():
    owner = make_user("owner")
    seen = []
    original = read_cache.generations.advance

    def advance(change):
        seen.append(change.users.copy())
        original(change)

    read_cache.generations.advance = advance
    try:
        with SessionLocal() as db:
            db.add(UserSetting(user_id=owner, key="preferred_weight_unit", value="lb"))
            db.commit()
    finally:
        read_cache.generations.advance = original
    assert seen == [{owner}, {owner}]


def answer(body: bytes) -> read_cache.Answer:
    return read_cache.Answer(body, f"about {body[:8]!r}")


def test_cache_is_bounded_and_keeps_one_body_per_slot():
    cache = read_cache.ResponseCache(budget=4000, max_entry=3000)
    noisy = answer(random.Random(1).randbytes(2000))  # doesn't compress: about 2 KB
    cache.put(b"a", "1", noisy)
    assert cache.get(b"a", "1") == noisy
    assert cache.get(b"a", "2") is None
    cache.put(b"a", "2", answer(b"newer"))
    assert cache.get(b"a", "1") is None
    assert cache.get(b"a", "2") == answer(b"newer")
    cache.put(b"b", "1", noisy)
    cache.put(b"c", "1", noisy)
    assert cache.size <= 4000
    assert cache.get(b"a", "2") is None or cache.get(b"b", "1") is None
    assert cache.get(b"c", "1") == noisy
    cache.put(b"huge", "1", answer(random.Random(2).randbytes(4000)))
    assert cache.get(b"huge", "1") is None


def test_bodies_too_large_to_compress_are_not_kept():
    cache = read_cache.ResponseCache(budget=10_000, max_entry=5_000, max_body=1_000)
    cache.put(b"long", "1", answer(b"x" * 1_001))
    assert cache.get(b"long", "1") is None
    assert len(cache) == 0
    cache.put(b"short", "1", answer(b"x" * 1_000))
    assert cache.get(b"short", "1") == answer(b"x" * 1_000)


@pytest.fixture
def cleared_cache():
    read_cache.cache.clear()
    yield read_cache.cache
    read_cache.cache.clear()


# Conditional reads over HTTP -------------------------------------------------------------------

PERSONAL_RECORDS = "/api/personal-records?include_blocks=true&include_fresh_start=true"


def bench_id(client) -> str:
    return next(
        item["id"]
        for item in client.get("/api/exercises").json()
        if item["name"] == "Barbell Bench Press"
    )


def log_bench(client, weight: float, day: str = "2026-01-05") -> dict:
    response = client.post(
        "/api/workouts",
        json={
            "name": "Push",
            "workout_date": day,
            "category": "push",
            "movements": [
                {"exercise_id": bench_id(client), "sets": [{"weight_kg": weight, "reps": 5}]}
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def fresh_etag(client, path: str) -> str:
    response = client.get(path)
    assert response.status_code == 200, response.text
    return response.headers["etag"]


def assert_not_modified(client, path: str, etag: str) -> None:
    response = client.get(path, headers={"If-None-Match": etag})
    assert response.status_code == 304, response.text
    assert response.content == b""
    assert response.headers["etag"] == etag


def test_a_read_answers_304_until_its_data_changes(client, cleared_cache):
    log_bench(client, 100)
    first = client.get(PERSONAL_RECORDS)
    etag = first.headers["etag"]
    assert etag.startswith('W/"')
    assert first.headers["cache-control"] == "private, no-cache"
    assert_not_modified(client, PERSONAL_RECORDS, etag)
    # Without If-None-Match (or with another ETag) the body is sent as before.
    again = client.get(PERSONAL_RECORDS, headers={"If-None-Match": 'W/"stale"'})
    assert again.status_code == 200
    assert again.content == first.content
    assert again.headers["etag"] == etag

    log_bench(client, 110, "2026-01-12")
    changed = client.get(PERSONAL_RECORDS, headers={"If-None-Match": etag})
    assert changed.status_code == 200
    assert changed.headers["etag"] != etag
    assert {row["value"] for row in changed.json()} > {row["value"] for row in first.json()}


def test_if_none_match_is_compared_weakly_and_accepts_lists(client, cleared_cache):
    etag = fresh_etag(client, PERSONAL_RECORDS)
    strong = etag.removeprefix("W/")

    def status(condition: str) -> int:
        return client.get(PERSONAL_RECORDS, headers={"If-None-Match": condition}).status_code

    for condition in (etag, strong, f'"x", {etag}', f'{strong}, "x"', "*"):
        assert status(condition) == 304, condition
    # Anything else, including the shape an earlier release sent, is answered in full.
    key, _, mark = strong.strip('"').partition("-")
    for condition in ("", "x", strong.strip('"'), f'"{key}"', f'"{mark}-{key}"', '"*"'):
        assert status(condition) == 200, condition


def test_personal_records_etag_follows_every_input(client, cleared_cache):
    workout = log_bench(client, 100)
    etags = [fresh_etag(client, PERSONAL_RECORDS)]

    def changes(make_change) -> None:
        assert make_change().status_code < 300
        etag = fresh_etag(client, PERSONAL_RECORDS)
        assert etag not in etags
        etags.append(etag)

    # The display unit, a bodyweight, a block, a fresh start, an edit and a delete.
    preferences = client.get("/api/training-preferences").json()
    changes(
        lambda: client.put(
            "/api/training-preferences", json={**preferences, "preferred_weight_unit": "lb"}
        )
    )
    changes(
        lambda: client.post(
            "/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 80}
        )
    )
    changes(
        lambda: client.post(
            "/api/training-blocks", json={"name": "Base", "start_date": "2026-01-01"}
        )
    )
    changes(
        lambda: client.post("/api/training-blocks/fresh-starts", json={"start_date": "2026-01-02"})
    )
    changes(
        lambda: client.put(
            f"/api/workouts/{workout['id']}",
            json={
                "name": "Push",
                "workout_date": "2026-01-05",
                "category": "push",
                "movements": [
                    {"exercise_id": bench_id(client), "sets": [{"weight_kg": 105, "reps": 5}]}
                ],
            },
        )
    )
    changes(lambda: client.delete(f"/api/workouts/{workout['id']}"))
    assert client.get(PERSONAL_RECORDS).json() == []


def test_the_query_and_the_account_are_part_of_the_key(client, other_client, cleared_cache):
    log_bench(client, 100)
    log_bench(other_client, 80)
    mine = fresh_etag(client, PERSONAL_RECORDS)
    assert fresh_etag(client, "/api/personal-records") != mine
    # Another account never gets a 304 (or a body) for this account's ETag.
    theirs = other_client.get(PERSONAL_RECORDS, headers={"If-None-Match": mine})
    assert theirs.status_code == 200
    assert theirs.headers["etag"] != mine
    assert {row["value"] for row in theirs.json()} == {
        row["value"] for row in other_client.get(PERSONAL_RECORDS).json()
    }
    # And another account's saves leave this account's key alone.
    log_bench(other_client, 90, "2026-01-12")
    assert fresh_etag(client, PERSONAL_RECORDS) == mine


def test_cached_bodies_are_the_bytes_fastapi_sends(client, cleared_cache, monkeypatch):
    log_bench(client, 100)
    client.post("/api/training-blocks", json={"name": "Base", "start_date": "2026-01-01"})
    computed = client.get(PERSONAL_RECORDS)
    cached = client.get(PERSONAL_RECORDS)
    assert len(read_cache.cache) >= 1
    monkeypatch.setattr(
        "app.tracker.conditional_read",
        lambda request, response, db, user, compute: compute(),
    )
    plain = client.get(PERSONAL_RECORDS)
    assert "etag" not in plain.headers
    assert computed.content == cached.content == plain.content
    assert computed.headers["content-type"] == plain.headers["content-type"]


def test_a_new_day_or_process_changes_the_key(client, cleared_cache, monkeypatch):
    log_bench(client, 100)
    etag = fresh_etag(client, PERSONAL_RECORDS)

    class Tomorrow(date):
        @classmethod
        def today(cls):
            return date(2099, 1, 1)

    monkeypatch.setattr(read_cache, "date", Tomorrow)
    assert fresh_etag(client, PERSONAL_RECORDS) != etag
    monkeypatch.undo()
    assert fresh_etag(client, PERSONAL_RECORDS) == etag
    monkeypatch.setattr(read_cache, "PROCESS", "restarted")
    assert fresh_etag(client, PERSONAL_RECORDS) != etag


# Foreign keys from a row with its own account column to rows of the same account. A new foreign
# key fails test_foreign_keys_are_classified until it is added here or, when the referenced row can
# belong to another account, to read_cache.SHARED_REFERENCES.
SAME_ACCOUNT_REFERENCES = {
    ("cardio_sessions", "source_workout_id"),
    ("machine_photos", "exercise_id"),
    ("machine_photos", "merged_into_id"),
    ("personal_records", "exercise_id"),
    ("personal_records", "set_id"),
    ("personal_records", "workout_id"),
    ("training_workouts", "workout_type_id"),
    ("workout_photos", "workout_id"),
    # Train together rows move the social generation, which is part of every key.
    ("train_together_invites", "session_id"),
    ("train_together_members", "session_id"),
    ("train_together_members", "workout_id"),
    # Ignored tables.
    ("youtube_oauth_states", "session_id"),
}


def test_foreign_keys_are_classified():
    from app.database import Base

    unclassified = []
    for table in Base.metadata.sorted_tables:
        keys = [key for key in table.foreign_keys if key.column.table.name != "users"]
        if len(keys) == len(table.foreign_keys):
            continue  # no account column: traced through every foreign key
        for key in keys:
            reference = (table.name, key.parent.name)
            if reference not in read_cache.SHARED_REFERENCES | SAME_ACCOUNT_REFERENCES:
                unclassified.append((*reference, key.column.table.name))
    assert unclassified == []


def test_a_reply_moves_the_author_the_parent_author_and_the_workout_owner():
    from app.models import WorkoutComment

    owner, friend, third = make_user("owner"), make_user("friend"), make_user("third")
    with SessionLocal() as db:
        workout = workout_for(db, owner)
        db.flush()
        parent = WorkoutComment(workout_id=workout.id, user_id=friend, body="Nice")
        db.add(parent)
        db.commit()
        workout_id, parent_id = workout.id, parent.id
    before = {user: generation(user) for user in (owner, friend, third)}
    with SessionLocal() as db:
        db.add(
            WorkoutComment(workout_id=workout_id, user_id=third, parent_id=parent_id, body="Agreed")
        )
        db.commit()
    for user in (owner, friend, third):
        assert "account" in moved(before[user], generation(user)), user


def test_an_archive_restore_moves_every_account(client, other_client):
    # The restore writes through its own connection and clears friends' rows on dropped workouts.
    from test_account_archive import download, send

    log_bench(client, 100)
    archive = download(client)
    before = generation(other_client.user["id"])
    assert send(client, archive).status_code == 200
    assert "everyone" in moved(before, generation(other_client.user["id"]))


def test_rebuilt_records_move_only_their_owner_and_include_unflushed_edits():
    """The rebuild writes records with one insert of the table, which the ORM's flush doesn't
    report; its rows must still move their owner's key, and nobody else's."""
    owner, bystander = make_user("rebuilder"), make_user("bystander")
    with SessionLocal() as db:
        first = workout_for(db, owner)
        db.flush()
        later = TrainingWorkout(
            user_id=owner,
            name="Push",
            workout_date=date(2026, 1, 12),
            category=WorkoutCategory.PUSH,
        )
        later.movements = [
            WorkoutMovement(
                exercise_id=first.movements[0].exercise_id,
                order_index=0,
                sets=[WorkoutSet(order_index=0, weight_kg=70, reps=5, completed=True)],
            )
        ]
        db.add(later)
        db.commit()
        later_set = later.movements[0].sets[0].id
    before, others = generation(owner), generation(bystander)

    with SessionLocal() as db:
        # Nothing stored yet and nothing else written: only the records' insert moves the key.
        rebuild_personal_records(db, owner)
        db.commit()

    assert moved(before, generation(owner)) == {"account"}
    assert moved(others, generation(bystander)) == set()

    def records():
        with SessionLocal() as db:
            return db.execute(
                select(PersonalRecord.set_id, PersonalRecord.normalized_weight).where(
                    PersonalRecord.user_id == owner
                )
            ).all()

    assert records() == [(later_set, 70)]
    with SessionLocal() as db:
        db.get(WorkoutSet, later_set).weight_kg = 80
        rebuild_personal_records(db, owner)
        db.commit()
    assert records() == [(later_set, 80)]
