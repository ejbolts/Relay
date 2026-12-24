"""Who sees a comment. On your own workout you see, are told about and can delete every comment;
everyone else sees only those by members whose profile they can see. A member who is disabled, or
where a block stands between them and the workout's owner, has their comments hidden from everyone,
so nobody ever sees a comment on your workout that you don't."""

from __future__ import annotations

import pytest
from conftest import TEST_PASSWORD, register_user
from fastapi.testclient import TestClient
from test_admin import set_disabled
from test_sharing import befriend, share
from test_workout_comments import post
from test_workout_reactions import log_workout

BODY = "Nice ego lifting"


@pytest.fixture
def people(client, other_client):
    """The workout's owner, the comment's author, the author's friend, and an administrator."""
    third = TestClient(client.app)
    fourth = TestClient(client.app)
    third.user = register_user(third, "author", "Author")
    fourth.user = register_user(fourth, "witness", "Witness")
    owner, author, witness, admin = other_client, third, fourth, client
    for member in (owner, witness, admin):
        share(member, "public")
    share(author, "followers")
    befriend(author, witness)
    workout = log_workout(owner, "Bench day", 0)
    owner.discussion = f"/api/sharing/workouts/{workout['id']}/comments"
    yield owner, author, witness, admin
    third.close()
    fourth.close()


def bodies(viewer: TestClient, discussion: str) -> list[str]:
    page = viewer.get(discussion)
    assert page.status_code == 200, page.text
    comments = page.json()
    assert comments["total"] == len(comments["items"]) == comments["reactions"]["comment_count"]
    return [item["body"] for item in comments["items"]]


def notices(viewer: TestClient) -> list[tuple[str, str]]:
    found = viewer.get("/api/sharing/notifications").json()["comments"]
    return [(notice["kind"], notice["body"]) for notice in found]


def count_on_profile(viewer: TestClient, owner: TestClient) -> int:
    page = viewer.get(f"/api/sharing/profiles/{owner.user['id']}/workouts").json()
    [reactions] = page["reactions"].values()
    return reactions["comment_count"]


def test_a_comment_by_a_member_who_shares_with_friends_only(people):
    owner, author, witness, admin = people
    comment = post(author, owner.discussion, BODY)

    assert bodies(owner, owner.discussion) == [BODY]
    [item] = owner.get(owner.discussion).json()["items"]
    assert item["can_delete"] is True and item["can_edit"] is False
    assert item["author"]["display_name"] == "Author"
    assert notices(owner) == [("comment", BODY)]
    # The author's friend sees it too. Someone who can't see the author's profile doesn't,
    # administrators included, and can't delete it.
    assert bodies(witness, owner.discussion) == [BODY]
    assert bodies(admin, owner.discussion) == []
    assert count_on_profile(witness, owner) == 1
    assert count_on_profile(admin, owner) == 0
    url = f"/api/sharing/comments/{comment['id']}"
    assert witness.delete(url).status_code == 403
    assert admin.delete(url).status_code == 404

    # The owner still can't open the profile: only the comment was written for them.
    training = f"/api/sharing/profiles/{author.user['id']}/workouts"
    assert owner.get(training).status_code == 403

    assert owner.delete(url).status_code == 204
    for viewer in (owner, author, witness):
        assert bodies(viewer, owner.discussion) == []
    assert notices(owner) == []


def test_replies_and_reactions_from_the_same_member_reach_the_owner(people):
    owner, author, witness, admin = people
    root = post(owner, owner.discussion, "New bar")
    reply = post(author, owner.discussion, BODY, reply_to_id=root["id"])
    reaction = f"/api/sharing/comments/{root['id']}/reaction"
    assert author.put(reaction, json={"reaction": "fire"}).status_code == 200

    assert bodies(owner, owner.discussion) == ["New bar", BODY]
    assert sorted(notices(owner)) == [("comment_reaction", "New bar"), ("reply", BODY)]
    # The owner can answer; whoever can't see the reply doesn't see the answer to it either.
    answer = post(owner, owner.discussion, "Thanks", reply_to_id=reply["id"])
    assert answer["reply_to"]["display_name"] == "Author"
    assert notices(author) == [("reply", "Thanks")]
    assert bodies(witness, owner.discussion) == ["New bar", BODY, "Thanks"]
    assert bodies(admin, owner.discussion) == ["New bar"]


def test_a_former_friends_comment_stays_with_the_owner(people):
    owner, author, witness, admin = people
    befriend(owner, author)
    post(author, owner.discussion, BODY)
    assert bodies(owner, owner.discussion) == [BODY]
    assert author.delete(f"/api/sharing/friends/{owner.user['id']}").status_code == 204
    assert bodies(owner, owner.discussion) == [BODY]
    assert notices(owner) == [("comment", BODY)]
    assert bodies(admin, owner.discussion) == []


def test_a_member_who_turned_private_is_hidden_from_everyone_but_the_owner(people):
    owner, author, witness, admin = people
    comment = post(author, owner.discussion, BODY)
    share(author, "private")
    assert bodies(owner, owner.discussion) == [BODY]
    assert bodies(witness, owner.discussion) == bodies(admin, owner.discussion) == []
    # Their profile and photo stay private.
    profile = f"/api/sharing/profiles/{author.user['id']}"
    assert owner.get(profile).status_code == owner.get(f"{profile}/photo").status_code == 404
    assert owner.delete(f"/api/sharing/comments/{comment['id']}").status_code == 204


def test_an_owner_who_turned_private_keeps_the_comments_on_their_workout(people):
    owner, author, witness, admin = people
    befriend(owner, author)
    comment = post(author, owner.discussion, BODY)
    share(owner, "private")
    assert bodies(owner, owner.discussion) == [BODY]
    assert notices(owner) == [("comment", BODY)]
    for viewer in (author, witness, admin):
        assert viewer.get(owner.discussion).status_code == 404
    assert owner.delete(f"/api/sharing/comments/{comment['id']}").status_code == 204


@pytest.mark.parametrize("blocked_by", ["owner", "author"])
def test_a_block_hides_the_comments_from_everyone_until_it_ends(people, blocked_by):
    owner, author, witness, admin = people
    share(author, "public")
    comment = post(author, owner.discussion, BODY)
    post(witness, owner.discussion, "Leave it", reply_to_id=comment["id"])
    for viewer in (owner, witness, admin):
        assert bodies(viewer, owner.discussion) == [BODY, "Leave it"]
    blocker, blocked = (owner, author) if blocked_by == "owner" else (author, owner)
    block = f"/api/sharing/blocks/{blocked.user['id']}"
    assert blocker.post(block).status_code == 204

    # Before, others still read what the owner could neither see nor delete.
    for viewer in (owner, witness, admin):
        assert bodies(viewer, owner.discussion) == []
        assert count_on_profile(viewer, owner) == 0
    assert notices(owner) == []
    assert author.get(owner.discussion).status_code == 404
    url = f"/api/sharing/comments/{comment['id']}"
    assert owner.delete(url).status_code == witness.delete(url).status_code == 404

    assert blocker.delete(block).status_code == 204
    for viewer in (owner, witness, admin):
        assert bodies(viewer, owner.discussion) == [BODY, "Leave it"]


def test_a_block_between_two_others_hides_only_from_those_two(people):
    owner, author, witness, admin = people
    share(author, "public")
    post(author, owner.discussion, BODY)
    assert witness.post(f"/api/sharing/blocks/{author.user['id']}").status_code == 204
    assert bodies(witness, owner.discussion) == []
    assert bodies(owner, owner.discussion) == bodies(admin, owner.discussion) == [BODY]


def test_a_disabled_account_is_hidden_from_everyone_and_a_deleted_one_is_gone(people):
    owner, author, witness, admin = people
    share(author, "public")
    post(author, owner.discussion, BODY)
    assert set_disabled(admin, author.user["id"], True).status_code == 200
    for viewer in (owner, witness, admin):
        assert bodies(viewer, owner.discussion) == []
    assert notices(owner) == []

    assert set_disabled(admin, author.user["id"], False).status_code == 200
    assert bodies(owner, owner.discussion) == [BODY]
    signed_in = author.post(
        "/api/auth/login", json={"username": "author", "password": TEST_PASSWORD}
    )
    assert signed_in.status_code == 200, signed_in.text
    deleted = author.request("DELETE", "/api/profile", json={"password": TEST_PASSWORD})
    assert deleted.status_code == 204, deleted.text
    for viewer in (owner, witness, admin):
        assert bodies(viewer, owner.discussion) == []
    assert notices(owner) == []
