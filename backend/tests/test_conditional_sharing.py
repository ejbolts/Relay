"""Shared reads must follow activity, live presence, and revocation across accounts."""

from datetime import timedelta

import pytest
from test_presence import start_workout
from test_read_cache import assert_not_modified, fresh_etag
from test_sharing import befriend, share
from test_workout_reactions import log_workout

from app import presence, sharing
from app.models import utc_now
from app.read_cache import cache

FRIENDS = "/api/sharing/friends"
FEED = "/api/sharing/feed"
TIMELINE = "/api/sharing/timeline"
NOTICES = "/api/sharing/notifications"


def recheck(client, path, tag):
    return client.get(path, headers={"If-None-Match": tag})


@pytest.fixture
def profile(client, other_client):
    share(other_client, "followers")
    befriend(client, other_client)
    return f"/api/sharing/profiles/{other_client.user['id']}"


def test_profile_hits_and_revocation(client, other_client, profile, monkeypatch):
    log_workout(other_client, "Shared", 0)
    paths = [
        profile + tail
        for tail in ("", "/collection", "/lifts", "/workouts", "/workout-filters", "/cardio")
    ]
    client.get(paths[1]).raise_for_status()  # record any newly earned awards
    tags = {path: fresh_etag(client, path) for path in paths}
    for path, tag in tags.items():
        assert_not_modified(client, path, tag)
    with monkeypatch.context() as patch:
        patch.setattr(sharing, "shared_consistency", lambda *_: pytest.fail("cache miss"))
        assert client.get(profile).json()["can_view"]
    # A private owner preview cannot be used as the viewer's answer.
    assert fresh_etag(other_client, profile) != tags[profile]
    client.delete(f"/api/sharing/friends/{other_client.user['id']}").raise_for_status()
    assert not recheck(client, profile, tags[profile]).json()["can_view"]
    for path in paths[1:]:
        assert recheck(client, path, tags[path]).status_code == 403
    other_client.post(f"/api/sharing/blocks/{client.user['id']}").raise_for_status()
    for path, tag in tags.items():
        assert recheck(client, path, tag).status_code == 404
        assert recheck(client, path, "*").status_code == 404


def test_friend_save_and_privacy_switch(client, other_client, profile):
    paths = [profile, profile + "/workouts", profile + "/lifts", FEED, TIMELINE, FRIENDS]
    before = {path: fresh_etag(client, path) for path in paths}
    workout = log_workout(other_client, "Shared", 0)
    for path, tag in before.items():
        assert recheck(client, path, tag).status_code == 200
    tags = {path: fresh_etag(client, path) for path in paths}
    notices = fresh_etag(other_client, NOTICES)
    client.put(
        f"/api/sharing/workouts/{workout['id']}/reaction", json={"reaction": "fire"}
    ).raise_for_status()
    assert recheck(other_client, NOTICES, notices).json()["reactions"][0]["reaction"] == "fire"
    assert "fire" in recheck(client, TIMELINE, tags[TIMELINE]).text
    tags = {path: fresh_etag(client, path) for path in paths}
    share(other_client, "private")
    for path in paths[:3]:
        assert recheck(client, path, tags[path]).status_code == 404
    for path in paths[3:]:
        response = recheck(client, path, tags[path])
        assert response.status_code == 200
        assert workout["id"] not in response.text


def test_live_presence_and_expiry_are_part_of_both_keys(client, other_client, profile, monkeypatch):
    log_workout(other_client, "Shared", 0)
    paths = (FEED, FRIENDS)
    tags = {path: fresh_etag(client, path) for path in paths}
    for path, tag in tags.items():
        assert_not_modified(client, path, tag)
    start_workout(other_client, name="Live now")
    live = {}
    for path, tag in tags.items():
        response = recheck(client, path, tag)
        assert "Live now" in response.text
        live[path] = response.headers["etag"]
    # No write at expiry, and a 304 would leave the stale workout on the card.
    later = utc_now() + timedelta(hours=2)
    monkeypatch.setattr(presence, "utc_now", lambda: later)
    for path, tag in live.items():
        response = recheck(client, path, tag)
        assert response.status_code == 200
        assert "Live now" not in response.text


def test_filters_keep_repeated_parameter_order(client, other_client, profile):
    log_workout(other_client, "First", 1)
    log_workout(other_client, "Second", 0)
    path = profile + "/workouts?limit="
    first = client.get(path + "1&limit=2")
    assert len(first.json()["workouts"]) == 2
    second = recheck(client, path + "2&limit=1", first.headers["etag"])
    assert len(second.json()["workouts"]) == 1
    cache.clear()
    assert client.get(path + "2&limit=1").content == second.content
