"""Friends' open windows hear at once when what they can see of a member changes."""

import pytest
from conftest import register_user
from fastapi.testclient import TestClient
from test_auth import named, workout_payload
from test_sharing import befriend, share

from app import friend_activity
from app.database import SessionLocal
from app.models import TrainingWorkout, User, utc_now
from app.presence import friend_activity_audience, hub

SOCKET = "/api/presence/ws"


def hint(member: TestClient) -> dict:
    return {"type": "friend_activity", "user_id": member.user["id"]}


def next_hint(socket, limit: int = 10) -> dict:
    """The next friend_activity message, skipping the window's own other events."""
    for _ in range(limit):
        message = socket.receive_json()
        if message["type"] == "friend_activity":
            return message
    raise AssertionError("no friend_activity message")


def nothing_before_sentinel(socket, viewer: TestClient) -> None:
    """No friend_activity reached the window before a hint for its own account sent afterwards."""
    hub.friend_activity({viewer.user["id"]: friend_activity.OWN})
    assert next_hint(socket) == hint(viewer)


@pytest.fixture
def announced(monkeypatch) -> list[dict[str, int]]:
    """Every announcement, recorded as the change that made it commits."""
    calls: list[dict[str, int]] = []
    original = hub.friend_activity

    def record(members: dict[str, int]) -> None:
        calls.append(dict(members))
        original(members)

    monkeypatch.setattr(hub, "friend_activity", record)
    return calls


def save_workout(member: TestClient, name: str = "Friday push") -> dict:
    saved = member.post(
        "/api/workouts", json=workout_payload(named(member, "Back Squat")["id"], name)
    )
    assert saved.status_code == 201, saved.text
    return saved.json()


def test_friends_and_the_member_hear_about_a_saved_edited_and_deleted_workout(client, other_client):
    befriend(client, other_client)
    with (
        client.websocket_connect(SOCKET) as viewer,
        other_client.websocket_connect(SOCKET) as own,
    ):
        workout = save_workout(other_client)
        assert next_hint(viewer) == hint(other_client)
        # The member's own Social feed lists their workouts too.
        assert next_hint(own) == hint(other_client)

        # An edit that only changes a set still changes what friends see.
        payload = workout_payload(named(other_client, "Back Squat")["id"])
        payload["movements"][0]["sets"][0]["reps"] = 6
        edited = other_client.put(f"/api/workouts/{workout['id']}", json=payload)
        assert edited.status_code == 200, edited.text
        assert next_hint(viewer) == hint(other_client)

        assert other_client.delete(f"/api/workouts/{workout['id']}").status_code == 204
        assert next_hint(viewer) == hint(other_client)


def test_reactions_and_comments_tell_the_workout_owner_s_friends(client, other_client):
    third = TestClient(client.app)
    third.user = register_user(third, "third", "Third")
    befriend(client, other_client)
    befriend(third, other_client)
    workout = save_workout(other_client)
    with client.websocket_connect(SOCKET) as viewer:
        reacted = third.put(
            f"/api/sharing/workouts/{workout['id']}/reaction", json={"reaction": "fire"}
        )
        assert reacted.status_code == 200, reacted.text
        assert next_hint(viewer) == hint(other_client)

        comment = third.post(
            f"/api/sharing/workouts/{workout['id']}/comments", json={"body": "Strong!"}
        )
        assert comment.status_code == 201, comment.text
        assert next_hint(viewer) == hint(other_client)

        assert third.delete(f"/api/sharing/comments/{comment.json()['id']}").status_code == 204
        assert next_hint(viewer) == hint(other_client)
        assert third.delete(f"/api/sharing/workouts/{workout['id']}/reaction").status_code == 200
        assert next_hint(viewer) == hint(other_client)
    third.close()


def test_only_windows_whose_feed_shows_the_member_hear(client, other_client):
    stranger = TestClient(client.app)
    stranger.user = register_user(stranger, "stranger", "Stranger")
    share(stranger)
    share(other_client)
    share(client)
    with (
        client.websocket_connect(SOCKET) as viewer,
        stranger.websocket_connect(SOCKET) as outsider,
    ):
        # A public profile is not a friendship: the feed only lists friends.
        save_workout(other_client)
        assert friend_activity_audience({other_client.user["id"]: friend_activity.FRIENDS}) == {
            other_client.user["id"]: []
        }
        nothing_before_sentinel(viewer, client)
        nothing_before_sentinel(outsider, stranger)

        befriend(client, other_client)
        # The request and the acceptance each changed the viewer's own friends list.
        assert [next_hint(viewer), next_hint(viewer)] == [hint(client)] * 2
        assert friend_activity_audience({other_client.user["id"]: friend_activity.FRIENDS}) == {
            other_client.user["id"]: [client.user["id"]]
        }

        # A member who stops sharing tells friends once, so their feeds drop the workouts...
        share(other_client, "private")
        assert next_hint(viewer) == hint(other_client)
        # ...and after that their activity stays private.
        save_workout(other_client)
        assert friend_activity_audience({other_client.user["id"]: friend_activity.FRIENDS}) == {
            other_client.user["id"]: []
        }
        nothing_before_sentinel(viewer, client)

        share(other_client)
        assert next_hint(viewer) == hint(other_client)
        # A viewer who blocks the member stops hearing about them.
        assert client.post(f"/api/sharing/blocks/{other_client.user['id']}").status_code == 204
        next_hint(viewer)  # the block itself
        save_workout(other_client)
        assert friend_activity_audience({other_client.user["id"]: friend_activity.SHARING}) == {
            other_client.user["id"]: []
        }
        nothing_before_sentinel(viewer, client)
    stranger.close()


def test_friendship_changes_tell_both_members_own_windows(client, other_client):
    share(client)
    share(other_client)
    with (
        client.websocket_connect(SOCKET) as requester,
        other_client.websocket_connect(SOCKET) as recipient,
    ):
        assert client.post(f"/api/sharing/friends/{other_client.user['id']}").status_code == 200
        assert next_hint(requester) == hint(client)
        assert next_hint(recipient) == hint(other_client)
        accepted = other_client.post(f"/api/sharing/friends/{client.user['id']}/accept")
        assert accepted.status_code == 200
        # Each window reads its own feed again, which now includes the other member.
        assert next_hint(requester) == hint(client)
        assert next_hint(recipient) == hint(other_client)


def test_profile_changes_shown_on_feeds_tell_friends(client, other_client, announced):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        renamed = other_client.patch("/api/profile", json={"display_name": "New Name"})
        assert renamed.status_code == 200, renamed.text
        assert next_hint(viewer) == hint(other_client)
        assert other_client.put("/api/sharing", json={"visibility": "public"}).status_code == 200
        assert next_hint(viewer) == hint(other_client)  # sharing choices always tell friends
        # Changes friends never see stay quiet.
        before = len(announced)
        with SessionLocal() as db:
            db.get(User, other_client.user["id"]).last_active_at = utc_now()
            db.commit()
        assert announced[before:] == []
        nothing_before_sentinel(viewer, client)


def test_sample_workouts_and_rolled_back_changes_stay_quiet(client, other_client, announced):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        workout = save_workout(other_client)
        assert next_hint(viewer) == hint(other_client)
        before = len(announced)
        with SessionLocal() as db:
            db.get(TrainingWorkout, workout["id"]).is_sample = True
            db.commit()
        # Sample workouts are never shared, so writing one is quiet.
        with SessionLocal() as db:
            db.get(TrainingWorkout, workout["id"]).name = "Renamed sample"
            db.commit()
        assert announced[before:] == []
        nothing_before_sentinel(viewer, client)

        before = len(announced)
        with SessionLocal() as db:
            db.get(TrainingWorkout, workout["id"]).is_sample = False
            db.flush()
            db.rollback()
            db.commit()
        with SessionLocal() as db:
            friend_activity.mark(db, other_client.user["id"])
            db.rollback()
            db.commit()
        assert announced[before:] == []
        nothing_before_sentinel(viewer, client)
