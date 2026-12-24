"""Restoring a backup never shares more than the account shares now: each sharing choice ends
at the narrower of today's and the backup's."""

from __future__ import annotations

import sqlite3
from contextlib import closing
from datetime import date

import pytest
from conftest import register_user
from fastapi.testclient import TestClient
from test_account_archive import download, edit_database, rebuild, send
from test_sharing import EVERYTHING, NOTHING_EXTRA, befriend, share
from test_workout_reactions import log_workout

from app.account_archive import narrower_sharing
from app.config import get_settings
from app.database import SessionLocal
from app.models import ProfileSharing
from app.sharing import SharingChoices

LIVE = {"share_online_status": True, "share_live_workouts": True}
NOT_LIVE = {key: False for key in LIVE}


def choices(test_client: TestClient) -> dict:
    stored = test_client.get("/api/sharing").json()
    return {key: stored[key] for key in SharingChoices.model_fields}


def restore(test_client: TestClient, archive: bytes) -> bool:
    """Restore after looking at the preview; return whether the preview mentioned sharing."""
    preview = send(test_client, archive, "preview")
    assert preview.status_code == 200, preview.text
    before = choices(test_client)
    response = send(test_client, archive)
    assert response.status_code == 200, response.text
    after = choices(test_client)
    assert narrower_sharing(SharingChoices(**before), SharingChoices(**after)) == SharingChoices(
        **after
    ), "the restore shared more than before"
    return preview.json()["sharing_kept"]


def training_status(viewer: TestClient, member: TestClient) -> int:
    """What a member gets when they open another member's training."""
    return viewer.get(f"/api/sharing/profiles/{member.user['id']}/workouts").status_code


@pytest.fixture
def friend(other_client):
    """A friend of ``other_client``, the member whose backup is restored in these tests."""
    third = TestClient(other_client.app)
    third.user = register_user(third, "friend", "Friend")
    share(third)
    share(other_client)
    befriend(third, other_client)
    yield third
    third.close()


def test_a_profile_made_private_since_stays_private_for_everyone(client, other_client, friend):
    # ``client`` is an administrator who is not a friend: administrators see no more than others.
    member = other_client
    share(client)
    share(member, "public", **EVERYTHING)
    weigh_in = {"measurement_date": str(date.today()), "weight_kg": 91.2}
    assert member.post("/api/body-measurements", json=weigh_in).status_code == 200
    workout = log_workout(member, "Public days", 0)
    archive = download(member)

    share(member, "private", **NOTHING_EXTRA, **NOT_LIVE)
    assert restore(member, archive) is True
    assert choices(member) == {"visibility": "private", **NOTHING_EXTRA, **NOT_LIVE}
    for viewer in (client, friend):
        assert training_status(viewer, member) == 404
        path = f"/api/sharing/workouts/{workout['id']}/comments"
        assert viewer.get(path).status_code == 404
        assert viewer.get("/api/sharing/feed").json()["items"] == []
    # The owner can still open their own.
    assert member.get(f"/api/sharing/profiles/{member.user['id']}").status_code == 200


def test_friends_only_stays_friends_only_and_each_choice_is_kept_by_itself(
    client, other_client, friend
):
    share(client)
    share(other_client, "public", **{**EVERYTHING, "share_goals": False}, **LIVE)
    archive = download(other_client)
    today = {**EVERYTHING, "share_body_weight": False, "share_notes": False}
    share(other_client, "followers", **today, **{**LIVE, "share_online_status": False})

    assert restore(other_client, archive) is True
    assert choices(other_client) == {
        "visibility": "followers",
        **today,
        # Off in the backup, as it was then.
        "share_goals": False,
        "share_online_status": False,
        "share_live_workouts": True,
    }
    assert training_status(client, other_client) == 403
    assert friend.get(f"/api/sharing/profiles/{other_client.user['id']}").json()["goals"] is None


def test_former_friends_and_blocked_members_stay_out(client, other_client, friend):
    share(client)
    share(other_client, "followers")
    archive = download(other_client)
    assert training_status(friend, other_client) == 200
    assert other_client.delete(f"/api/sharing/friends/{friend.user['id']}").status_code == 204
    assert other_client.post(f"/api/sharing/blocks/{client.user['id']}").status_code == 204

    assert restore(other_client, archive) is False
    assert training_status(friend, other_client) == 403
    assert training_status(client, other_client) == 404


def test_a_backup_that_shares_less_or_the_same_comes_back_as_it_was(client):
    share(client, "followers", **NOTHING_EXTRA, **NOT_LIVE)
    archive = download(client)
    assert restore(client, archive) is False
    share(client, "public", **EVERYTHING, **LIVE)
    assert restore(client, archive) is False
    assert choices(client) == {"visibility": "followers", **NOTHING_EXTRA, **NOT_LIVE}


def test_a_private_backup_says_nothing_about_choices_nobody_could_see(client):
    share(client, "private", **EVERYTHING)
    archive = download(client)
    share(client, "public", **NOTHING_EXTRA)
    # Nothing was shared then, so there is nothing to explain; the choices still stay off.
    assert restore(client, archive) is False
    assert choices(client) == {"visibility": "private", **NOTHING_EXTRA, **LIVE}


@pytest.mark.parametrize("missing", ["now", "backup", "both"])
def test_an_account_without_stored_choices_counts_as_private(client, missing):
    def forget() -> None:
        with SessionLocal() as db:
            db.delete(db.get(ProfileSharing, client.user["id"]))
            db.commit()

    share(client, "public", **EVERYTHING)
    if missing != "now":
        forget()
    archive = download(client)
    if missing == "backup":
        # Off, while an account without stored choices has these on.
        share(client, "public", **EVERYTHING, **NOT_LIVE)
    elif missing == "now":
        forget()
    assert restore(client, archive) is (missing == "now")
    live = NOT_LIVE if missing == "backup" else LIVE
    assert choices(client) == {"visibility": "private", **NOTHING_EXTRA, **live}


def test_unreadable_choices_in_a_crafted_backup_are_refused(client, tmp_path):
    share(client, "followers")
    change = edit_database("UPDATE profile_sharing SET share_notes = 'maybe'")
    archive = rebuild(download(client), tmp_path, change)
    assert send(client, archive, "preview").status_code == 422
    assert send(client, archive).status_code == 422
    assert choices(client)["visibility"] == "followers"


def test_every_stored_choice_is_one_a_restore_compares():
    """A new column must be a sharing choice (a yes or no) or be named here."""
    with closing(sqlite3.connect(get_settings().database_path)) as connection:
        stored = {row[1] for row in connection.execute("PRAGMA table_info(profile_sharing)")}
    # Cardio is always shared with workouts; its old column is no longer read.
    assert stored - {"user_id", "updated_at", "share_cardio"} == set(SharingChoices.model_fields)
    assert {
        field.annotation
        for name, field in SharingChoices.model_fields.items()
        if name != "visibility"
    } == {bool}
