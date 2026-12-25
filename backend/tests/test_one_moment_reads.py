"""Reads of workouts show one moment, whatever another device saves meanwhile."""

from __future__ import annotations

import sqlite3
from contextvars import ContextVar

import pytest
from conftest import make_user
from fastapi.testclient import TestClient
from sqlalchemy import event, text
from test_exercise_merge import custom, merge, official
from test_sharing import befriend
from test_tracker import upload_machine_photo, workout_payload

from app import read_cache
from app.database import SessionLocal, engine
from app.one_moment import one_moment
from app.tracker import bump_workout_cache_revision, workout_cache_revision

# True in the request being read only: the server's background work makes queries of its own.
reading: ContextVar[bool] = ContextVar("reading", default=False)


class Between:
    """Reads a path while another device's `save` lands just before one of its queries.

    That query is the one numbered `place`, or the first that contains `query`.
    """

    def __init__(self, save, *, place: int | None = None, query: str | None = None) -> None:
        self.save, self.place, self.query = save, place, query
        self.queries = 0
        self.answer = None

    def _before(self, _conn, _cursor, statement, _parameters, _context, _executemany) -> None:
        if not reading.get():
            return
        self.queries += 1
        if self.answer is None and (
            self.queries == self.place or (self.query or "\0") in statement
        ):
            inside = reading.set(False)
            self.answer = self.save()
            reading.reset(inside)

    def get(self, client: TestClient, path: str):
        read_cache.cache.clear()
        event.listen(engine, "before_cursor_execute", self._before)
        inside = reading.set(True)
        try:
            return client.get(path)
        finally:
            reading.reset(inside)
            event.remove(engine, "before_cursor_execute", self._before)


@pytest.fixture
def other_device(client):
    """The same account on another phone."""
    device = TestClient(client.app)
    device.cookies = client.cookies
    yield device
    device.close()


def save_workout(client, exercises: list[dict], **movement) -> dict:
    workout = workout_payload(exercises[0]["id"])
    workout["movements"] = [
        {**workout["movements"][0], "exercise_id": exercise["id"], **movement}
        for exercise in exercises
    ]
    response = client.post("/api/workouts", json=workout)
    assert response.status_code == 201, response.text
    return response.json()


# With each read, the number of merges: more than its queries, so that every gap gets one.
@pytest.mark.parametrize(
    ("path", "merges"),
    [
        ("/api/workouts", 16),
        ("/api/workouts/snapshot?compact=1", 16),
        ("/api/dashboard?compact=1", 40),
    ],
)
def test_a_merge_between_any_two_queries_leaves_the_list_whole(client, other_device, path, merges):
    target = official(client)
    exercises = [custom(client, f"My press {index}") for index in range(merges)]
    for first in range(0, merges, 20):
        save_workout(client, exercises[first : first + 20])

    before = client.get(path).json()
    older = 0
    for place, exercise in enumerate(exercises, start=1):
        gap = Between(lambda source=exercise: merge(other_device, source, target), place=place)
        read = gap.get(client, path)
        if gap.answer is None:
            break
        # The save neither waited for the read nor was refused.
        assert gap.answer.status_code == 200, gap.answer.text
        assert read.status_code == 200, f"query {place}: {read.text}"
        after = client.get(path).json()
        assert after != before
        # Revision, workouts and exercises are all from before the merge, or all from after it.
        assert read.json() in (before, after), f"query {place}"
        older += read.json() == before
        before = after
    assert gap.answer is None, "Add exercises: the read makes more queries than there are merges."
    # The merges that landed after the list's first query.
    assert older >= 8


@pytest.mark.parametrize(
    ("viewer", "path"),
    [
        ("owner", "/api/workouts/snapshot"),
        ("owner", "/api/workouts/{workout}"),
        ("owner", "/api/workouts/export.csv"),
        ("owner", "/api/workouts/export.csv?workout_id={workout}"),
        ("owner", "/api/machine-photos/{photo}/workouts"),
        ("owner", "/api/muscle-volume"),
        ("owner", "/api/workouts/{workout}/border-impact"),
        ("friend", "/api/sharing/profiles/{owner}/workouts"),
        ("friend", "/api/sharing/feed"),
        ("friend", "/api/sharing/timeline"),
        ("friend", "/api/sharing/friends"),
    ],
)
def test_other_reads_of_workouts_survive_a_merge(client, other_client, other_device, viewer, path):
    befriend(client, other_client)
    source = custom(client)
    photo = upload_machine_photo(client, source["id"], "Sample machine", "blue")
    workout = save_workout(client, [source], machine_photo_ids=[photo["id"]])
    reader = client if viewer == "owner" else other_client
    path = path.format(workout=workout["id"], photo=photo["id"], owner=client.user["id"])

    before = reader.get(path)
    gap = Between(
        lambda: merge(other_device, source, official(other_device)),
        # Reads the exercises of the workouts found by the queries before it.
        query="FROM exercises \nWHERE exercises.id IN",
    )
    read = gap.get(reader, path)

    assert gap.answer.status_code == 200, gap.answer.text
    assert read.status_code == before.status_code == 200, read.text
    assert read.text == before.text


@pytest.mark.parametrize(
    ("path", "query"),
    [
        # Reads the workouts of the sets found by the queries before it.
        ("/api/progress/{exercise}", "WHERE training_workouts.id IN"),
        # Reads the sets of the records found by the query before it.
        ("/api/personal-records", "WHERE workout_sets.id IN"),
        ("/api/dashboard", "WHERE training_workouts.id IN"),
    ],
)
def test_other_reads_survive_the_deletion_of_a_workout(client, other_device, path, query):
    exercise = official(client)
    workout = save_workout(client, [exercise])
    path = path.format(exercise=exercise["id"])

    before = client.get(path).json()
    gap = Between(lambda: other_device.delete(f"/api/workouts/{workout['id']}"), query=query)
    read = gap.get(client, path)

    assert gap.answer.status_code == 204, gap.answer.text
    assert read.status_code == 200, read.text
    assert read.json() == before != client.get(path).json()


def test_a_read_of_one_moment_cannot_save():
    user_id = make_user()
    with SessionLocal() as db:

        def save() -> None:
            bump_workout_cache_revision(db, user_id)
            db.flush()

        # Nobody else is saving, so without the check this would pass here and fail in use.
        with pytest.raises(RuntimeError, match="must not save"):
            one_moment(db, save)
    with SessionLocal() as db:
        assert workout_cache_revision(db, user_id) == "0"


def test_one_moment_leaves_an_unfinished_save_alone():
    user_id = make_user()
    with SessionLocal() as db:
        bump_workout_cache_revision(db, user_id)
        db.flush()
        with pytest.raises(sqlite3.OperationalError, match="within a transaction"):
            one_moment(db, lambda: None)
        db.commit()
    with SessionLocal() as db:
        assert workout_cache_revision(db, user_id) != "0"


@pytest.mark.parametrize("fails", [False, True])
def test_one_moment_ends_with_its_read(fails):
    """Not with the request, whose queries after it see what has been saved."""
    user_id = make_user()
    with SessionLocal() as db:

        def read() -> str:
            assert workout_cache_revision(db, user_id) == "0"
            with SessionLocal() as other:
                bump_workout_cache_revision(other, user_id)
                other.commit()
            assert workout_cache_revision(db, user_id) == "0"
            if fails:
                raise LookupError
            return "read"

        if fails:
            with pytest.raises(LookupError):
                one_moment(db, read)
        else:
            assert one_moment(db, read) == "read"

        saved = workout_cache_revision(db, user_id)
        assert saved != "0"
        # The write-ahead log can be emptied, which it cannot while anyone reads an older moment.
        with engine.connect() as connection:
            assert connection.execute(text("PRAGMA wal_checkpoint(TRUNCATE)")).first()[0] == 0
        # The same connection saves again.
        bump_workout_cache_revision(db, user_id)
        db.commit()
        assert workout_cache_revision(db, user_id) != saved
