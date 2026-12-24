"""An import runs beside everybody else's requests: reads go on, saves are never lost or doubled.

Sample data only. Imports are held half-way with events, so nothing here depends on timing.
"""

from __future__ import annotations

import ast
import asyncio
import itertools
import json
import random
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager, suppress
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import pytest
from conftest import TEST_INVITE_CODE, create_session, register_user, upload
from fastapi.testclient import TestClient
from sqlalchemy import event, func, select, text, update
from sqlalchemy.exc import OperationalError
from test_account_archive import download, send
from test_active_workouts import PATH as LIVE_WORKOUT
from test_active_workouts import draft
from test_csv_import_safety import csv_file, row
from test_sharing import befriend, share
from test_workout_auto_save import enable, prepared, put, save_due, stored
from test_workout_reactions import log_workout
from test_workout_save_sessions import payload_for

from app import account_archive, accounts, database, tracker
from app.auth import LAST_SEEN_WRITE_INTERVAL, as_utc
from app.config import get_settings
from app.database import (
    REQUEST_SESSION_LIMIT,
    Base,
    ImportLane,
    SessionLocal,
    engine,
    import_lane,
)
from app.models import (
    ActiveWorkoutSync,
    AppSetting,
    BodyMeasurement,
    CardioSession,
    Clip,
    Exercise,
    LiveWorkout,
    PushSubscription,
    TrainingWorkout,
    User,
    UserSession,
    WorkoutComment,
    WorkoutReaction,
)
from app.presence import hub

IMPORT = "/api/workouts/import"
PREVIEW = "/api/workouts/import/preview"
PUSH = "/api/notifications/push"
# Long enough for a busy machine; only a request that is stuck ever waits for it.
STUCK_SECONDS = 20


def import_file(client, content: bytes, url: str = IMPORT):
    return client.post(url, data={"source": "gym"}, files={"file": ("h.csv", content, "text/csv")})


def assert_busy(response) -> None:
    assert response.status_code == 503, response.text
    error = response.json()["error"]
    assert error["code"] == "database_busy"
    assert "Try again" in error["message"]
    assert int(response.headers["Retry-After"]) > 0


@pytest.fixture
def one_server(client, other_client):
    """Both members on one event loop, as on the real server (tests start one per client)."""
    other_client.portal = client.portal
    return client, other_client


@pytest.fixture
def people():
    with ThreadPoolExecutor(max_workers=16) as pool:
        yield pool


def eventually(true) -> bool:
    end = time.monotonic() + STUCK_SECONDS
    while not true() and time.monotonic() < end:
        time.sleep(0.01)
    return true()


@contextmanager
def held_import(monkeypatch, function: str = "plan_import"):
    """Holds each import once it is inside `function`, until `release` is set."""
    entered, release = threading.Event(), threading.Event()
    original = getattr(tracker, function)

    def hold(*args, **kwargs):
        entered.set()
        assert release.wait(STUCK_SECONDS)
        return original(*args, **kwargs)

    monkeypatch.setattr(tracker, function, hold)
    try:
        yield entered, release
    finally:
        release.set()
        monkeypatch.setattr(tracker, function, original)


@pytest.fixture
def impatient():
    """Connections give up on another save after a moment instead of 8 s, for this test only."""

    def hurry(connection, *_):
        connection.execute("PRAGMA busy_timeout = 50")

    engine.dispose()
    event.listen(engine, "connect", hurry)
    yield
    event.remove(engine, "connect", hurry)
    engine.dispose()


@contextmanager
def another_save_under_way():
    """Holds the write lock from outside the app, as another process or a long restore would."""
    with closing(sqlite3.connect(get_settings().database_path, isolation_level=None)) as writer:
        writer.execute("BEGIN IMMEDIATE")
        try:
            yield
        finally:
            writer.execute("ROLLBACK")


def count(model) -> int:
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(model))


@pytest.mark.parametrize(
    ("function", "url", "content"),
    [
        ("plan_import", IMPORT, csv_file(row())),
        ("plan_import", PREVIEW, csv_file(row())),
        (
            "import_body_measurements",
            "/api/body-measurements/import",
            b"Date,Weight (kg)\n2026-01-02,80\n",
        ),
    ],
)
def test_other_members_keep_reading_while_a_file_is_worked_on(
    one_server, people, monkeypatch, function, url, content
):
    importer, reader = one_server
    with held_import(monkeypatch, function) as (entered, release):
        importing = people.submit(import_file, importer, content, url)
        assert entered.wait(STUCK_SECONDS)
        for path in ("/api/auth/me", "/api/dashboard", "/api/exercises", "/api/profile/unlocks"):
            answer = people.submit(reader.get, path).result(STUCK_SECONDS)
            assert answer.status_code == 200, answer.text
        # The importing member's other screens, too.
        assert people.submit(importer.get, "/api/workouts").result(STUCK_SECONDS).json() == []
        assert not importing.done()
        release.set()
        assert importing.result(STUCK_SECONDS).status_code in (200, 201)


def test_saves_wait_for_an_import_without_slowing_reads_and_then_go_through(
    one_server, people, monkeypatch
):
    importer, saver = one_server
    # More than the server has request turns.
    days = [f"2026-11-{day}" for day in range(10, 10 + 2 * REQUEST_SESSION_LIMIT)]
    monkeypatch.setattr(database, "SAVE_WAIT_SECONDS", STUCK_SECONDS)
    with held_import(monkeypatch) as (entered, release):
        importing = people.submit(import_file, importer, csv_file(row()))
        assert entered.wait(STUCK_SECONDS)
        saving = [
            people.submit(
                saver.post,
                "/api/body-measurements",
                json={"measurement_date": day, "weight_kg": 84},
            )
            for day in days
        ]
        waiting = importer.portal.call(import_lane.on_this_loop)
        assert eventually(lambda: waiting.saves_waiting == len(days))
        assert people.submit(saver.get, "/api/auth/me").result(STUCK_SECONDS).status_code == 200
        assert not any(save.done() for save in saving)
        release.set()
        assert importing.result(STUCK_SECONDS).json()["workouts_created"] == 1
        assert {save.result(STUCK_SECONDS).status_code for save in saving} == {200}
    kept = saver.get("/api/body-measurements").json()
    assert sorted(item["measurement_date"] for item in kept) == days


def test_a_save_refused_during_a_long_import_can_be_sent_again(one_server, people, monkeypatch):
    importer, saver = one_server
    monkeypatch.setattr(database, "SAVE_WAIT_SECONDS", 0.2)
    workout = payload_for(saver, str(uuid4()))
    with held_import(monkeypatch) as (entered, release):
        importing = people.submit(import_file, importer, csv_file(row()))
        assert entered.wait(STUCK_SECONDS)
        for _ in range(2):
            assert_busy(
                people.submit(saver.post, "/api/workouts", json=workout).result(STUCK_SECONDS)
            )
        assert count(TrainingWorkout) == 0
        release.set()
        assert importing.result(STUCK_SECONDS).status_code == 201
    for _ in range(2):  # The app's retry, and a repeat of it.
        assert saver.post("/api/workouts", json=workout).status_code == 201
    assert len(saver.get("/api/workouts").json()) == 1


def test_files_are_worked_on_one_at_a_time(one_server, people, monkeypatch):
    importer, other = one_server
    content = csv_file(row(), row(exercise="Barbell Back Squat"))
    running, most, lock = [], [], threading.Lock()
    original = tracker.plan_import

    def counted(*args, **kwargs):
        with lock:
            running.append(1)
            most.append(len(running))
        try:
            return original(*args, **kwargs)
        finally:
            with lock:
                running.pop()

    monkeypatch.setattr(tracker, "plan_import", counted)
    # The same person twice (a double tap), somebody else, and somebody reviewing a file.
    answers = [
        future.result(STUCK_SECONDS)
        for future in [
            people.submit(import_file, importer, content),
            people.submit(import_file, importer, content),
            people.submit(import_file, other, content),
            people.submit(import_file, other, content, PREVIEW),
        ]
    ]
    assert [answer.status_code for answer in answers] == [201, 201, 201, 200]
    assert max(most) == 1 and len(most) == 4
    created = sorted(answer.json()["workouts_created"] for answer in answers[:2])
    assert created == [0, 1]
    assert answers[2].json()["workouts_created"] == 1
    assert len(importer.get("/api/workouts").json()) == 1
    assert len(other.get("/api/workouts").json()) == 1


def test_a_file_waits_while_another_is_being_reviewed(one_server, people, monkeypatch):
    """A review saves nothing, so only the turn keeps two files out of memory at once."""
    importer, other = one_server
    with held_import(monkeypatch) as (entered, release):
        reviewing = people.submit(import_file, importer, csv_file(row()), PREVIEW)
        assert entered.wait(STUCK_SECONDS)
        entered.clear()
        importing = people.submit(import_file, other, csv_file(row()))
        assert not entered.wait(0.5)
        # Nothing is being saved, so saves need not wait.
        weigh_in = {"measurement_date": "2026-11-24", "weight_kg": 84}
        saving = people.submit(importer.post, "/api/body-measurements", json=weigh_in)
        assert saving.result(STUCK_SECONDS).status_code == 200
        assert not reviewing.done()
        release.set()
        assert reviewing.result(STUCK_SECONDS).json()["workouts_to_create"] == 1
        assert importing.result(STUCK_SECONDS).json()["workouts_created"] == 1


def test_an_import_never_comes_between_the_two_saves_of_a_restore(one_server, people, monkeypatch):
    """The data is replaced first and its records are worked out in a second save."""
    restorer, importer = one_server
    import_file(restorer, csv_file(row(80), row(90, day="2026-07-18")))
    records = restorer.get("/api/personal-records").json()
    archive = download(restorer)
    replaced, finish = threading.Event(), threading.Event()
    original = account_archive.rebuild_personal_records

    def hold(*args):
        replaced.set()
        assert finish.wait(STUCK_SECONDS)
        return original(*args)

    monkeypatch.setattr(account_archive, "rebuild_personal_records", hold)
    with held_import(monkeypatch) as (entered, release):
        restoring = people.submit(send, restorer, archive)
        assert replaced.wait(STUCK_SECONDS)
        importing = people.submit(import_file, importer, csv_file(row()))
        assert not entered.wait(0.5)
        # Anybody else's saves carry on.
        weigh_in = {"measurement_date": "2026-11-24", "weight_kg": 84}
        saving = people.submit(importer.post, "/api/body-measurements", json=weigh_in)
        assert saving.result(STUCK_SECONDS).status_code == 200
        finish.set()
        assert restoring.result(STUCK_SECONDS).status_code == 200
        release.set()
        assert importing.result(STUCK_SECONDS).json()["workouts_created"] == 1
    assert records
    assert len(restorer.get("/api/personal-records").json()) == len(records)


def test_a_restore_sent_during_an_import_waits_for_it(one_server, people, monkeypatch):
    restorer, importer = one_server
    import_file(restorer, csv_file(row(80), row(90, day="2026-07-18")))
    archive = download(restorer)
    monkeypatch.setattr(database, "SAVE_WAIT_SECONDS", 0.1)
    with held_import(monkeypatch) as (entered, release):
        importing = people.submit(import_file, importer, csv_file(row()))
        assert entered.wait(STUCK_SECONDS)
        restoring = people.submit(send, restorer, archive)
        time.sleep(0.5)  # Longer than a save may wait here.
        assert not restoring.done()
        release.set()
        assert importing.result(STUCK_SECONDS).status_code == 201
        assert restoring.result(STUCK_SECONDS).status_code == 200
    assert restorer.get("/api/personal-records").json()


def test_requests_that_save_nothing_are_answered_during_an_import(one_server, people, monkeypatch):
    """The import holds the database here, so one that did save something would be refused."""
    importer, other = one_server
    timers = importer.app.state.rest_timer_notifications
    scheduled, cancelled = [], []
    monkeypatch.setattr(timers, "schedule", lambda **timer: scheduled.append(timer["timer_id"]))
    monkeypatch.setattr(timers, "cancel", lambda **timer: cancelled.append(timer["timer_id"]))
    phone = {"endpoint": "https://web.push.apple.com/phone"}
    keys = {"p256dh": "public-key", "auth": "auth-key"}
    assert other.post(f"{PUSH}/subscriptions", json=phone | keys).status_code == 204
    archive = {"file": ("relay-archive.zip", download(other), "application/zip")}
    not_a_picture = {"file": ("run.txt", b"5 km", "text/plain")}
    timer = phone | {"timer_id": "timer-1"}
    requests = [
        ("PUT", f"{PUSH}/rest-timer", {"json": timer | {"delay_seconds": 90}}, 204),
        ("POST", f"{PUSH}/rest-timer/cancel", {"json": timer}, 204),
        ("POST", "/api/account-archive/preview", {"files": archive}, 200),
        ("POST", "/api/cardio/scan", {"files": not_a_picture}, 422),
    ]
    assert {path for _, path, *_ in requests} == database.READ_ONLY_POSTS
    with held_import(monkeypatch) as (entered, release):
        importing = people.submit(import_file, importer, csv_file(row()))
        assert entered.wait(STUCK_SECONDS)
        for method, path, content, expected in requests:
            answer = people.submit(other.request, method, path, **content).result(STUCK_SECONDS)
            assert answer.status_code == expected, answer.text
        assert scheduled == cancelled == ["timer-1"]
        assert not importing.done()
        release.set()
        assert importing.result(STUCK_SECONDS).status_code == 201


async def settled() -> None:
    """Lets every task that can run get as far as it can."""
    for _ in range(10):
        await asyncio.sleep(0)


def test_saves_that_waited_go_before_the_next_import():
    async def run():
        lane, order, release = ImportLane(), [], asyncio.Event()
        clock = asyncio.get_running_loop().time

        async def importing(name):
            async with lane.turn(saves=True):
                order.append((name, clock()))
                await release.wait()

        async def saving():
            await lane.wait_to_save()
            order.append(("save", clock()))

        first = asyncio.create_task(importing("first import"))
        await settled()
        rest = [asyncio.create_task(importing("second import")), asyncio.create_task(saving())]
        await settled()
        assert [name for name, _ in order] == ["first import"]
        release.set()
        await asyncio.gather(first, *rest)
        return order

    order = asyncio.run(run())
    assert [name for name, _ in order] == ["first import", "save", "second import"]
    # Saves also need the time to take the database before the import does. Without it, the next
    # import refuses them, and while they wait they hold the turns that everybody's reads need.
    assert order[2][1] - order[1][1] > 0.4


def test_a_cancelled_import_or_save_leaves_the_lane_free():
    async def run():
        lane = ImportLane()

        async def importing():
            async with lane.turn(saves=True):
                await asyncio.Event().wait()

        tasks = [asyncio.create_task(importing()) for _ in range(2)]
        await settled()
        tasks.append(asyncio.create_task(lane.wait_to_save()))
        await settled()
        # The one waiting for its turn, the save, and the one at work.
        for task in (tasks[1], tasks[2], tasks[0]):
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        assert lane.on_this_loop().saves_waiting == 0
        await lane.wait_to_save()
        async with lane.turn(saves=True):
            pass

    asyncio.run(asyncio.wait_for(run(), STUCK_SECONDS))


def test_every_kind_of_save_is_refused_whole_and_saved_once_when_sent_again(
    client, other_client, impatient
):
    """The database is held by somebody else, so each answer must be one the apps send again."""
    share(client)
    share(other_client)
    befriend(client, other_client)
    friend_workout = log_workout(client, "Leg day", 0)["id"]
    run = {"session_date": "2026-11-24", "activity_type": "Running", "duration_minutes": 30}
    saves = [
        ("POST", "/api/workouts", payload_for(other_client, str(uuid4())), TrainingWorkout),
        ("PUT", LIVE_WORKOUT, {"draft": draft(), "base": None, "revision": 0}, ActiveWorkoutSync),
        (
            "POST",
            f"/api/sharing/workouts/{friend_workout}/comments",
            {"body": "Great session!"},
            WorkoutComment,
        ),
        (
            "PUT",
            f"/api/sharing/workouts/{friend_workout}/reaction",
            {"reaction": "fire"},
            WorkoutReaction,
        ),
        (
            "POST",
            "/api/body-measurements",
            {"measurement_date": "2026-11-24", "weight_kg": 84},
            BodyMeasurement,
        ),
        ("POST", "/api/cardio", run, CardioSession),
    ]
    before = [count(model) for *_, model in saves]
    with another_save_under_way():
        for method, path, body, _ in saves:
            assert_busy(other_client.request(method, path, json=body))
    assert [count(model) for *_, model in saves] == before
    for method, path, body, _ in saves:
        assert other_client.request(method, path, json=body).status_code in (200, 201), path
    assert [count(model) for *_, model in saves] == [number + 1 for number in before]


def test_a_clip_that_could_not_be_recorded_leaves_no_file(client, fake_upload, impatient):
    session = create_session(client)["id"]
    folder = get_settings().uploads_dir / session
    with another_save_under_way():
        assert_busy(upload(client, session, "clip-1", 0))
    assert list(folder.iterdir()) == []
    assert upload(client, session, "clip-1", 0).status_code == 200
    assert len(list(folder.iterdir())) == 1


def test_a_clip_refused_at_its_last_step_leaves_no_file(client, fake_upload, monkeypatch):
    session = create_session(client)["id"]
    folder = get_settings().uploads_dir / session

    def disk_full(*_):
        raise OperationalError("INSERT", {}, sqlite3.OperationalError("database or disk is full"))

    event.listen(Clip, "before_insert", disk_full)
    try:
        with pytest.raises(OperationalError, match="disk is full"):
            upload(client, session, "clip-1", 0)
    finally:
        event.remove(Clip, "before_insert", disk_full)
    assert list(folder.iterdir()) == []
    assert upload(client, session, "clip-1", 0).status_code == 200


NEWCOMER = {
    "username": "newcomer",
    "password": "sample-data-only-1",
    "display_name": "Newcomer",
    "invite_code": TEST_INVITE_CODE,
}


def rows() -> dict[str, list]:
    """Everything the database holds."""
    with engine.connect() as connection:
        return {
            table.name: sorted(map(repr, connection.execute(select(table))))
            for table in Base.metadata.sorted_tables
        }


def busy(*_):
    raise OperationalError("INSERT", {}, sqlite3.OperationalError("database is locked"))


@contextmanager
def fault_at(number: int):
    """Refuses one statement of the next request, counted from 0; set once it has done so."""
    refused, statements = threading.Event(), itertools.count()

    def refuse(*_):
        # Requests run in these threads; the app's background work does not.
        if threading.current_thread().name.startswith("AnyIO") and next(statements) == number:
            refused.set()
            busy()

    event.listen(engine, "before_cursor_execute", refuse)
    try:
        yield refused
    finally:
        event.remove(engine, "before_cursor_execute", refuse)


@contextmanager
def another_save_from(statement: str):
    """Another process's save, which takes the database at its first chance from `statement` on."""
    waiting = False

    def try_now(_, __, sql, *___):
        nonlocal waiting
        waiting = waiting or sql.startswith(statement)
        if waiting and not writer.in_transaction:
            with suppress(sqlite3.OperationalError):
                writer.execute("BEGIN IMMEDIATE")

    path = get_settings().database_path
    with closing(
        sqlite3.connect(path, timeout=0, isolation_level=None, check_same_thread=False)
    ) as writer:
        event.listen(engine, "before_cursor_execute", try_now)
        try:
            yield writer
        finally:
            event.remove(engine, "before_cursor_execute", try_now)


@pytest.mark.parametrize(
    ("module", "step"),
    [
        (tracker, "seed_muscle_mappings"),
        (accounts, "seed_sample_workouts"),
        (accounts, "seed_sample_body_measurements"),
        (accounts, "rebuild_personal_records"),
    ],
)
def test_a_refused_sign_up_leaves_nothing_behind(client, monkeypatch, module, step):
    """Or its name would be taken when it is sent again, by an account that lacks something."""

    monkeypatch.setattr(client.app.state.settings, "seed_sample_data", True)
    before, told = rows(), []
    with monkeypatch.context() as refused:
        refused.setattr(module, step, busy)
        refused.setattr(hub, "friend_activity", told.append)
        answer = client.post("/api/auth/register", json=NEWCOMER)
    assert_busy(answer)
    assert rows() == before
    assert not answer.cookies
    assert told == []
    assert client.post("/api/auth/register", json=NEWCOMER).status_code == 201
    with SessionLocal() as db:
        exercises = (
            select(func.count()).select_from(Exercise).join(User, User.id == Exercise.user_id)
        )
        newcomers, first = (
            db.scalar(exercises.where(User.username == name)) for name in ("newcomer", "owner")
        )
    assert newcomers == first > 0


def test_refused_sample_seed_leaves_registration_retryable(client, monkeypatch, impatient):
    """Another save finds no gap between the account and its sample data."""
    monkeypatch.setattr(client.app.state.settings, "seed_sample_data", True)
    before = rows()
    with another_save_from("INSERT INTO users") as other:
        assert_busy(client.post("/api/auth/register", json=NEWCOMER))
        assert other.in_transaction
    assert rows() == before

    # From the account's first row on, the other save waits until the sign-up is complete.
    with another_save_from("INSERT INTO profile_sharing") as other:
        answer = client.post("/api/auth/register", json=NEWCOMER)
        assert answer.status_code == 201, answer.text
        assert not other.in_transaction
        other.execute("BEGIN IMMEDIATE")
    assert (count(User), count(TrainingWorkout), count(BodyMeasurement)) == (2, 5, 3)
    assert count(CardioSession) == 1


def test_a_sign_up_is_refused_whole_or_not_at_all(client, fixture_password_hash, monkeypatch):
    """Refused at each statement in turn, including any that would come after its commit."""
    # Twenty sign-ups: hashing each time, which is not tested here, would take most of the test.
    monkeypatch.setattr(accounts, "hash_password", lambda _: fixture_password_hash)
    before = rows()
    for number in itertools.count():
        with fault_at(number) as fault:
            answer = client.post("/api/auth/register", json=NEWCOMER)
        if not fault.is_set():
            break
        assert_busy(answer)
        assert rows() == before, number
    assert answer.status_code == 201, answer.text
    assert number > 10


def test_a_notice_that_fails_does_not_fail_a_stored_sign_up(client, monkeypatch, caplog):
    def fail(*_):
        raise ValueError("no such window")

    monkeypatch.setattr(hub, "training_revision_changed", fail)
    answer = client.post("/api/auth/register", json=NEWCOMER)
    assert answer.status_code == 201, answer.text
    assert "Could not tell open windows" in caplog.text


def test_a_refused_first_sign_up_claims_nothing(anonymous_client, monkeypatch):
    """The first account takes over data from before accounts, or leaves all of it as it was."""

    monkeypatch.setattr(anonymous_client.app.state.settings, "seed_sample_data", True)
    with SessionLocal() as db:
        db.add(BodyMeasurement(measurement_date=date(2026, 1, 5), weight_kg=80))
        db.add(AppSetting(key="weekly_goal", value="4"))
        db.commit()
    before = rows()
    with monkeypatch.context() as refused:
        refused.setattr(accounts, "rebuild_personal_records", busy)
        assert_busy(anonymous_client.post("/api/auth/register", json=NEWCOMER))
    assert rows() == before
    answer = anonymous_client.post("/api/auth/register", json=NEWCOMER)
    assert answer.status_code == 201, answer.text
    assert answer.json()["is_admin"] is True
    with SessionLocal() as db:
        own = db.scalars(select(BodyMeasurement.user_id).where(BodyMeasurement.weight_kg == 80))
        assert own.all() == [answer.json()["id"]]


def test_a_browser_that_registers_twice_at_once_is_registered_once(one_server, people):
    client, _ = one_server
    both = threading.Barrier(2)
    phone = {"endpoint": "https://web.push.apple.com/phone", "p256dh": "key", "auth": "auth"}

    def meet(_, __, statement, *___):
        # Both have looked and found nothing by now. The second try of one of them updates.
        if statement.startswith("INSERT INTO push_subscriptions"):
            both.wait(STUCK_SECONDS)

    event.listen(engine, "before_cursor_execute", meet)
    try:
        sending = [
            people.submit(client.post, f"{PUSH}/subscriptions", json=phone) for _ in range(2)
        ]
        assert [answer.result(STUCK_SECONDS).status_code for answer in sending] == [204, 204]
    finally:
        event.remove(engine, "before_cursor_execute", meet)
    assert count(PushSubscription) == 1


def train(client, seed: int, refused: list) -> None:
    """A random but repeatable list of imports, undos and saves, sent the way the apps send them."""
    rng = random.Random(seed)
    exercises = {item["name"]: item["id"] for item in client.get("/api/exercises").json()}

    def send(method: str, path: str, **content):
        while True:
            answer = client.request(method, path, **content)
            if answer.status_code != 503:
                assert answer.status_code < 300, answer.text
                return answer
            refused.append(path)

    for step in range(14):
        action = rng.choice(
            ("import", "import", "undo", "workout", "workout", "weigh-in", "delete")
        )
        day = f"2026-0{rng.randint(1, 3)}-{rng.randint(10, 28)}"
        if action == "import":
            # Few enough days that files overlap with each other and with logged workouts.
            rows = [
                row(rng.randint(40, 60) * 2, day=f"2026-02-{rng.randint(10, 18)}", exercise=name)
                for name in rng.choices(["Bench Press", "Barbell Row", "Own Press"], k=12)
            ]
            files = {"file": ("h.csv", csv_file(*rows), "text/csv")}
            send("POST", IMPORT, data={"source": "gym"}, files=files)
        elif action == "undo":
            for batch in send("GET", f"{IMPORT}/batches").json()[:1]:
                send("DELETE", f"{IMPORT}/batches/{batch['id']}")
        elif action == "workout":
            sets = [{"weight_kg": rng.randint(40, 120), "reps": rng.randint(1, 12)}]
            workout = {
                "client_session_id": str(uuid4()),
                "name": f"Session {step}",
                "workout_date": day,
                "category": "push",
                "movements": [{"exercise_id": exercises["Barbell Bench Press"], "sets": sets}],
            }
            for _ in range(rng.randint(1, 2)):
                send("POST", "/api/workouts", json=workout)
        elif action == "weigh-in":
            weigh_in = {"measurement_date": day, "weight_kg": rng.randint(80, 90)}
            send("POST", "/api/body-measurements", json=weigh_in)
        else:
            for workout in send("GET", "/api/workouts").json()[:1]:
                send("DELETE", f"/api/workouts/{workout['id']}")


# Differ between two accounts that did the same things.
OWN = ("id", "_at", "revision")


def everything(client) -> list:
    """The account's training as its screens show it, without ids and times of saving."""

    def shared(value):
        if isinstance(value, dict):
            return {key: shared(item) for key, item in value.items() if not key.endswith(OWN)}
        return [shared(item) for item in value] if isinstance(value, list) else value

    paths = ("workouts", "body-measurements", "personal-records", "exercises", "dashboard")
    found = [shared(client.get(f"/api/{path}").json()) for path in paths]
    # Two sessions of one day may be listed in either order.
    return [
        sorted(json.dumps(item, sort_keys=True) for item in answer)
        if isinstance(answer, list)
        else answer["history"]
        for answer in found
    ]


@pytest.mark.parametrize("seed", [1, 2, 3])
def test_two_members_at_once_end_with_what_each_alone_ends_with(
    one_server, people, monkeypatch, seed
):
    alone = []
    for number in range(2):
        with closing(TestClient(one_server[0].app)) as one:
            register_user(one, f"alone{number}")
            train(one, seed * 10 + number, [])
            alone.append(everything(one))

    # Now both at once, and with saves refused after a moment instead of after 8 s.
    monkeypatch.setattr(database, "SAVE_WAIT_SECONDS", 0.01)
    monkeypatch.setattr(database, "IMPORT_GAP_SECONDS", 0.05)
    refused = []
    together = [
        people.submit(train, member, seed * 10 + number, refused)
        for number, member in enumerate(one_server)
    ]
    for training in together:
        training.result(6 * STUCK_SECONDS)
    assert [everything(member) for member in one_server] == alone
    assert alone[0] != alone[1]


def test_an_import_refused_by_another_save_changes_nothing(client, impatient):
    with another_save_under_way():
        assert_busy(import_file(client, csv_file(row())))
    assert count(TrainingWorkout) == 0
    assert import_file(client, csv_file(row())).json()["workouts_created"] == 1


def test_another_database_error_is_still_an_error(client, monkeypatch):
    def broken(*_):
        with SessionLocal() as db:
            db.execute(text("SELECT * FROM no_such_table"))

    monkeypatch.setattr("app.main.auto_save_minutes", broken)
    with pytest.raises(OperationalError, match="no such table"):
        client.get("/api/workout-auto-save")


def test_opening_the_app_never_waits_for_somebody_elses_save(client):
    """A request notes when the account was last active; that note can wait for the next one."""
    long_ago = datetime.now(UTC) - 2 * LAST_SEEN_WRITE_INTERVAL

    def seen() -> datetime:
        with SessionLocal() as db:
            return as_utc(db.scalar(select(UserSession.last_seen_at)))

    with SessionLocal() as db:
        db.execute(update(UserSession).values(last_seen_at=long_ago))
        db.commit()
    started = time.monotonic()
    with another_save_under_way():
        answer = client.get("/api/auth/me")
    assert answer.status_code == 200 and answer.json()["id"] == client.user["id"]
    assert time.monotonic() - started < database.BUSY_TIMEOUT_SECONDS / 2
    assert seen() == long_ago
    assert client.get("/api/auth/me").status_code == 200
    assert seen() > long_ago
    # The connection it used still waits for its turn when it carries a save.
    with engine.connect() as connection:
        waits = connection.exec_driver_sql("PRAGMA busy_timeout").scalar()
    assert waits == database.BUSY_TIMEOUT_SECONDS * 1000


def test_a_sign_in_due_for_renewal_is_renewed_once_the_database_is_free(client):
    soon = datetime.now(UTC) + timedelta(days=1)
    with SessionLocal() as db:
        db.execute(update(UserSession).values(expires_at=soon))
        db.commit()
    with another_save_under_way():
        answer = client.get("/api/auth/me")
    # No new cookie for an expiry that was not stored.
    assert answer.status_code == 200 and "set-cookie" not in answer.headers
    assert "set-cookie" in client.get("/api/auth/me").headers


def test_an_expired_sign_in_is_refused_while_the_database_is_held(client):
    with SessionLocal() as db:
        db.execute(update(UserSession).values(expires_at=datetime.now(UTC) - timedelta(days=1)))
        db.commit()
    with another_save_under_way():
        assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_auto_save_keeps_a_workout_it_could_not_save_yet(client, impatient):
    enable(client)
    value = draft()
    put(client, value, autoSave=prepared(client, value))
    with another_save_under_way():
        assert save_due(client) == []
    assert stored(client).auto_save is not None
    assert [saved.name for saved in save_due(client)] == ["Upper body"]
    assert len(client.get("/api/workouts").json()) == 1


def test_a_presence_report_is_stored_when_the_app_repeats_it(client, impatient):
    now = datetime.now(UTC)
    report = {
        "type": "state",
        "device": "phone",
        "visible": True,
        "workout": {
            "name": "Upper body",
            "kind": "strength",
            "started_at": now.isoformat(),
            "expires_at": (now + timedelta(hours=2)).isoformat(),
        },
    }
    with client.websocket_connect("/api/presence/ws") as socket:
        with another_save_under_way():
            socket.send_json(report)
            # Answered in order, so the report above has been dealt with: the socket stays open.
            socket.send_json({"type": "session"})
            assert socket.receive_json()["type"] == "session"
        assert count(LiveWorkout) == 0
        socket.send_json(report)
        socket.send_json({"type": "session"})
        assert socket.receive_json()["type"] == "session"
        assert count(LiveWorkout) == 1


def test_nothing_saves_on_the_event_loop():
    """A save can wait 8 s for the database. On the loop, everybody would wait with it."""
    saving = []
    for path in sorted(Path(database.__file__).parent.glob("*.py")):
        for function in ast.walk(ast.parse(path.read_text())):
            if isinstance(function, ast.AsyncFunctionDef):
                saving += [
                    f"{path.name}: {function.name}"
                    for node in own_nodes(function)
                    if isinstance(node, ast.Attribute) and node.attr in ("commit", "flush")
                ]
    assert saving == []


def own_nodes(function: ast.AsyncFunctionDef):
    """The nodes of a coroutine, without the functions defined inside it."""
    waiting = list(function.body)
    while waiting:
        node = waiting.pop()
        yield node
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)):
            waiting += ast.iter_child_nodes(node)
