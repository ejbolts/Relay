"""Unlock celebrations: new borders and badges are listed until the app marks them seen."""

from __future__ import annotations

import importlib.util
from datetime import date, timedelta
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text, update
from test_auth import named
from test_profile_borders import (  # backdates_allowed applies to these tests too
    BENCH,
    backdates_allowed,  # noqa: F401
    borders,
    set_sex,
    workout,
)

from app.database import SessionLocal
from app.models import User

# History in these tests sits inside the window celebrations look back over.
START = date.today() - timedelta(days=20)


def day(offset: int) -> date:
    return START + timedelta(days=offset)


def celebrate_from(test_client: TestClient, since: date | None) -> None:
    """Tests log history dated before the account was made, so move its celebrations day."""
    with SessionLocal() as db:
        db.execute(
            update(User).where(User.id == test_client.user["id"]).values(celebrations_since=since)
        )
        db.commit()


def unlocks(test_client: TestClient) -> list[dict]:
    response = test_client.get("/api/profile/unlocks")
    assert response.status_code == 200, response.text
    return response.json()["unlocks"]


def seen(test_client: TestClient, borders: list[str] = (), badges: list[str] = ()):
    response = test_client.post(
        "/api/profile/unlocks/seen", json={"borders": list(borders), "badges": list(badges)}
    )
    assert response.status_code == 204, response.text


def test_new_borders_and_badges_are_listed_until_they_are_seen(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    for offset in range(4):
        workout(client, day(offset), BENCH, [{"weight_kg": 30, "reps": 5}])
    assert unlocks(client) == []

    # The fifth workout earns First Steps; a heavier bench earns two Bench Club tiers and a PR.
    workout(client, day(5), BENCH, [{"weight_kg": 62.5, "reps": 3}])
    listed = {item["key"]: item for item in unlocks(client)}
    assert {"first-steps", "bench-club-1", "bench-club-2", "first-pr"} <= set(listed)
    assert listed["bench-club-2"] == {
        "kind": "border",
        "key": "bench-club-2",
        "name": "Bench Club II",
        "requirement": "Bench press 60 kg · 1 plate",
        "unlocked_on": day(5).isoformat(),
        "rarity": "rare",
        "family": "bench",
        "tier": 2,
        "badge_kind": None,
    }
    assert listed["first-pr"]["kind"] == "badge"
    assert listed["first-pr"]["badge_kind"] == "badge"
    assert listed["first-pr"]["family"] is None
    assert listed["first-pr"]["requirement"] == "Set your first personal record"

    borders = [key for key, item in listed.items() if item["kind"] == "border"]
    badges = [key for key, item in listed.items() if item["kind"] == "badge"]
    seen(client, borders, badges)
    assert unlocks(client) == []

    # Something earned later is new again; what was seen stays seen.
    workout(client, day(7), BENCH, [{"weight_kg": 100, "reps": 1}])
    assert [item["key"] for item in unlocks(client)] == ["bench-club-3"]


def test_log_n_workouts_says_that_cardio_counts_where_the_account_has_cardio_only_workouts(client):
    celebrate_from(client, day(-1))
    lift = [{"weight_kg": 30, "reps": 5}]
    for offset in range(3):
        workout(client, day(offset), BENCH, lift)
    # A run beside lifting is not a workout of its own, so both counts agree.
    run = {"exercise_id": named(client, "Running")["id"], "sets": [{"duration_seconds": 1800}]}
    bench = {"exercise_id": named(client, BENCH)["id"], "sets": lift}
    workout(client, day(3), movements=[bench, run])
    listed = borders(client)
    assert listed["first-steps"]["progress"]["unit"] == "workouts"

    workout(client, day(4), movements=[run])
    listed = borders(client)
    # Five workouts for the border, four under "Workouts": the reward says why.
    assert listed["first-steps"]["unlocked"]
    assert listed["first-steps"]["requirement"] == "Log 5 workouts, cardio included"
    assert listed["regular"]["requirement"] == "Log 50 workouts"
    assert listed["regular"]["progress"] == {
        "current": 5,
        "target": 50,
        "unit": "incl. cardio",
    }
    assert [item["requirement"] for item in unlocks(client) if item["key"] == "first-steps"] == [
        "Log 5 workouts, cardio included"
    ]
    # The weekly review says the same of the week they were in.
    week = client.get(
        "/api/profile/collection/progress", params={"start": day(0), "end": day(4)}
    ).json()["progressed"]
    units = {item["key"]: item["unit"] for item in week}
    assert units["regular"] == "incl. cardio"
    assert "incl. cardio" not in {unit for key, unit in units.items() if key != "regular"}
    # Only this number stands beside "Workouts".
    assert not any(
        "cardio included" in item["requirement"]
        or "incl. cardio" in (item["progress"] or {}).get("unit", "")
        for item in listed.values()
        if item["family"] != "workouts"
    )


@pytest.mark.auth_flow
def test_a_new_account_celebrates_from_the_day_before_it_was_made(client):
    with SessionLocal() as db:
        made = db.get(User, client.user["id"]).celebrations_since
    # A day early, so a workout dated by a clock a little behind the server's still counts.
    assert made == date.today() - timedelta(days=1)


def test_only_unlocks_from_the_celebrations_day_are_listed(client):
    # By default only what the account earns from when it was made counts: history logged with
    # earlier dates (such as late entries) is not replayed.
    for offset in range(5):
        workout(client, day(offset))
    assert unlocks(client) == []

    celebrate_from(client, day(4))
    assert [item["key"] for item in unlocks(client)] == ["first-steps"]
    celebrate_from(client, day(5))
    assert unlocks(client) == []
    # An account made before celebrations existed falls back to the day it was made.
    celebrate_from(client, None)
    assert unlocks(client) == []


def test_unlocks_older_than_the_look_back_are_not_celebrated(client):
    celebrate_from(client, date.today() - timedelta(days=90))
    for offset in range(5):
        workout(client, date.today() - timedelta(days=45 - offset))
    # First Steps came 41 days ago, before the 30 days celebrations look back over.
    assert unlocks(client) == []


def test_a_border_earned_again_is_celebrated_again(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    saved = workout(client, day(0), BENCH, [{"weight_kg": 45, "reps": 1}])
    assert [item["key"] for item in unlocks(client)] == ["bench-club-1"]
    seen(client, ["bench-club-1"])

    deleted = client.delete(f"/api/workouts/{saved['id']}")
    assert deleted.status_code in (200, 204), deleted.text
    assert unlocks(client) == []
    workout(client, day(1), BENCH, [{"weight_kg": 45, "reps": 1}])
    assert [item["key"] for item in unlocks(client)] == ["bench-club-1"]


def told(test_client: TestClient, *shown: dict) -> dict:
    """The request an app makes about these unlocks, which may arrive much later."""
    return {
        "account": test_client.user["id"],
        "borders": [item["key"] for item in shown if item["kind"] == "border"],
        "badges": [item["key"] for item in shown if item["kind"] == "badge"],
        "unlocks": [
            {name: item[name] for name in ("kind", "key", "unlocked_on")} for item in shown
        ],
    }


def tell(test_client: TestClient, request: dict) -> None:
    response = test_client.post("/api/profile/unlocks/seen", json=request)
    assert response.status_code == 204, response.text


def earn_border(test_client: TestClient, offset: int) -> list[dict]:
    """A session that earns Bench Club I."""
    return [workout(test_client, day(offset), BENCH, [{"weight_kg": 45, "reps": 1}])]


def earn_badge(test_client: TestClient, offset: int) -> list[dict]:
    """Two sessions that earn First PR, and no border."""
    return [
        workout(test_client, day(offset - 1), BENCH, [{"weight_kg": 20, "reps": 5}]),
        workout(test_client, day(offset), BENCH, [{"weight_kg": 25, "reps": 5}]),
    ]


def lose(test_client: TestClient, workouts: list[dict]) -> None:
    for saved in workouts:
        test_client.delete(f"/api/workouts/{saved['id']}").raise_for_status()
    assert unlocks(test_client) == []


EITHER_KIND = pytest.mark.parametrize(
    ("earn", "key"), [(earn_border, "bench-club-1"), (earn_badge, "first-pr")]
)


@EITHER_KIND
def test_late_word_of_an_earlier_unlock_does_not_hide_one_earned_again(client, earn, key):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    workouts = earn(client, 1)
    [shown] = unlocks(client)
    assert shown["key"] == key
    # The app has shown it, but its word of that is still on the way.
    late = told(client, shown)
    lose(client, workouts)
    earn(client, 4)
    [again] = unlocks(client)
    assert (again["key"], again["unlocked_on"]) == (key, day(4).isoformat())

    # It arrives, and is tried once more by an app that didn't hear back.
    tell(client, late)
    tell(client, late)
    assert unlocks(client) == [again]

    tell(client, told(client, again))
    assert unlocks(client) == []


@EITHER_KIND
def test_late_word_from_another_device_changes_nothing_that_was_seen_since(client, earn, key):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    workouts = earn(client, 1)
    late = told(client, *unlocks(client))
    lose(client, workouts)
    earn(client, 4)
    tell(client, told(client, *unlocks(client)))
    assert unlocks(client) == []

    tell(client, late)
    assert unlocks(client) == []


def test_word_of_several_marks_those_still_held_since_the_day_it_names(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    lost = earn_border(client, 0)
    [club] = unlocks(client)
    lose(client, lost)
    # Bench Club II comes with the first tier, which is earned again, and a first record.
    workout(client, day(2), BENCH, [{"weight_kg": 20, "reps": 1}])
    workout(client, day(3), BENCH, [{"weight_kg": 62.5, "reps": 1}])
    listed = {item["key"]: item for item in unlocks(client)}
    assert set(listed) == {"bench-club-1", "bench-club-2", "first-pr"}

    tell(client, told(client, club, listed["bench-club-2"], listed["first-pr"]))
    assert unlocks(client) == [listed["bench-club-1"]]


def test_an_older_app_names_only_keys_which_stand_for_what_is_held_now(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    lose(client, earn_border(client, 0))
    earn_border(client, 1)
    assert [item["key"] for item in unlocks(client)] == ["bench-club-1"]
    seen(client, ["bench-club-1"])
    assert unlocks(client) == []


def test_days_count_instead_of_the_keys_beside_them(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    earn_border(client, 0)
    listed = unlocks(client)
    tell(client, {"borders": ["bench-club-1"], "badges": [], "unlocks": []})
    assert unlocks(client) == listed
    refused = client.post(
        "/api/profile/unlocks/seen",
        json={"unlocks": [{"kind": "border", "key": "bench-club-1", "unlocked_on": "soon"}]},
    )
    assert refused.status_code == 422
    assert unlocks(client) == listed


def test_marking_unknown_or_other_accounts_unlocks_changes_nothing(client, other_client):
    celebrate_from(client, day(-1))
    for offset in range(5):
        workout(client, day(offset))
    # Reading records the unlock rows; another account still can't mark them.
    assert "first-steps" in [item["key"] for item in unlocks(client)]
    seen(other_client, ["first-steps"], ["first-pr"])
    seen(client, ["no-such-border"], ["no-such-badge"])
    assert "first-steps" in [item["key"] for item in unlocks(client)]


def test_marking_seen_for_an_account_that_is_not_signed_in_saves_nothing(client, other_client):
    celebrate_from(client, day(-1))
    for offset in range(5):
        workout(client, day(offset))
    assert "first-steps" in [item["key"] for item in unlocks(client)]

    # The app names the account it showed them to, but someone else is signed in by now.
    named = {"borders": ["first-steps"], "badges": [], "account": other_client.user["id"]}
    refused = client.post("/api/profile/unlocks/seen", json=named)
    assert refused.status_code == 409, refused.text
    assert refused.json()["error"]["code"] == "unlocks_account_mismatch"
    assert "first-steps" in [item["key"] for item in unlocks(client)]

    # The account's own list is saved, as is one from an older app, which names no account.
    named["account"] = client.user["id"]
    assert client.post("/api/profile/unlocks/seen", json=named).status_code == 204
    assert "first-steps" not in [item["key"] for item in unlocks(client)]


def test_unlock_celebrations_migration_adds_and_removes_its_columns():
    path = Path(__file__).resolve().parents[1] / "migrations/versions/0073_unlock_celebrations.py"
    spec = importlib.util.spec_from_file_location("unlock_celebrations_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    assert migration.down_revision == "0072_profile_badges"
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT)"))
        connection.execute(text("INSERT INTO users VALUES ('owner', 'owner')"))
        for table, key, day in (
            ("profile_border_unlocks", "border_key", "unlocked_on"),
            ("profile_badge_unlocks", "badge_key", "earned_on"),
        ):
            connection.execute(text(f"CREATE TABLE {table} (user_id TEXT, {key} TEXT, {day} DATE)"))
        migration.op = Operations(MigrationContext.configure(connection))
        migration.upgrade()
        # An account that already exists celebrates only what it unlocks from now on.
        assert connection.scalar(text("SELECT celebrations_since FROM users")) is not None
        for table in ("profile_border_unlocks", "profile_badge_unlocks"):
            columns = {column["name"] for column in inspect(connection).get_columns(table)}
            assert "celebrated_at" in columns
        migration.downgrade()
        columns = {column["name"] for column in inspect(connection).get_columns("users")}
        assert columns == {"id", "username"}
        for table in ("profile_border_unlocks", "profile_badge_unlocks"):
            columns = {column["name"] for column in inspect(connection).get_columns(table)}
            assert "celebrated_at" not in columns
