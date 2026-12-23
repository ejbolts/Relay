"""Profile borders, badges, collection and unlocks answer If-None-Match, from the read cache when
nothing they read has changed, and caching never changes who holds what."""

from __future__ import annotations

from datetime import date

import pytest
from sqlalchemy import delete, select
from test_profile_borders import (  # backdates_allowed applies to these tests too
    BENCH,
    backdates_allowed,  # noqa: F401
    set_sex,
    workout,
)
from test_profile_unlocks import celebrate_from, day, seen
from test_read_cache import assert_not_modified, fresh_etag

from app import read_cache
from app.database import SessionLocal
from app.models import ProfileBorderUnlock, User
from app.profile_badges import sync_badges
from app.profile_borders import borders_for, load_border_history

AWARD_READS = (
    "/api/profile/borders",
    "/api/profile/badges",
    "/api/profile/collection",
    "/api/profile/unlocks",
)


@pytest.fixture(autouse=True)
def cleared_cache():
    read_cache.cache.clear()
    yield
    read_cache.cache.clear()


def bodies(client) -> dict[str, bytes]:
    out = {}
    for path in AWARD_READS:
        response = client.get(path)
        assert response.status_code == 200, response.text
        assert response.headers["cache-control"] == "no-store"
        out[path] = response.content
    return out


def unlock_dates(client) -> dict[str, str]:
    with SessionLocal() as db:
        return {
            key: on.isoformat()
            for key, on in db.execute(
                select(ProfileBorderUnlock.border_key, ProfileBorderUnlock.unlocked_on).where(
                    ProfileBorderUnlock.user_id == client.user["id"]
                )
            )
        }


def test_holders_keep_what_they_earned_and_new_training_still_unlocks(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    workout(client, day(0), BENCH, [{"weight_kg": 45, "reps": 1}])
    first = bodies(client)
    etags = {path: fresh_etag(client, path) for path in AWARD_READS}
    for path, etag in etags.items():
        assert_not_modified(client, path, etag)
    # Cached answers are what working them out again gives.
    assert bodies(client) == first
    read_cache.cache.clear()
    assert bodies(client) == first
    held = client.get("/api/profile/borders").json()
    bench = {item["key"]: item for item in held["borders"]}["bench-club-1"]
    assert bench["unlocked"] is True
    assert bench["unlocked_on"] == day(0).isoformat()
    assert unlock_dates(client)["bench-club-1"] == day(0).isoformat()

    # New training moves every award read's key, records what it earns, and keeps the rest.
    workout(client, day(1), BENCH, [{"weight_kg": 62.5, "reps": 3}])
    for path, etag in etags.items():
        assert client.get(path, headers={"If-None-Match": etag}).status_code == 200
    borders = {item["key"]: item for item in client.get("/api/profile/borders").json()["borders"]}
    assert borders["bench-club-1"]["unlocked_on"] == day(0).isoformat()
    assert borders["bench-club-2"]["unlocked"] is True
    assert borders["bench-club-2"]["unlocked_on"] == day(1).isoformat()
    dates = unlock_dates(client)
    assert dates["bench-club-1"] == day(0).isoformat()
    assert dates["bench-club-2"] == day(1).isoformat()
    listed = [item["key"] for item in client.get("/api/profile/unlocks").json()["unlocks"]]
    assert {"bench-club-1", "bench-club-2"} <= set(listed)


def test_marking_unlocks_seen_moves_the_key(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    workout(client, day(0), BENCH, [{"weight_kg": 45, "reps": 1}])
    etag = fresh_etag(client, "/api/profile/unlocks")
    assert [item["key"] for item in client.get("/api/profile/unlocks").json()["unlocks"]] == [
        "bench-club-1"
    ]
    seen(client, ["bench-club-1"])
    after = client.get("/api/profile/unlocks", headers={"If-None-Match": etag})
    assert after.status_code == 200
    assert after.json()["unlocks"] == []
    # A deleted workout takes its border away, as before (AGENTS.md: deleting the training).
    saved = workout(client, day(2), BENCH, [{"weight_kg": 30, "reps": 5}])
    etag = fresh_etag(client, "/api/profile/borders")
    assert client.delete(f"/api/workouts/{saved['id']}").status_code in (200, 204)
    assert fresh_etag(client, "/api/profile/borders") != etag


def test_the_sex_and_the_progress_range_are_in_the_key(client):
    workout(client, day(0), BENCH, [{"weight_kg": 45, "reps": 1}])
    etag = fresh_etag(client, "/api/profile/borders")
    set_sex(client, "female")
    assert fresh_etag(client, "/api/profile/borders") != etag
    progress = "/api/profile/collection/progress?start={}&end={}"
    week = fresh_etag(client, progress.format(day(0), day(6)))
    assert fresh_etag(client, progress.format(day(0), day(13))) != week
    assert_not_modified(client, progress.format(day(0), day(6)), week)


def account_generation(client) -> tuple[int, int, int]:
    return read_cache.generations.of(client.user["id"])


def test_reading_awards_that_changed_nothing_keeps_every_key(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    workout(client, day(0), BENCH, [{"weight_kg": 45, "reps": 1}])
    bodies(client)  # records bench-club-1 and any badges
    generation = account_generation(client)
    records = fresh_etag(client, "/api/personal-records")
    # Every award read, and the syncs behind them, find their rows already recorded.
    bodies(client)
    with SessionLocal() as db:
        user = db.get(User, client.user["id"])
        history = load_border_history(db, user, date.today())
        borders_for(db, user, date.today(), history)  # syncs the unlock dates
        sync_badges(db, user, date.today(), history)
    assert account_generation(client) == generation
    assert_not_modified(client, "/api/personal-records", records)


def test_recording_a_new_unlock_still_moves_the_key(client):
    celebrate_from(client, day(-1))
    set_sex(client, "male")
    workout(client, day(0), BENCH, [{"weight_kg": 45, "reps": 1}])
    bodies(client)
    with SessionLocal() as db:
        db.execute(
            delete(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id == client.user["id"])
        )
        db.commit()
    generation = account_generation(client)
    etag = fresh_etag(client, "/api/profile/borders")
    assert account_generation(client) != generation
    assert unlock_dates(client)["bench-club-1"] == day(0).isoformat()
    assert fresh_etag(client, "/api/profile/borders") != etag
