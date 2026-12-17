"""Medium copies of workout and machine photos, and small copies of profile photos."""

from io import BytesIO
from pathlib import Path
from random import Random

from PIL import Image
from test_account_archive import download, send
from test_auth import named
from test_sharing import befriend, detailed_workout, share
from test_workout_photos import log_workout

from app import photo_variants
from app.config import get_settings
from app.database import SessionLocal, engine
from app.models import MachinePhoto, User, WorkoutPhoto
from app.photo_variants import medium_filename, small_profile_filename


def jpeg(width: int, height: int) -> bytes:
    buffer = BytesIO()
    # A gradient, so the copies are real photos rather than one colour.
    image = Image.linear_gradient("L").resize((width, height)).convert("RGB")
    image.save(buffer, format="JPEG", quality=90)
    return buffer.getvalue()


def size_of(response) -> tuple[int, int]:
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "image/webp"
    with Image.open(BytesIO(response.content)) as image:
        assert image.format == "WEBP"
        return image.size


def add_workout_photo(test_client, workout_id: str, content: bytes) -> dict:
    response = test_client.post(
        f"/api/workouts/{workout_id}/photos",
        files={"file": ("gym.jpg", content, "image/jpeg")},
    )
    assert response.status_code == 201, response.text
    return response.json()


def add_machine_photo(test_client, exercise_id: str, content: bytes) -> dict:
    response = test_client.post(
        f"/api/exercises/{exercise_id}/machine-photos",
        data={"caption": "Leg press"},
        files={"file": ("machine.jpg", content, "image/jpeg")},
    )
    assert response.status_code == 201, response.text
    return response.json()


def photos_dir() -> Path:
    return get_settings().machine_photos_dir


def profile_dir() -> Path:
    return get_settings().profile_photos_dir


def test_new_medium_copies_are_smaller_without_replacing_stored_copies(tmp_path):
    source = tmp_path / "sample-full.webp"
    # Fixed texture so there is detail for the encoder to compress.
    with Image.frombytes("L", (1440, 1080), Random(42).randbytes(1440 * 1080)) as image:
        image.save(source, format="WEBP", quality=82)
    original = source.read_bytes()
    medium = tmp_path / medium_filename(source.name)
    previous = photo_variants.CopySize((1080, 1080), 75)
    assert photo_variants.write_scaled_copy(source, medium, previous)
    stored = medium.read_bytes()
    assert photo_variants.medium_copy(source).read_bytes() == stored

    medium.unlink()
    new = photo_variants.medium_copy(source)
    assert new.stat().st_size < len(stored)
    with Image.open(new) as image:
        assert image.size == (1080, 810)
    assert source.read_bytes() == original


def test_workout_photo_medium_copy_is_made_at_upload_served_and_deleted(client):
    workout = log_workout(client)
    photo = add_workout_photo(client, workout["id"], jpeg(2400, 1800))
    assert photo["medium_url"] == f"/api/workout-photos/{photo['id']}/image?variant=medium"
    with SessionLocal() as db:
        full_name = db.get(WorkoutPhoto, photo["id"]).full_filename
    medium = photos_dir() / medium_filename(full_name)
    assert medium.is_file()

    served = client.get(photo["medium_url"])
    assert size_of(served) == (1080, 810)
    # Your own photos never change under their address, so the browser keeps them.
    assert served.headers["cache-control"] == "private, max-age=31536000, immutable"
    assert size_of(client.get(photo["full_url"])) == (1800, 1350)
    assert size_of(client.get(photo["thumbnail_url"])) == (360, 270)
    assert len(served.content) < len(client.get(photo["full_url"]).content)
    assert client.get(photo["full_url"].replace("=full", "=large")).status_code == 422

    assert client.delete(f"/api/workout-photos/{photo['id']}").status_code == 204
    assert not medium.exists()
    assert sorted(photos_dir().iterdir()) == []


def test_older_photos_get_their_medium_copy_on_first_request(client):
    workout = log_workout(client)
    photo = add_workout_photo(client, workout["id"], jpeg(1800, 2400))
    with SessionLocal() as db:
        full_name = db.get(WorkoutPhoto, photo["id"]).full_filename
    medium = photos_dir() / medium_filename(full_name)
    # As for a photo stored before medium copies existed.
    medium.unlink()

    assert size_of(client.get(photo["medium_url"])) == (810, 1080)
    assert medium.is_file()
    made = medium.stat().st_mtime_ns
    # Made once, then served as stored.
    assert size_of(client.get(photo["medium_url"])) == (810, 1080)
    assert medium.stat().st_mtime_ns == made
    assert not [path for path in photos_dir().iterdir() if path.suffix == ".partial"]


def test_copies_made_on_request_hold_no_database_connection(client, other_client, monkeypatch):
    """A burst of first views waits for the two copy slots without holding connections."""
    share(client, "followers")
    share(other_client, "followers")
    befriend(other_client, client)
    workout = log_workout(client)
    photo = add_workout_photo(client, workout["id"], jpeg(2400, 1800))
    url = upload_profile_photo(client, jpeg(1200, 1600))
    with SessionLocal() as db:
        full_name = db.get(WorkoutPhoto, photo["id"]).full_filename
        profile_name = db.get(User, client.user["id"]).profile_photo_filename
    base = f"/api/sharing/profiles/{client.user['id']}"
    [shared] = other_client.get(f"{base}/workouts").json()["workouts"]
    friend_url = other_client.get(base).json()["profile_photo_url"]

    held = []
    write = photo_variants.write_scaled_copy

    def counted(*args):
        held.append(engine.pool.checkedout())
        return write(*args)

    monkeypatch.setattr(photo_variants, "write_scaled_copy", counted)
    for request in (
        lambda: client.get(photo["medium_url"]),
        lambda: other_client.get(shared["photos"][0]["medium_url"]),
        lambda: client.get(f"{url}&variant=small"),
        lambda: other_client.get(f"{friend_url}&variant=small"),
    ):
        # As for photos stored before their copies existed.
        (photos_dir() / medium_filename(full_name)).unlink(missing_ok=True)
        (profile_dir() / small_profile_filename(profile_name)).unlink(missing_ok=True)
        assert request().status_code == 200
    assert held == [0, 0, 0, 0]


def test_small_photos_and_unreadable_files_are_served_without_a_copy(client):
    workout = log_workout(client)
    small = add_workout_photo(client, workout["id"], jpeg(640, 480))
    files = sorted(path.name for path in photos_dir().iterdir())
    assert len(files) == 2  # Full and thumbnail: the full photo already fits a medium copy.
    medium = client.get(small["medium_url"])
    assert size_of(medium) == (640, 480)
    assert medium.content == client.get(small["full_url"]).content
    assert sorted(path.name for path in photos_dir().iterdir()) == files

    broken = add_workout_photo(client, workout["id"], jpeg(2000, 1500))
    with SessionLocal() as db:
        full_name = db.get(WorkoutPhoto, broken["id"]).full_filename
    (photos_dir() / medium_filename(full_name)).unlink()
    (photos_dir() / full_name).write_bytes(b"not an image")
    # The photo it would be made from is served rather than nothing.
    response = client.get(broken["medium_url"])
    assert response.status_code == 200
    assert response.content == b"not an image"
    assert not (photos_dir() / medium_filename(full_name)).exists()


def test_friends_get_medium_copies_that_are_still_checked_on_every_use(client, other_client):
    share(client, "followers", share_machine_photos=True)
    share(other_client, "followers")
    befriend(other_client, client)
    workout = log_workout(client)
    own = add_workout_photo(client, workout["id"], jpeg(2400, 1800))
    base = f"/api/sharing/profiles/{client.user['id']}"

    [shared] = other_client.get(f"{base}/workouts").json()["workouts"]
    [photo] = shared["photos"]
    assert photo["medium_url"] == f"{base}/workout-photos/{own['id']}?variant=medium"
    medium = other_client.get(photo["medium_url"])
    assert size_of(medium) == (1080, 810)
    # Friends' photos keep being checked, so they disappear as soon as sharing stops.
    assert medium.headers["cache-control"] == "private, no-cache"
    full = other_client.get(photo["full_url"])
    assert medium.headers["etag"] != full.headers["etag"]
    again = other_client.get(photo["medium_url"], headers={"If-None-Match": medium.headers["etag"]})
    assert again.status_code == 304
    # The owner's own address never works for a friend.
    assert other_client.get(own["medium_url"]).status_code == 404

    share(client, "private")
    assert other_client.get(photo["medium_url"]).status_code == 404


def test_machine_photos_have_medium_copies_for_their_owner_and_friends(client, other_client):
    share(client, "followers", share_machine_photos=True)
    share(other_client, "followers")
    befriend(other_client, client)
    bench = named(client, "Barbell Bench Press")["id"]
    photo = add_machine_photo(client, bench, jpeg(2400, 1800))
    assert photo["medium_url"] == f"/api/machine-photos/{photo['id']}/image?variant=medium"
    assert photo["images"][0]["medium_url"] == photo["medium_url"]
    medium = client.get(photo["medium_url"])
    assert size_of(medium) == (1080, 810)
    assert medium.headers["cache-control"] == "private, max-age=31536000, immutable"

    saved = client.post("/api/workouts", json=detailed_workout(bench, photo["id"]))
    assert saved.status_code == 201, saved.text
    base = f"/api/sharing/profiles/{client.user['id']}"
    [shared] = other_client.get(f"{base}/workouts").json()["workouts"]
    [machine] = shared["movements"][0]["machine_photos"]
    assert machine["medium_url"] == f"{base}/machine-photos/{photo['id']}?variant=medium"
    shared_medium = other_client.get(machine["medium_url"])
    assert size_of(shared_medium) == (1080, 810)
    assert shared_medium.headers["cache-control"] == "private, no-cache"

    with SessionLocal() as db:
        full_name = db.get(MachinePhoto, photo["id"]).full_filename
    assert (photos_dir() / medium_filename(full_name)).is_file()
    deleted = client.delete(f"/api/machine-photos/{photo['id']}?detach_from_workouts=true")
    assert deleted.status_code == 204
    assert not (photos_dir() / medium_filename(full_name)).exists()


def upload_profile_photo(test_client, content: bytes) -> str:
    response = test_client.put(
        "/api/profile/photo", files={"file": ("me.jpg", content, "image/jpeg")}
    )
    assert response.status_code == 200, response.text
    return response.json()["profile_photo_url"]


def test_profile_photos_have_a_small_copy_for_lists(client, other_client):
    url = upload_profile_photo(client, jpeg(1200, 1600))
    with SessionLocal() as db:
        filename = db.get(User, client.user["id"]).profile_photo_filename
    small_path = profile_dir() / small_profile_filename(filename)
    assert small_path.is_file()

    small = client.get(f"{url}&variant=small")
    assert size_of(small) == (192, 192)
    assert small.headers["cache-control"] == "private, max-age=31536000, immutable"
    assert size_of(client.get(url)) == (512, 512)
    assert client.get(f"{url}&variant=medium").status_code == 422

    share(client, "public")
    shared_url = other_client.get(f"/api/sharing/profiles/{client.user['id']}").json()[
        "profile_photo_url"
    ]
    shared_small = other_client.get(f"{shared_url}&variant=small")
    assert size_of(shared_small) == (192, 192)
    assert shared_small.headers["cache-control"] == "private, no-cache"
    shared_full = other_client.get(shared_url)
    assert shared_small.headers["etag"] != shared_full.headers["etag"]
    again = other_client.get(
        f"{shared_url}&variant=small", headers={"If-None-Match": shared_small.headers["etag"]}
    )
    assert again.status_code == 304

    # Made on request for a photo stored before small copies existed.
    small_path.unlink()
    assert size_of(client.get(f"{url}&variant=small")) == (192, 192)
    assert small_path.is_file()

    # Replacing or removing the photo removes its small copy too.
    upload_profile_photo(client, jpeg(800, 800))
    assert not small_path.exists()
    assert len(list(profile_dir().iterdir())) == 2
    assert client.delete("/api/profile/photo").status_code == 200
    assert list(profile_dir().iterdir()) == []


def test_a_small_profile_photo_is_its_own_small_copy(client):
    url = upload_profile_photo(client, jpeg(150, 120))
    assert len(list(profile_dir().iterdir())) == 1
    assert size_of(client.get(f"{url}&variant=small")) == (120, 120)
    assert len(list(profile_dir().iterdir())) == 1


def test_archive_restores_drop_old_medium_copies_and_make_new_ones_on_request(client):
    workout = log_workout(client)
    photo = add_workout_photo(client, workout["id"], jpeg(2400, 1800))
    old_files = {path.name for path in photos_dir().iterdir()}
    assert len(old_files) == 3

    response = send(client, download(client))
    assert response.status_code == 200, response.text
    # The old photo's three files are gone; the restored one has its full and thumbnail copies.
    new_files = {path.name for path in photos_dir().iterdir()}
    assert len(new_files) == 2 and not new_files & old_files
    [restored] = client.get(f"/api/workouts/{workout['id']}").json()["photos"]
    assert restored["id"] == photo["id"]
    assert size_of(client.get(restored["medium_url"])) == (1080, 810)
    assert len({path.name for path in photos_dir().iterdir()}) == 3
