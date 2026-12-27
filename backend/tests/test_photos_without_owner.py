"""A photo whose account or workout goes away at the same moment leaves no file behind.

The database takes one save at a time, so an upload and a delete can only meet in two ways: the
photo is saved just before the delete takes the database, or the delete is over just before the
photo would be saved. Each test forces one of the two, so nothing here depends on timing.
"""

from __future__ import annotations

from contextlib import contextmanager

import pytest
from conftest import TEST_PASSWORD
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from test_account_archive import download, send
from test_exercise_merge import custom, merge, official
from test_photo_variants import jpeg
from test_sharing import befriend, share
from test_workout_photos import log_workout, mark_sample

from app import photo_variants
from app.config import get_settings
from app.database import SessionLocal, engine
from app.models import MachinePhoto, TrainingWorkout, User, WorkoutPhoto
from app.photo_variants import medium_filename, small_profile_filename

SAVES = ("BEGIN IMMEDIATE", "INSERT", "UPDATE", "DELETE")


@contextmanager
def just_before_the_next_save(action):
    """Runs `action` once, right before the next request starts to write to the database."""
    results: list = []
    waiting = True

    def meanwhile(_, __, sql, *___):
        nonlocal waiting
        if waiting and sql.startswith(SAVES):
            waiting = False
            results.append(action())

    event.listen(engine, "before_cursor_execute", meanwhile)
    try:
        yield results
    finally:
        event.remove(engine, "before_cursor_execute", meanwhile)
    assert results, "nothing was saved"


def assert_every_file_has_its_photo() -> None:
    """The stored files are exactly the ones the photos in the database name."""
    settings = get_settings()
    with SessionLocal() as db:
        photos = [*db.scalars(select(MachinePhoto)), *db.scalars(select(WorkoutPhoto))]
        faces = [name for name in db.scalars(select(User.profile_photo_filename)) if name]
    names = {(photo.full_filename, photo.thumbnail_filename) for photo in photos}
    assert {path.name for path in settings.machine_photos_dir.iterdir()} == {
        name for full, thumbnail in names for name in (full, thumbnail, medium_filename(full))
    }
    assert {path.name for path in settings.profile_photos_dir.iterdir()} == {
        name for face in faces for name in (face, small_profile_filename(face))
    }


def picture(colour: str = "#3d7bf0") -> dict:
    # Large enough for the smaller copies.
    return {"file": ("photo.jpg", jpeg(1200, 900), "image/jpeg")}


def add_face(device: TestClient):
    return device.put("/api/profile/photo", files=picture())


def add_machine(device: TestClient):
    exercise = next(
        item["id"] for item in device.get("/api/exercises").json() if item["kind"] == "strength"
    )
    return device.post(
        f"/api/exercises/{exercise}/machine-photos",
        data={"caption": "Leg press"},
        files=picture(),
    )


def add_to_workout(device: TestClient):
    workout = device.get("/api/workouts").json()[0]["id"]
    return device.post(f"/api/workouts/{workout}/photos", files=picture())


UPLOADS = [add_face, add_machine, add_to_workout]


def delete_account(device: TestClient):
    return device.request("DELETE", "/api/profile", json={"password": TEST_PASSWORD})


def delete_workout(device: TestClient):
    return device.delete(f"/api/workouts/{device.get('/api/workouts').json()[0]['id']}")


def delete_samples(device: TestClient):
    return device.delete("/api/sample-data")


@pytest.fixture
def phone(client, other_client) -> TestClient:
    """A member with a photo of each kind, and a friend whose photos must all stay."""
    for person in (client, other_client):
        log_workout(person)
        for upload in UPLOADS:
            assert upload(person).status_code in (200, 201)
    mark_sample(TrainingWorkout.user_id == other_client.user["id"])
    return other_client


@pytest.fixture
def tablet(phone) -> TestClient:
    """The same member's second device. A failed request is an answer here, as on the server."""
    device = TestClient(phone.app, raise_server_exceptions=False)
    device.cookies = phone.cookies
    return device


@pytest.mark.parametrize(
    ("delete", "upload"),
    [
        *((delete_account, upload) for upload in UPLOADS),
        (delete_workout, add_to_workout),
        (delete_samples, add_to_workout),
    ],
)
def test_a_photo_saved_just_before_a_delete_goes_with_it(phone, tablet, delete, upload):
    with just_before_the_next_save(lambda: upload(tablet)) as saved:
        assert delete(phone).status_code == 204
    assert saved[0].status_code in (200, 201)
    assert_every_file_has_its_photo()


@pytest.mark.parametrize(
    ("delete", "upload"),
    [
        *((delete_account, upload) for upload in UPLOADS),
        (delete_workout, add_to_workout),
        (delete_samples, add_to_workout),
    ],
)
def test_a_photo_that_comes_just_after_a_delete_is_not_kept(phone, tablet, delete, upload):
    with just_before_the_next_save(lambda: delete(phone)) as deleted:
        assert upload(tablet).status_code >= 400
    assert deleted[0].status_code == 204
    assert_every_file_has_its_photo()


def test_photos_restored_just_before_an_account_is_deleted_go_with_it(phone, tablet):
    archive = download(phone)
    with just_before_the_next_save(lambda: send(tablet, archive)) as restored:
        assert delete_account(phone).status_code == 204
    assert restored[0].status_code == 200
    assert_every_file_has_its_photo()


def test_a_restore_that_comes_just_after_an_account_is_deleted_keeps_no_photo(phone, tablet):
    archive = download(phone)
    with just_before_the_next_save(lambda: delete_account(phone)) as deleted:
        assert send(tablet, archive).status_code >= 400
    assert deleted[0].status_code == 204
    assert_every_file_has_its_photo()
    assert not [path for path in get_settings().account_backups_dir.rglob("*") if path.is_file()]


def test_a_machine_photo_for_an_exercise_merged_away_is_not_kept(phone, tablet):
    mine, kept = custom(phone), official(phone)
    path = f"/api/exercises/{mine['id']}/machine-photos"
    with just_before_the_next_save(lambda: merge(phone, mine, kept)) as merged:
        answer = tablet.post(path, data={"caption": "Press"}, files=picture())
        assert answer.status_code >= 400
    assert merged[0].status_code == 200
    assert_every_file_has_its_photo()


@pytest.mark.parametrize("change", [add_face, lambda device: device.delete("/api/profile/photo")])
def test_a_profile_photo_replaced_or_removed_on_two_devices_leaves_no_file(phone, tablet, change):
    with just_before_the_next_save(lambda: add_face(tablet)) as added:
        assert change(phone).status_code == 200
    assert added[0].status_code == 200
    assert_every_file_has_its_photo()


@pytest.mark.parametrize("moment", ["before the copy is begun", "once it is written"])
@pytest.mark.parametrize("removed", ["workout photo", "profile photo", "account"])
def test_a_small_copy_made_while_its_photo_is_deleted_goes_too(
    client, phone, tablet, monkeypatch, removed, moment
):
    share(client)
    share(phone)
    befriend(client, phone)
    photo = phone.get("/api/workouts").json()[0]["photos"][0]
    url = f"/api/workout-photos/{photo['id']}/image?variant=medium"
    delete = {
        "workout photo": lambda: phone.delete(f"/api/workout-photos/{photo['id']}"),
        "profile photo": lambda: phone.delete("/api/profile/photo"),
        "account": lambda: delete_account(phone),
    }[removed]
    if removed == "profile photo":
        url = "/api/profile/photo?variant=small"
    # As for a photo stored before its smaller copies existed, or restored from an archive.
    settings = get_settings()
    for folder in (settings.machine_photos_dir, settings.profile_photos_dir):
        for pattern in ("*-medium.webp", "*-small.webp"):
            for path in folder.glob(pattern):
                path.unlink()
    write, answers = photo_variants.write_scaled_copy, []

    def deleted_meanwhile(*args):
        if moment == "before the copy is begun":
            answers.append(delete().status_code)
            return write(*args)
        written = write(*args)
        answers.append(delete().status_code)
        return written

    monkeypatch.setattr(photo_variants, "write_scaled_copy", deleted_meanwhile)
    answer = tablet.get(url)
    assert len(answers) == 1 and answers[0] in (200, 204)
    for folder in (settings.machine_photos_dir, settings.profile_photos_dir):
        assert not [*folder.glob("*-medium.webp"), *folder.glob("*-small.webp")]
    assert answer.status_code == 404
