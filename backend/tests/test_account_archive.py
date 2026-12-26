from __future__ import annotations

import io
import json
import os
import sqlite3
import subprocess
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from test_auth import named, upload_photo
from test_sharing import befriend, share
from test_workout_reactions import log_workout

from app import account_archive
from app.account_archive import (
    ACCOUNT_CHANGED,
    BUSY,
    DAMAGED,
    OTHER_ACCOUNT,
    OTHER_VERSION,
    SAFETY_TRIES,
    one_at_a_time,
)
from app.account_backups import BACKUP_DATABASE, MANIFEST, backup_folder, sha256_of
from app.accounts import delete_account
from app.config import get_settings
from app.database import POOL_SIZE, Base, SessionLocal, engine
from app.models import AccountBackup, MachinePhoto, User
from app.presence import hub

BACKEND = Path(__file__).parents[1]
ROOT = BACKEND.parent


def download(test_client) -> bytes:
    response = test_client.get("/api/account-archive")
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "application/zip"
    assert "attachment" in response.headers["content-disposition"]
    assert response.headers["cache-control"] == "no-store"
    return response.content


def send(test_client, archive: bytes, action: str = "restore"):
    return test_client.post(
        f"/api/account-archive/{action}",
        files={"file": ("relay-archive.zip", archive, "application/zip")},
    )


def error_message(response) -> str:
    return response.json()["error"]["message"]


def workout_names(test_client) -> list[str]:
    return sorted(item["name"] for item in test_client.get("/api/workouts").json())


def rebuild(archive: bytes, tmp_path: Path, change) -> bytes:
    """Unpack an archive, let ``change`` alter its folder, then repack with a valid manifest.

    This is what a crafted upload looks like: every file matches its manifest entry.
    """
    folder = tmp_path / "crafted"
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        bundle.extractall(folder)
    change(folder)
    manifest_path = folder / MANIFEST
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["files"] = [
        {
            "path": path.relative_to(folder).as_posix(),
            "size": path.stat().st_size,
            "sha256": sha256_of(path),
        }
        for path in sorted(item for item in folder.rglob("*") if item.is_file())
        if path != manifest_path
    ]
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    return repack(folder)


def repack(folder: Path, extra: dict[str, bytes] | None = None) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as bundle:
        for path in sorted(item for item in folder.rglob("*") if item.is_file()):
            bundle.write(path, path.relative_to(folder).as_posix())
        for name, data in (extra or {}).items():
            bundle.writestr(name, data)
    return buffer.getvalue()


def edit_database(sql: str, *parameters):
    def change(folder: Path) -> None:
        with closing(sqlite3.connect(folder / BACKUP_DATABASE)) as connection:
            connection.execute(sql, parameters)
            connection.commit()

    return change


def test_archive_holds_only_the_accounts_data_without_a_password(client, other_client):
    log_workout(client, "Owner push", 0)
    log_workout(other_client, "Other push", 0)
    archive = download(client)
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        names = set(bundle.namelist())
        assert {MANIFEST, BACKUP_DATABASE} <= names
        manifest = json.loads(bundle.read(MANIFEST))
        database = bundle.read(BACKUP_DATABASE)
    assert manifest["owner"]["username"] == client.user["username"]
    assert {item["path"] for item in manifest["files"]} == names - {MANIFEST}
    path = Path(get_settings().data_dir) / "archive-check.db"
    path.write_bytes(database)
    with closing(sqlite3.connect(path)) as connection:
        assert connection.execute("SELECT name FROM training_workouts").fetchall() == [
            ("Owner push",)
        ]
        assert connection.execute("SELECT password_hash FROM users").fetchall() == [("",)]
        assert connection.execute("SELECT COUNT(*) FROM user_sessions").fetchone() == (0,)
    path.unlink()
    # Nothing is left in the work area once the download has been sent.
    work = Path(get_settings().data_dir) / "archive-work"
    assert not any(work.iterdir())


def test_archive_needs_a_signed_in_account(anonymous_client):
    assert anonymous_client.get("/api/account-archive").status_code == 401
    assert send(anonymous_client, b"zip", "preview").status_code == 401


def test_preview_reports_both_sides_and_changes_nothing(client):
    log_workout(client, "First", 1)
    log_workout(client, "Second", 0)
    archive = download(client)
    first = next(item for item in client.get("/api/workouts").json() if item["name"] == "First")
    assert client.delete(f"/api/workouts/{first['id']}").status_code == 204

    response = send(client, archive, "preview")
    assert response.status_code == 200, response.text
    preview = response.json()
    assert preview["username"] == client.user["username"]
    assert preview["archive"]["workouts"] == 2
    assert preview["current"]["workouts"] == 1
    assert preview["photos_skipped"] == 0
    assert workout_names(client) == ["Second"]
    with SessionLocal() as db:
        assert db.query(AccountBackup).count() == 0


def test_restore_brings_back_the_archived_training_and_records(client):
    log_workout(client, "Kept", 1)
    archive = download(client)
    records_before = client.get("/api/personal-records").json()
    revision_before = client.get("/api/workouts/revision").json()
    kept = client.get("/api/workouts").json()[0]
    assert client.delete(f"/api/workouts/{kept['id']}").status_code == 204
    log_workout(client, "Added after the archive", 0)

    response = send(client, archive)
    assert response.status_code == 200, response.text
    assert response.json()["restored"]["workouts"] == 1
    assert workout_names(client) == ["Kept"]
    restored = client.get(f"/api/workouts/{kept['id']}").json()
    assert restored["movements"][0]["sets"][0]["weight_kg"] == 100
    assert {item["workout_id"] for item in client.get("/api/personal-records").json()} == {
        item["workout_id"] for item in records_before
    }
    # Other devices learn that the training data changed.
    assert client.get("/api/workouts/revision").json() != revision_before
    # The account as it was just before the restore is kept as a server-side snapshot.
    with SessionLocal() as db:
        snapshots = db.query(AccountBackup).all()
    assert [item.label.startswith("Before restore") for item in snapshots] == [True]


def test_restore_keeps_sign_in_and_only_the_two_newest_safety_snapshots(client):
    log_workout(client, "Workout", 0)
    archive = download(client)
    for _ in range(3):
        assert send(client, archive).status_code == 200
    assert client.get("/api/auth/me").status_code == 200
    with SessionLocal() as db:
        assert db.query(AccountBackup).count() == 2


def everything() -> tuple[dict[str, list], set[Path]]:
    """Every row and every stored file."""
    settings = get_settings()
    with engine.connect() as connection:
        rows = {
            table.name: sorted(map(repr, connection.execute(select(table))))
            for table in Base.metadata.sorted_tables
        }
    folders = (settings.machine_photos_dir, settings.account_backups_dir)
    return rows, {path for folder in folders for path in folder.rglob("*") if path.is_file()}


def assert_backups_have_their_files() -> None:
    settings = get_settings()
    with SessionLocal() as db:
        listed = {
            backup_folder(settings, backup.user_id, backup.id)
            for backup in db.scalars(select(AccountBackup))
        }
    assert listed == {path.parent for path in settings.account_backups_dir.rglob(MANIFEST)}


def assert_foreign_keys_on() -> None:
    """Whichever connection the next requests get, cascades must work on it."""
    connections = [engine.connect() for _ in range(POOL_SIZE + 1)]
    try:
        for connection in connections:
            assert connection.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
    finally:
        for connection in connections:
            connection.close()


@pytest.fixture
def quiet(client):
    """The signed-in member, answered with an error instead of the test being stopped by it."""
    with_errors = TestClient(client.app, raise_server_exceptions=False)
    with_errors.cookies = client.cookies
    return with_errors


@pytest.fixture
def to_restore(client) -> bytes:
    """An archive with a photo and a record, after two restores and changes made since."""
    exercise = next(
        item["id"] for item in client.get("/api/exercises").json() if item["kind"] == "strength"
    )
    assert upload_photo(client, exercise).status_code == 201
    for weight, day in ((60, "2026-01-05"), (70, "2026-01-12")):
        movement = {"exercise_id": exercise, "sets": [{"reps": 5, "weight_kg": weight}]}
        workout = {"name": "Archived", "workout_date": day, "category": "push"}
        saved = client.post("/api/workouts", json={**workout, "movements": [movement]})
        assert saved.status_code == 201, saved.text
    assert client.get("/api/personal-records").json()
    archive = download(client)
    for _ in range(2):
        assert send(client, archive).status_code == 200
    log_workout(client, "Made later", 0)
    return archive


@pytest.mark.parametrize(
    "step",
    [
        "prepare_photos",
        "insert_rows",
        "clear_orphans",
        "start_tip_state_generation",
        "rebuild_personal_records",
        "set_setting",
        "last flush",
        "commit",
        "commit on a full disk",
    ],
)
def test_a_refused_restore_changes_nothing_and_can_be_sent_again(
    client, quiet, to_restore, monkeypatch, step
):
    before = everything()

    def refuse(*_, **__):
        raise RuntimeError("Refused")

    def refuse_commit(connection):
        if connection.exec_driver_sql("PRAGMA foreign_keys").scalar() == 0:
            if step == "commit on a full disk":
                # SQLite ends the transaction itself then.
                connection.exec_driver_sql("ROLLBACK")
            refuse()

    def refuse_flush(connection, cursor, statement, *_):
        if statement.startswith("DELETE FROM account_backups"):
            refuse()

    listener = {
        "last flush": ("before_cursor_execute", refuse_flush),
        "commit": ("commit", refuse_commit),
        "commit on a full disk": ("commit", refuse_commit),
    }.get(step)
    with monkeypatch.context() as refused:
        if listener:
            event.listen(engine, *listener)
        else:
            refused.setattr(account_archive, step, refuse)
        try:
            assert send(quiet, to_restore).status_code == 500
        finally:
            if listener:
                event.remove(engine, *listener)
    assert everything() == before
    assert_foreign_keys_on()

    assert send(client, to_restore).status_code == 200
    assert workout_names(client) == ["Archived", "Archived"]
    assert client.get("/api/personal-records").json()
    assert_backups_have_their_files()
    assert_foreign_keys_on()


@pytest.fixture
def other_save():
    """Another process, which can take the database; the app gives up on it after a moment."""

    def hurry(connection, *_):
        connection.execute("PRAGMA busy_timeout = 50")

    engine.dispose()
    event.listen(engine, "connect", hurry)
    path = get_settings().database_path
    with closing(sqlite3.connect(path, isolation_level=None, check_same_thread=False)) as writer:
        yield writer
    event.remove(engine, "connect", hurry)
    engine.dispose()


def test_restores_that_meet_another_save_never_push_out_an_older_backup(
    client, quiet, to_restore, other_save, monkeypatch
):
    before = everything()
    with monkeypatch.context() as busy:
        while_restoring(busy, AFTER_COPY, lambda _: other_save.execute("BEGIN IMMEDIATE"))
        for _ in range(3):
            assert send(quiet, to_restore).status_code == 503
            other_save.execute("ROLLBACK")
    assert everything() == before
    assert_foreign_keys_on()

    listed = {row.split(",")[0] for row in before[0]["account_backups"]}
    assert send(client, to_restore).status_code == 200
    kept = {row.split(",")[0] for row in everything()[0]["account_backups"]}
    assert (len(listed), len(kept), len(listed & kept)) == (2, 2, 1)
    assert_backups_have_their_files()


def test_a_full_disk_is_not_blamed_on_the_archive(client, quiet, to_restore, monkeypatch):
    before = everything()

    def fill(*_):
        error = sqlite3.OperationalError("database or disk is full")
        error.sqlite_errorcode = sqlite3.SQLITE_FULL
        raise error

    monkeypatch.setattr(account_archive, "insert_rows", fill)
    response = send(quiet, to_restore)
    assert response.status_code == 500
    assert "Nothing was restored, and your archive is fine." in response.text
    assert everything() == before


def test_a_restore_is_complete_with_its_one_save(client, to_restore, other_save, monkeypatch):
    """The records and the word to other devices do not wait for a save that can be refused."""
    revision = client.get("/api/workouts/revision").json()
    remove = account_archive.remove_photo_files

    def take_database(*args):
        remove(*args)
        other_save.execute("BEGIN IMMEDIATE")

    monkeypatch.setattr(account_archive, "remove_photo_files", take_database)
    try:
        response = send(client, to_restore)
    finally:
        other_save.execute("ROLLBACK")
    assert response.status_code == 200, response.text
    assert workout_names(client) == ["Archived", "Archived"]
    assert client.get("/api/personal-records").json()
    assert client.get("/api/workouts/revision").json() != revision
    assert_backups_have_their_files()


def test_an_error_right_after_the_save_keeps_the_restored_photos(
    client, quiet, to_restore, monkeypatch
):
    def fail(*_):
        raise RuntimeError("No such window")

    monkeypatch.setattr(hub, "training_revision_changed", fail)
    send(quiet, to_restore)
    assert workout_names(client) == ["Archived", "Archived"]
    folder = get_settings().machine_photos_dir
    with SessionLocal() as db:
        photos = db.scalars(select(MachinePhoto)).all()
    assert photos and all((folder / photo.full_filename).is_file() for photo in photos)
    assert_foreign_keys_on()


def test_restore_keeps_friends_reactions_on_workouts_it_brings_back(client, other_client):
    share(client, "public")
    share(other_client, "public")
    befriend(client, other_client)
    kept = log_workout(client, "Kept", 1)
    archive = download(client)
    dropped = log_workout(client, "Not in the archive", 0)
    for workout in (kept, dropped):
        url = f"/api/sharing/workouts/{workout['id']}/reaction"
        assert other_client.put(url, json={"reaction": "fire"}).status_code == 200

    assert send(client, archive).status_code == 200
    kept_people = client.get(f"/api/sharing/workouts/{kept['id']}/reactions").json()
    assert [person["reaction"] for person in kept_people["items"]] == ["fire"]
    assert client.get(f"/api/sharing/workouts/{dropped['id']}/reactions").status_code == 404
    # The friendship itself is untouched.
    assert other_client.get(f"/api/sharing/profiles/{client.user['id']}").status_code == 200


def test_restore_re_encodes_photos_under_new_names_and_removes_replaced_files(client):
    exercise = client.get("/api/exercises").json()[0]
    assert upload_photo(client, exercise["id"], "Rack").status_code == 201
    photo = client.get(f"/api/exercises/{exercise['id']}/machine-photos").json()[0]
    archive = download(client)
    photos_dir = get_settings().machine_photos_dir
    old_files = {path.name for path in photos_dir.iterdir()}

    response = send(client, archive)
    assert response.status_code == 200, response.text
    assert response.json()["photos_skipped"] == 0
    restored = client.get(f"/api/exercises/{exercise['id']}/machine-photos").json()
    assert [item["id"] for item in restored] == [photo["id"]]
    assert [item["caption"] for item in restored] == ["Rack"]
    new_files = {path.name for path in photos_dir.iterdir()}
    assert len(new_files) == 2 and not new_files & old_files
    assert client.get(restored[0]["thumbnail_url"]).status_code == 200


def test_unreadable_photo_is_left_out_and_reported(client, tmp_path):
    exercise = client.get("/api/exercises").json()[0]
    assert upload_photo(client, exercise["id"]).status_code == 201

    def spoil_photos(folder: Path) -> None:
        for path in (folder / "machine-photos").iterdir():
            path.write_bytes(b"not an image")

    archive = rebuild(download(client), tmp_path, spoil_photos)
    assert send(client, archive, "preview").json()["photos_skipped"] == 0
    response = send(client, archive)
    assert response.status_code == 200, response.text
    assert response.json()["photos_skipped"] == 1
    assert client.get(f"/api/exercises/{exercise['id']}/machine-photos").json() == []


def test_another_accounts_archive_from_this_server_is_refused(client, other_client):
    log_workout(client, "Owner only", 0)
    log_workout(other_client, "Other only", 0)
    response = send(other_client, download(client))
    assert response.status_code == 422
    assert error_message(response) == OTHER_ACCOUNT
    assert workout_names(client) == ["Owner only"]
    assert workout_names(other_client) == ["Other only"]


@pytest.mark.parametrize(
    "damage",
    ["not a zip", "tampered database", "unlisted file", "path outside", "encrypted name"],
)
def test_damaged_or_unexpected_archives_are_refused(client, tmp_path, damage):
    log_workout(client, "Safe", 0)
    archive = download(client)
    if damage == "not a zip":
        archive = b"PK\x03\x04 truncated"
    elif damage == "tampered database":
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            files = {name: bundle.read(name) for name in bundle.namelist()}
        files[BACKUP_DATABASE] = files[BACKUP_DATABASE][:-1] + b"x"
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as bundle:
            for name, data in files.items():
                bundle.writestr(name, data)
        archive = buffer.getvalue()
    else:
        folder = tmp_path / "unpacked"
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            bundle.extractall(folder)
        name = {
            "unlisted file": "machine-photos/extra.webp",
            "path outside": "../outside.txt",
            "encrypted name": "machine-photos/.hidden",
        }[damage]
        archive = repack(folder, {name: b"data"})
    for action in ("preview", "restore"):
        response = send(client, archive, action)
        assert response.status_code == 422, response.text
        assert error_message(response) == DAMAGED
    assert workout_names(client) == ["Safe"]
    assert not (ROOT / "outside.txt").exists()


@pytest.mark.parametrize(
    "sql",
    [
        "CREATE TRIGGER sneaky AFTER INSERT ON workout_sets BEGIN SELECT 1; END",
        "CREATE VIEW extra AS SELECT 1",
        "CREATE TABLE unknown_table (id TEXT)",
    ],
)
def test_archives_with_unexpected_schema_objects_are_refused(client, tmp_path, sql):
    log_workout(client, "Safe", 0)
    archive = rebuild(download(client), tmp_path, edit_database(sql))
    response = send(client, archive)
    assert response.status_code == 422
    assert error_message(response) == DAMAGED
    assert workout_names(client) == ["Safe"]


def test_rows_pointing_at_another_accounts_data_are_refused(client, other_client, tmp_path):
    log_workout(client, "Owner push", 0)
    other_workout = log_workout(other_client, "Other push", 0)
    other_movement = other_workout["movements"][0]["id"]
    # A crafted set row hung off another account's exercise entry.
    archive = rebuild(
        download(client),
        tmp_path,
        edit_database(
            "UPDATE workout_sets SET movement_id = ?, order_index = 99 "
            "WHERE rowid = (SELECT MIN(rowid) FROM workout_sets)",
            other_movement,
        ),
    )
    other_sets = other_client.get(f"/api/workouts/{other_workout['id']}").json()
    response = send(client, archive)
    assert response.status_code == 422
    assert error_message(response) == DAMAGED
    assert workout_names(client) == ["Owner push"]
    assert other_client.get(f"/api/workouts/{other_workout['id']}").json() == other_sets


def test_rows_naming_another_accounts_exercise_are_refused(client, other_client, tmp_path):
    log_workout(client, "Owner push", 0)
    other_exercise = other_client.get("/api/exercises").json()[0]["id"]
    archive = rebuild(
        download(client),
        tmp_path,
        edit_database("UPDATE workout_movements SET exercise_id = ?", other_exercise),
    )
    response = send(client, archive)
    assert response.status_code == 422
    assert error_message(response) == DAMAGED
    assert workout_names(client) == ["Owner push"]


def test_archived_account_ids_are_restored_into_the_signed_in_account(client, tmp_path):
    log_workout(client, "Mine", 0)
    archive = rebuild(
        download(client),
        tmp_path,
        edit_database("UPDATE training_workouts SET user_id = 'someone-else'"),
    )
    assert send(client, archive).status_code == 200
    assert workout_names(client) == ["Mine"]


def test_archive_beyond_the_account_limits_is_refused(client, other_client):
    log_workout(other_client, "One", 1)
    log_workout(other_client, "Two", 0)
    archive = download(other_client)
    limits = client.get("/api/admin/limits").json()["values"]
    assert (
        client.put("/api/admin/limits", json={**limits, "workouts_per_account": 1}).status_code
        == 200
    )
    response = send(other_client, archive)
    assert response.status_code == 422
    assert "more than this account can keep" in error_message(response)
    assert workout_names(other_client) == ["One", "Two"]


def test_an_archive_from_a_newer_release_is_refused(client, monkeypatch):
    log_workout(client, "Safe", 0)
    archive = download(client)
    monkeypatch.setattr(
        account_archive,
        "schema_revision",
        lambda path: "0001_current" if path == get_settings().database_path else None,
    )
    response = send(client, archive)
    assert response.status_code == 422
    assert error_message(response) == OTHER_VERSION
    assert workout_names(client) == ["Safe"]


def test_known_revisions_are_this_servers_migrations():
    assert account_archive.known_revision("0054_set_machine")
    assert not account_archive.known_revision("9999_from_the_future")


def test_one_archive_operation_at_a_time_per_account(client):
    with one_at_a_time(client.user["id"]):
        response = client.get("/api/account-archive")
    assert response.status_code == 429
    assert error_message(response) == BUSY
    assert client.get("/api/account-archive").status_code == 200


def alembic(database: Path, data: Path, *arguments: str) -> None:
    environment = {**os.environ, "GYM_DATABASE_PATH": str(database), "GYM_DATA_DIR": str(data)}
    subprocess.run(
        [sys.executable, "-m", "alembic", "-c", str(ROOT / "alembic.ini"), *arguments],
        cwd=ROOT,
        env=environment,
        check=True,
        capture_output=True,
        timeout=300,
    )


def current_head() -> str:
    """The newest migration this checkout has, whichever it is."""
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    config = Config(str(ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "migrations"))
    return ScriptDirectory.from_config(config).get_current_head()


def make_previous_release_database(database: Path, data: Path) -> None:
    """A database as release 0053 left it: workout sets had no machine column yet."""
    alembic(database, data, "upgrade", "head")
    # Undo anything newer than 0054 with its own downgrade, then 0054 by hand: its downgrade
    # cannot run because the column's foreign key was created without a name.
    alembic(database, data, "downgrade", "0054_set_machine")
    with closing(sqlite3.connect(database, isolation_level=None)) as connection:
        connection.execute("PRAGMA foreign_keys = OFF")
        sql = connection.execute(
            "SELECT sql FROM sqlite_master WHERE name = 'workout_sets'"
        ).fetchone()[0]
        body = [line.strip() for line in sql.splitlines()[1:-1] if "machine_photo_id" not in line]
        columns = ", ".join(line.rstrip(",").rstrip() for line in body)
        connection.execute("DROP INDEX ix_workout_sets_machine_photo_id")
        connection.execute("DROP TABLE workout_sets")
        connection.execute(f"CREATE TABLE workout_sets ({columns})")
        connection.execute("UPDATE alembic_version SET version_num = '0053_maintenance_ranges'")


def test_an_older_archive_database_is_brought_up_to_date(tmp_path):
    database = tmp_path / "archive.db"
    data = tmp_path / "data"
    make_previous_release_database(database, data)
    with closing(sqlite3.connect(database)) as connection:
        columns = {row[1] for row in connection.execute("PRAGMA table_info(workout_sets)")}
    assert "machine_photo_id" not in columns
    account_archive.migrate_database(database, tmp_path)
    with closing(sqlite3.connect(database)) as connection:
        columns = {row[1] for row in connection.execute("PRAGMA table_info(workout_sets)")}
        revision = connection.execute("SELECT version_num FROM alembic_version").fetchone()[0]
    assert "machine_photo_id" in columns
    assert revision == current_head()


def test_save_after_safety_copy_is_recoverable(client, monkeypatch):
    log_workout(client, "Archived", 1)
    archive = download(client)
    prepare = account_archive.prepare_photos
    accepted = []

    def save_before_lock(*args):
        with closing(TestClient(client.app)) as device:
            device.cookies = client.cookies
            accepted.append(log_workout(device, "During restore", 0)["id"])
        return prepare(*args)

    monkeypatch.setattr(account_archive, "prepare_photos", save_before_lock)
    response = send(client, archive)
    assert response.status_code in (200, 409, 503), response.text
    assert len(accepted) == 1
    recoverable = {item["id"] for item in client.get("/api/workouts").json()}
    with SessionLocal() as db:
        for backup in db.scalars(select(AccountBackup)):
            folder = backup_folder(get_settings(), backup.user_id, backup.id)
            with closing(sqlite3.connect(folder / BACKUP_DATABASE)) as copied:
                recoverable.update(
                    row[0] for row in copied.execute("SELECT id FROM training_workouts")
                )
    assert accepted[0] in recoverable, (response.status_code, workout_names(client), recoverable)


BEFORE_LOCK = "restoring_session"
AFTER_COPY = "create_account_snapshot"


def while_restoring(monkeypatch, moment: str, save) -> list[int]:
    """Call ``save`` with 1, 2, ... each time a restore gets to ``moment``; return those numbers.

    Both moments lie between the safety backup and the write lock: right after the backup is
    made, and the last one at which another save can still come first.
    """
    original = getattr(account_archive, moment)
    calls: list[int] = []

    def then_save(*args, **kwargs):
        result = original(*args, **kwargs)  # A context manager: the lock is taken on entering.
        calls.append(len(calls) + 1)
        save(calls[-1])
        return result

    monkeypatch.setattr(account_archive, moment, then_save)
    return calls


def another_device(test_client) -> TestClient:
    device = TestClient(test_client.app)
    device.cookies = test_client.cookies
    return device


def safety_backups() -> list[Path]:
    """The folders of the listed backups, oldest first."""
    settings = get_settings()
    with SessionLocal() as db:
        backups = db.scalars(select(AccountBackup).order_by(AccountBackup.created_at))
        return [backup_folder(settings, backup.user_id, backup.id) for backup in backups]


def backed_up(folder: Path, sql: str) -> list[tuple]:
    with closing(sqlite3.connect(folder / BACKUP_DATABASE)) as copied:
        return copied.execute(sql).fetchall()


@pytest.mark.parametrize("moment", [AFTER_COPY, BEFORE_LOCK])
def test_a_save_during_a_restore_is_in_its_safety_backup(client, to_restore, monkeypatch, moment):
    older = safety_backups()
    device = another_device(client)

    def once(call: int) -> None:
        if call == 1:
            log_workout(device, "During restore", 0)

    with monkeypatch.context() as meanwhile:
        calls = while_restoring(meanwhile, moment, once)
        assert send(client, to_restore).status_code == 200
    assert len(calls) == 2
    assert workout_names(client) == ["Archived", "Archived"]
    # The new backup holds the save, and the try before it pushed nothing out and left nothing.
    assert safety_backups()[0] == older[1]
    assert ("During restore",) in backed_up(
        safety_backups()[1], "SELECT name FROM training_workouts"
    )
    assert_backups_have_their_files()
    assert_foreign_keys_on()


def test_a_photo_added_during_a_restore_is_in_its_safety_backup(client, to_restore, monkeypatch):
    device = another_device(client)
    exercise = client.get("/api/machine-photos").json()[0]["exercise_id"]

    def once(call: int) -> None:
        if call == 1:
            assert upload_photo(device, exercise).status_code == 201

    while_restoring(monkeypatch, AFTER_COPY, once)
    assert send(client, to_restore).status_code == 200
    folder = safety_backups()[-1]
    names = backed_up(folder, "SELECT full_filename, thumbnail_filename FROM machine_photos")
    assert len(names) == 2
    assert all((folder / "machine-photos" / name).is_file() for row in names for name in row)
    assert_only_named_photos()


def assert_only_named_photos() -> None:
    with SessionLocal() as db:
        named = {
            name
            for photo in db.scalars(select(MachinePhoto))
            for name in (photo.full_filename, photo.thumbnail_filename)
        }
    assert {path.name for path in get_settings().machine_photos_dir.iterdir()} == named


@pytest.mark.parametrize("moment", [AFTER_COPY, BEFORE_LOCK])
def test_a_restore_gives_up_when_saves_keep_coming(client, to_restore, monkeypatch, moment):
    device = another_device(client)
    exercise = client.get("/api/machine-photos").json()[0]["exercise_id"]
    older = safety_backups()
    saved = []

    def always(call: int) -> None:
        saved.append(log_workout(device, f"Save {call}", 0)["id"])
        assert upload_photo(device, exercise).status_code == 201

    with monkeypatch.context() as meanwhile:
        while_restoring(meanwhile, moment, always)
        response = send(client, to_restore)
    assert response.status_code == 409
    assert error_message(response) == ACCOUNT_CHANGED
    assert len(saved) == SAFETY_TRIES
    # Nothing was replaced, and none of the tries left a backup or a photo behind.
    assert set(saved) < {item["id"] for item in client.get("/api/workouts").json()}
    assert "Made later" in workout_names(client)
    assert safety_backups() == older
    assert_backups_have_their_files()
    assert_only_named_photos()
    assert_foreign_keys_on()

    assert send(client, to_restore).status_code == 200
    assert workout_names(client) == ["Archived", "Archived"]


@pytest.mark.parametrize("moment", [AFTER_COPY, BEFORE_LOCK])
def test_another_accounts_saves_do_not_disturb_a_restore(
    client, other_client, to_restore, monkeypatch, moment
):
    def save(_: int) -> None:
        log_workout(other_client, "Somebody else's", 0)

    calls = while_restoring(monkeypatch, moment, save)
    assert send(client, to_restore).status_code == 200
    assert len(calls) == 1
    assert workout_names(other_client) == ["Somebody else's"]


def test_a_quiet_restore_compares_no_rows(client, to_restore, monkeypatch):
    def compared(*_):
        raise AssertionError("Nobody saved anything")

    monkeypatch.setattr(account_archive, "same_rows", compared)
    assert send(client, to_restore).status_code == 200


def test_comparing_rows_keeps_nobody_from_saving(client, to_restore, other_save, monkeypatch):
    compare = account_archive.same_rows
    results = []

    def while_saving(*args):
        other_save.execute("BEGIN IMMEDIATE")  # Refused if the restore held the write lock.
        try:
            results.append(compare(*args))
        finally:
            other_save.execute("ROLLBACK")
        return results[-1]

    def save_for_nobody(_: int) -> None:
        other_save.execute("INSERT INTO app_settings (key, value) VALUES ('test', '1')")

    monkeypatch.setattr(account_archive, "same_rows", while_saving)
    while_restoring(monkeypatch, AFTER_COPY, save_for_nobody)
    assert send(client, to_restore).status_code == 200
    assert results == [True]


def test_a_save_while_a_restore_replaces_the_account_waits_and_stays(
    client, to_restore, monkeypatch
):
    """The write lock is held here, so the other device saves from its own thread."""
    device = another_device(client)
    insert = account_archive.insert_rows
    with ThreadPoolExecutor(max_workers=1) as pool:
        saving = []

        def save_meanwhile(*args):
            if not saving:
                saving.append(pool.submit(log_workout, device, "While replacing", 0))
                with pytest.raises(TimeoutError):
                    saving[0].result(timeout=0.5)
            return insert(*args)

        monkeypatch.setattr(account_archive, "insert_rows", save_meanwhile)
        assert send(client, to_restore).status_code == 200
        saved = saving[0].result(timeout=30)
    assert saved["id"] in {item["id"] for item in client.get("/api/workouts").json()}
    assert workout_names(client) == ["Archived", "Archived", "While replacing"]


def test_an_account_deleted_during_a_restore_stays_deleted(
    client, other_client, quiet, monkeypatch
):
    exercise = named(other_client, "Barbell Bench Press")["id"]
    assert upload_photo(other_client, exercise).status_code == 201
    archive = download(other_client)
    quiet.cookies = other_client.cookies
    user_id = other_client.user["id"]

    def leave(call: int) -> None:
        if call == 1:
            with SessionLocal() as db:
                delete_account(db, get_settings(), db.get(User, user_id))

    while_restoring(monkeypatch, AFTER_COPY, leave)
    assert send(quiet, archive).status_code >= 400
    rows, files = everything()
    assert not [table for table, found in rows.items() if user_id in str(found)]
    assert not files


def test_a_change_in_any_column_a_restore_replaces_is_noticed(tmp_path):
    database, copy = tmp_path / "live.db", tmp_path / "copy.db"
    for path in (database, copy):
        Base.metadata.create_all(create_engine(f"sqlite:///{path}"))
    with (
        closing(sqlite3.connect(database, isolation_level=None)) as live,
        closing(sqlite3.connect(copy, isolation_level=None)) as copied,
    ):
        tables = {
            table: account_archive.columns_of(live, table)
            for table in account_archive.restored_tables()
        }

        def add(connection: sqlite3.Connection, table: str, account: str) -> None:
            # Every value is the account's id, so each row belongs to it and to its parents.
            marks = ", ".join("?" for _ in tables[table])
            values = [account] * len(tables[table])
            connection.execute(f'INSERT INTO "{table}" VALUES ({marks})', values)

        def unchanged() -> bool:
            return account_archive.same_rows(database, copy, "me")

        for connection in (live, copied):
            connection.execute("PRAGMA ignore_check_constraints = ON")
            for table in tables:
                add(connection, table, "me")
        assert unchanged()
        for table, columns in tables.items():
            add(live, table, "you")
            for column in columns:
                change = f'UPDATE "{table}" SET "{column}" = ? WHERE "{column}" = ?'
                for account in ("me", "you"):
                    live.execute(change, (account.upper(), account))
                    assert unchanged() == (account == "you"), (table, column, account)
                    live.execute(change, (account, account.upper()))
            live.execute(f'DELETE FROM "{table}" WHERE "{columns[0]}" = ?', ("me",))
            assert not unchanged(), table
            add(live, table, "me")
            assert unchanged(), table
        for key in account_archive.SERVER_MANAGED_SETTINGS:
            live.execute("INSERT INTO user_settings VALUES (?, ?, ?)", ("me", key, "kept"))
        assert unchanged()
