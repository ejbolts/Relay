import pytest
from fastapi.testclient import TestClient
from test_machine_photo_merge import machines, merge
from test_photos_without_owner import (  # noqa
    assert_every_file_has_its_photo, just_before_the_next_save, add_to_workout, delete_workout, phone, tablet, delete_account)
from test_photo_variants import jpeg


def one(client, exercise, caption):
    r = client.post(f"/api/exercises/{exercise}/machine-photos", data={"caption": caption},
        files={"file": ("p.jpg", jpeg(1200, 900), "image/jpeg")})
    assert r.status_code == 201, r.text
    return r.json()


def test_machine_deleted_while_another_is_merged_into_it(client):
    exercise = client.get("/api/exercises").json()[0]["id"]
    first, second = one(client, exercise, "a"), one(client, exercise, "b")
    device = TestClient(client.app, raise_server_exceptions=False)
    device.cookies = client.cookies
    with just_before_the_next_save(lambda: merge(device, exercise, first, second)) as merged:
        r = client.delete(f"/api/machine-photos/{first['id']}")
    print(r.status_code, merged[0].status_code)
    assert_every_file_has_its_photo()
