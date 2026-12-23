"""The checks a sign-up form makes before it creates the account."""

from __future__ import annotations

from contextlib import contextmanager

import pytest
from conftest import TEST_INVITE_CODE, TEST_PASSWORD
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.accounts import MAX_SIGNUP_CHECKS_PER_ADDRESS, USERNAME_PATTERN, free_username
from app.auth import LoginThrottle, utc_now
from app.config import get_settings
from app.database import SessionLocal
from app.main import create_app
from app.models import User, UserSession


@contextmanager
def app_client(**settings_overrides):
    settings = get_settings().model_copy(update=settings_overrides)
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def add_user(username: str, display_name: str | None = None, **fields) -> None:
    with SessionLocal() as db:
        db.add(
            User(
                username=username,
                display_name=display_name or username.title(),
                password_hash="unused",
                **fields,
            )
        )
        db.commit()


def check(client: TestClient, **body):
    return client.post("/api/auth/signup-check", json={"invite_code": TEST_INVITE_CODE, **body})


def register(client: TestClient, **body):
    return client.post(
        "/api/auth/register",
        json={
            "username": "newcomer",
            "display_name": "Newcomer",
            "password": TEST_PASSWORD,
            "invite_code": TEST_INVITE_CODE,
            **body,
        },
    )


def error_code(response) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["code"]


def test_reports_free_names_without_creating_or_reserving_anything(client):
    response = check(TestClient(client.app), display_name=" Sam  Sample ", username=" Sam.Sample ")

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {
        "display_name_available": True,
        "username_available": True,
        "username_suggestion": "sam.sample",
    }
    with SessionLocal() as db:
        assert db.scalar(select(func.count(User.id))) == 1
        assert db.scalar(select(func.count(UserSession.id))) == 1
    # Checking the code does not use it up.
    assert check(client).status_code == 200
    assert register(client, username="sam.sample", display_name="Sam Sample").status_code == 201


def test_only_answers_what_was_asked(client):
    assert check(client).json() == {
        "display_name_available": None,
        "username_available": None,
        "username_suggestion": None,
    }
    assert check(client, display_name="OWNER ").json() == {
        "display_name_available": False,
        "username_available": None,
        "username_suggestion": None,
    }


def test_a_taken_username_comes_with_a_free_one(client):
    add_user("sam.sample")
    add_user("sam.sample2")

    assert check(client, username="SAM.sample").json() == {
        "display_name_available": None,
        "username_available": False,
        "username_suggestion": "sam.sample3",
    }
    assert register(client, username="sam.sample3").status_code == 201


def test_a_disabled_account_still_holds_its_names(client):
    add_user("away.member", "Away Member", disabled_at=utc_now())

    answer = check(client, display_name="away member", username="away.member").json()

    assert answer["display_name_available"] is False
    assert answer["username_available"] is False
    assert error_code(register(client, username="away.member")) == (409, "username_taken")


@pytest.mark.parametrize(
    ("wanted", "second", "twelfth"),
    [
        ("sam", "sam2", "sam12"),
        ("sam1990", "sam1990.2", "sam1990.12"),
        ("a--", "a--2", "a--12"),
        ("x" * 32, "x" * 31 + "2", "x" * 30 + "12"),
        ("9" * 32, "9" * 30 + ".2", "9" * 29 + ".12"),
    ],
)
def test_suggested_usernames_always_follow_the_username_rules(client, wanted, second, twelfth):
    with SessionLocal() as db:
        assert free_username(db, wanted) == wanted
        offered = []
        for _ in range(12):
            username = free_username(db, wanted)
            assert USERNAME_PATTERN.fullmatch(username), username
            assert username not in offered
            offered.append(username)
            db.add(User(username=username, display_name=username, password_hash="unused"))
            db.flush()
        assert offered[1] == second
        assert offered[11] == twelfth


def test_suggestions_go_past_the_first_batch(client):
    with SessionLocal() as db:
        for number in range(1, 120):
            name = "sam" if number == 1 else f"sam{number}"
            db.add(User(username=name, display_name=name, password_hash="unused"))
        db.commit()
    assert check(client, username="sam").json()["username_suggestion"] == "sam120"


@pytest.mark.parametrize("body", [{"username": "ab"}, {"username": "josé"}, {"display_name": " "}])
def test_refuses_names_the_account_could_not_have(client, body):
    assert error_code(check(client, **body)) == (422, "validation_error")


@pytest.mark.parametrize("code", ["wrong", "", None])
def test_says_nothing_about_names_without_a_valid_invite_code(client, code):
    taken = check(client, invite_code=code, display_name="Owner", username="owner")
    free = check(client, invite_code=code, display_name="Nobody", username="nobody")

    assert error_code(taken) == (403, "invalid_invite_code")
    assert taken.json() == free.json()


def test_wrong_codes_share_one_allowance_with_registering(client):
    # Ten wrong codes are allowed from one address, however they are split between the two.
    for _ in range(5):
        assert error_code(check(client, invite_code="guess")) == (403, "invalid_invite_code")
        assert error_code(register(client, invite_code="guess")) == (403, "invalid_invite_code")

    assert error_code(check(client)) == (429, "too_many_attempts")
    assert error_code(register(client)) == (429, "too_many_attempts")


def test_each_address_can_only_look_up_so_many_names(client):
    for number in range(MAX_SIGNUP_CHECKS_PER_ADDRESS):
        assert check(client, username=f"lifter{number}").status_code == 200

    refused = check(client, username="owner")
    assert error_code(refused) == (429, "too_many_checks")
    assert "owner" not in refused.text
    # A wrong code still says so, and signing up still works.
    assert error_code(check(client, invite_code="guess")) == (403, "invalid_invite_code")
    assert register(client).status_code == 201


def test_the_allowance_refills_as_time_passes():
    now = [0.0]
    throttle = LoginThrottle(window_seconds=60, clock=lambda: now[0])
    assert [throttle.allow("a", 2) for _ in range(3)] == [True, True, False]
    assert throttle.allow("b", 2)
    now[0] = 61
    # Refused uses are not counted, so waiting out the window is always enough.
    assert throttle.allow("a", 2)


def test_closed_registration_answers_nothing(client):
    with app_client(allow_registration=False) as closed:
        response = check(closed, display_name="Owner", username="owner")
        assert error_code(response) == (403, "registration_closed")


def test_works_without_an_invite_code_when_the_server_has_none(client):
    with app_client(registration_invite_code=None, allow_registration=True) as open_client:
        answer = open_client.post("/api/auth/signup-check", json={"username": "owner"})
        assert answer.json()["username_suggestion"] == "owner2"


def test_first_account_needs_the_invite_code_or_the_command_line(anonymous_client):
    assert check(anonymous_client, username="owner").json()["username_available"] is True
    with app_client(registration_invite_code=None, allow_registration=True) as open_client:
        response = open_client.post("/api/auth/signup-check", json={"username": "owner"})
        assert error_code(response) == (403, "setup_required")
