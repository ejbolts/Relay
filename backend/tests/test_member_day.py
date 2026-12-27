"""The day is the member's: what they log on their own morning counts at once, wherever the
server's clock is, and two devices in different days never undo each other."""

from __future__ import annotations

import re
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from test_edit_impact import at_stake, lifting, save
from test_profile_borders import BENCH, borders, cardio, set_sex, wear, workout

import app
from app import member_day
from app.database import SessionLocal
from app.member_day import DAY_HEADER, latest_day, member_today
from app.models import ProfileBadgeUnlock, ProfileBorderUnlock

# Every place on earth is on the server's UTC date or a day to either side of it. A Brisbane
# morning is TOMORROW to a server on UTC, a Honolulu evening is YESTERDAY.
TODAY = datetime.now(UTC).date()
TOMORROW, YESTERDAY = TODAY + timedelta(days=1), TODAY - timedelta(days=1)
HEAVY = [{"weight_kg": 140, "reps": 1}, {"weight_kg": 100, "reps": 5}]
AWARD_READS = ("/api/profile/borders", "/api/profile/badges", "/api/profile/collection")


def on(test_client: TestClient, day: date | str | None) -> TestClient:
    """The client from here on says it is `day` where it is; None for an app that says nothing."""
    test_client.headers.pop(DAY_HEADER, None)
    if day is not None:
        test_client.headers[DAY_HEADER] = str(day)
    return test_client


def record_morning(test_client: TestClient) -> dict:
    """The member's morning on TOMORROW: a first record, and three bench borders at once."""
    set_sex(on(test_client, TOMORROW), "male")
    workout(test_client, YESTERDAY, BENCH, [{"weight_kg": 20, "reps": 5}])
    return workout(test_client, TOMORROW, BENCH, HEAVY)


def day_of(value: str | None) -> date:
    """The day the server goes by for a request with this header."""
    seen: list[date] = []

    async def endpoint(scope, receive, send):
        seen.append(member_today())

    headers = [(DAY_HEADER.lower().encode(), value.encode())] if value is not None else []
    scope = {"type": "http", "method": "GET", "path": "/api/health", "headers": headers}
    call = member_day.MemberDayMiddleware(endpoint)(scope, None, None)
    with pytest.raises(StopIteration):
        call.send(None)
    return seen[0]


def unlocks(test_client: TestClient) -> dict[str, dict]:
    response = test_client.get("/api/profile/unlocks")
    assert response.status_code == 200, response.text
    return {item["key"]: item for item in response.json()["unlocks"]}


def stored(test_client: TestClient) -> dict[str, tuple[date, bool]]:
    """Every award on the account: the day it is dated, and whether it was celebrated."""
    user_id = test_client.user["id"]
    with SessionLocal() as db:
        rows = [
            (row.border_key, row.unlocked_on, row.celebrated_at)
            for row in db.scalars(
                select(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id == user_id)
            )
        ] + [
            (row.badge_key, row.earned_on, row.celebrated_at)
            for row in db.scalars(
                select(ProfileBadgeUnlock).where(ProfileBadgeUnlock.user_id == user_id)
            )
        ]
    return {key: (day, celebrated is not None) for key, day, celebrated in rows}


# Which day is believed ---------------------------------------------------------------------------


def test_a_day_that_is_today_somewhere_is_the_members():
    for day in (YESTERDAY, TODAY, TOMORROW):
        assert day_of(str(day)) == day
    assert latest_day() == TOMORROW


@pytest.mark.parametrize(
    "value",
    [
        None,
        "",
        "tomorrow",
        "2026-02-30",
        "0000-01-01",
        str(TODAY - timedelta(days=2)),
        str(TODAY + timedelta(days=2)),
        f"{TOMORROW:%Y%m%d}",
        f"{TOMORROW.isocalendar().year}-W01-1",
        f"{TOMORROW}T08:00:00",
        "9" * 5000,
    ],
)
def test_anything_else_leaves_the_servers_day(value):
    assert day_of(value) == date.today()


def test_the_day_belongs_to_one_request(client):
    on(client, TOMORROW).get("/api/cardio")
    assert member_today() == date.today()


def test_every_day_on_the_server_goes_through_here():
    """`date.today()` elsewhere is the server's day, which is not the member's."""
    folder = Path(app.__file__).parent
    # app_notices checks a phone's clock against the server's, with two days to spare.
    allowed = {"member_day.py", "app_notices.py"}
    found = [
        f"{path.name}:{number}"
        for path in sorted(folder.rglob("*.py"))
        if path.name not in allowed
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1)
        if re.search(r"\bdate(time)?\.today\(|\bdatetime\.now\(\)", line)
    ]
    assert found == [], "Use member_day.member_today()"


# A morning the server has not reached ------------------------------------------------------------


def test_awards_come_with_the_mornings_workout(client):
    record_morning(client)
    listed = unlocks(client)
    assert {"bench-club-1", "bench-club-2", "bench-club-3", "first-pr"} <= set(listed)
    assert {item["unlocked_on"] for item in listed.values()} == {str(TOMORROW)}


def test_a_block_and_fresh_starts_can_begin_this_morning(client):
    on(client, TOMORROW)
    block = {"name": "Hypertrophy", "start_date": str(TOMORROW)}
    assert client.post("/api/training-blocks", json=block).status_code == 201
    for path in ("fresh-starts", "body-fresh-starts"):
        started = client.post(f"/api/training-blocks/{path}", json={"start_date": str(TOMORROW)})
        assert started.status_code == 201, started.text
    # The day after is still the future.
    later = str(TOMORROW + timedelta(days=1))
    ahead = client.post("/api/training-blocks", json={"name": "Next", "start_date": later})
    assert ahead.status_code == 422
    # And yesterday's member, on the same server, is refused what has not begun for them.
    on(client, YESTERDAY)
    early = client.post("/api/training-blocks", json={"name": "Early", "start_date": str(TODAY)})
    assert early.status_code == 422


def test_a_block_begun_on_a_later_day_can_still_be_renamed(client):
    """Begun in Auckland, renamed after landing in Honolulu, where that day is still to come."""
    block = {"name": "Hypertrophy", "start_date": str(TOMORROW)}
    made = on(client, TOMORROW).post("/api/training-blocks", json=block).json()["blocks"][0]
    path = f"/api/training-blocks/{made['id']}"
    for day in (TODAY, None, YESTERDAY):
        renamed = on(client, day).put(path, json={**block, "name": f"On {day}"})
        assert renamed.status_code == 200, renamed.text
        assert renamed.json()["blocks"][0]["name"] == f"On {day}"
    moved = client.put(path, json={**block, "start_date": str(TOMORROW + timedelta(days=1))})
    assert moved.status_code == 422


def test_a_challenge_runs_from_the_morning_it_is_started(client):
    path = "/api/profile/badges/there-and-back/run"

    def run(response):
        assert response.is_success, response.text
        badges = response.json()["badges"]
        return next(item["run"] for item in badges if item["key"] == "there-and-back")

    started = run(on(client, TOMORROW).post(path))
    assert started["started_on"] == str(TOMORROW)
    assert started["ends_on"] == str(TOMORROW + timedelta(days=6))
    assert started["days_left"] == 7
    # A device still in the day before finds the same run, and can't start a second one.
    on(client, TODAY)
    assert run(client.get("/api/profile/badges"))["started_on"] == str(TOMORROW)
    assert client.post(path).status_code == 409


def test_cardio_page_and_home_agree(client):
    on(client, TOMORROW)
    zones = [{"zone": z, "min_bpm": 90 + 20 * z, "max_bpm": 109 + 20 * z} for z in range(1, 6)]
    goals = {"goals": [{"zone": 2, "minutes": 150}], "heart_rate_zones": zones}
    assert client.put("/api/cardio-preferences", json=goals).is_success
    cardio(client, TOMORROW, 40, distance_km=7, average_heart_rate_bpm=140, zone="Zone 2")
    page = client.get("/api/cardio").json()
    home = client.get("/api/dashboard", params={"on_date": str(TOMORROW)}).json()
    assert page["current_week"] == home["zone2"]
    assert page["current_week"]["completed_minutes"] == 40
    assert page["goal_weeks"] == home["cardio_goals"]
    assert page["energy_periods"][0] == home["cardio_energy_periods"][0]
    assert page["energy_periods"][0]["total_sessions"] == 1


def test_a_friends_page_goes_by_the_readers_day(client, other_client):
    on(client, TOMORROW)
    workout(client, TOMORROW)
    path = f"/api/sharing/profiles/{client.user['id']}"
    here = on(other_client, TOMORROW).get(path).json()
    assert here["consistency"]["training_days"] == 1
    # Someone still in yesterday counts that day once it begins for them.
    assert on(other_client, YESTERDAY).get(path).json()["consistency"]["training_days"] == 0


@pytest.mark.parametrize("reader", [TOMORROW, TODAY, YESTERDAY, None])
def test_a_friend_in_another_day_sees_a_live_streak(client, other_client, reader):
    path = f"/api/sharing/profiles/{client.user['id']}"

    def streak():
        return on(other_client, reader).get(path).json()["consistency"]["current_streak"]

    # The owner trained up to yesterday and still has all of today.
    on(client, TODAY)
    made = [workout(client, TODAY - timedelta(days=days)) for days in (3, 2, 1)]
    assert streak() == 3
    # Past midnight for the owner, who trains on.
    workout(client, TODAY)
    workout(on(client, TOMORROW), TOMORROW)
    assert streak() == 5
    # A missed day ends it, whoever looks.
    assert client.delete(f"/api/workouts/{made[2]['id']}").status_code == 204
    assert streak() == 2


def test_a_streak_that_is_over_is_over_for_every_reader(client, other_client):
    for days in (5, 4, 3):
        workout(client, TODAY - timedelta(days=days))
    path = f"/api/sharing/profiles/{client.user['id']}"
    for reader in (TOMORROW, TODAY, YESTERDAY, None):
        read = on(other_client, reader).get(path).json()["consistency"]
        assert read["current_streak"] == 0, reader


def test_new_years_morning_and_the_week_start(monkeypatch):
    """The day is the phone's calendar's: no hour arithmetic to get wrong at a year's end."""

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 12, 31, 14, 30, tzinfo=UTC)  # 00:30 on 1 January in Brisbane

    monkeypatch.setattr(member_day, "datetime", Clock)
    assert day_of("2027-01-01") == date(2027, 1, 1)
    assert day_of("2027-01-02") == date.today()


# Two days at once --------------------------------------------------------------------------------


@pytest.mark.parametrize("behind", [TODAY, YESTERDAY, None])
def test_a_device_in_an_earlier_day_takes_no_award_back(client, other_client, behind):
    """The web says the member's day; the native app, an older release or a phone still abroad
    can be a day or two behind it."""
    record_morning(client)
    earned = unlocks(client)
    assert wear(client, "bench-club-3").is_success
    assert client.put("/api/profile/badges/pins", json={"badges": ["first-pr"]}).is_success
    seen = {
        "borders": [key for key, item in earned.items() if item["kind"] == "border"],
        "badges": [key for key, item in earned.items() if item["kind"] == "badge"],
    }
    assert client.post("/api/profile/unlocks/seen", json=seen).status_code == 204
    before = stored(client)
    assert before and all(celebrated for _, celebrated in before.values())

    on(client, behind)
    for path in AWARD_READS:
        assert client.get(path).is_success
    assert unlocks(client) == {}
    # What the account has earned shows as earned on this device too.
    shown = borders(client)["bench-club-3"]
    assert shown["unlocked"] and shown["unlocked_on"] == str(TOMORROW)
    pinned = client.get("/api/profile/badges").json()
    assert pinned["pinned"] == ["first-pr"]
    # It can be worn from here, and edits and other people's visits leave it alone.
    assert wear(client, "bench-club-2").is_success
    assert wear(client, "bench-club-3").is_success
    extra = workout(client, YESTERDAY)
    assert client.delete(f"/api/workouts/{extra['id']}").status_code == 204
    collection = f"/api/sharing/profiles/{client.user['id']}/collection"
    theirs = on(other_client, behind).get(collection).json()
    assert {item["key"] for item in theirs["borders"] if item["unlocked"]} >= {"bench-club-3"}

    assert stored(client) == before
    me = client.get("/api/auth/me").json()
    assert me["profile_border"] == "bench-club-3"
    assert [badge["key"] for badge in me["profile_badges"]] == ["first-pr"]
    # Back on the later day nothing is celebrated a second time.
    assert unlocks(on(client, TOMORROW)) == {}


@pytest.mark.parametrize("behind", [TODAY, None])
def test_deleting_the_training_still_takes_the_award_back(client, behind):
    made = record_morning(client)
    unlocks(client)
    assert wear(client, "bench-club-3").is_success

    on(client, behind)
    path = f"/api/workouts/{made['id']}"
    # The warning before a delete knows about it on the device that is behind, too.
    impact = client.get(f"{path}/border-impact").json()
    assert "bench-club-3" in {item["key"] for item in impact["borders"] if item["worn"]}
    assert client.delete(path).status_code == 204
    assert not borders(client)["bench-club-3"]["unlocked"]
    assert client.get("/api/auth/me").json()["profile_border"] is None
    assert client.get("/api/profile/badges").json()["pinned"] == []
    assert stored(client) == {}


@pytest.mark.parametrize("behind", [TODAY, None])
def test_a_challenge_with_a_tier_reached_on_a_later_day_cannot_be_stopped(client, behind):
    path = "/api/profile/badges/there-and-back/run"

    def run():
        badges = client.get("/api/profile/badges").json()["badges"]
        # Shown with the tier the run is on: the next one, once a tier is reached.
        return next(item["run"] for item in badges if item["run"])

    assert on(client, TODAY).post(path).is_success
    cardio(on(client, TOMORROW), TOMORROW, 20, distance_km=3.1)
    assert run()["tiers_reached"] == 1
    before = stored(client)
    assert before["there-and-back"][0] == TOMORROW

    # The app offers Stop only while no tier is reached.
    on(client, behind)
    assert run()["tiers_reached"] == 1
    refused = client.delete(path)
    assert refused.status_code == 409, refused.text
    assert refused.json()["error"]["code"] == "challenge_tier_reached"
    assert stored(client) == before


@pytest.mark.parametrize("behind", [TODAY, None])
def test_the_delete_warning_covers_older_training_a_later_award_needs(client, behind, monkeypatch):
    monkeypatch.setattr("app.profile_borders.BACKDATES_PER_WEEK", 10_000)
    on(client, TOMORROW)
    made = [workout(client, TOMORROW - timedelta(days=days)) for days in range(6, -1, -1)]
    assert "seven-straight" in unlocks(client)
    assert wear(client, "seven-straight").is_success

    path = f"/api/workouts/{made[3]['id']}"
    impact = on(client, behind).get(f"{path}/border-impact").json()
    assert "seven-straight" in {item["key"] for item in impact["borders"] if item["worn"]}
    # The warning is right: the delete does take it.
    assert client.delete(path).status_code == 204
    assert client.get("/api/auth/me").json()["profile_border"] is None


@pytest.mark.parametrize("behind", [TODAY, None])
def test_an_edit_that_costs_a_later_award_is_asked_about(client, behind, monkeypatch):
    """Editing the later day's workout, or an older one the award needs."""
    monkeypatch.setattr("app.profile_borders.BACKDATES_PER_WEEK", 10_000)
    set_sex(on(client, TOMORROW), "male")
    made = [
        workout(client, TOMORROW - timedelta(days=days), BENCH, None if days else HEAVY)
        for days in range(6, -1, -1)
    ]
    assert {"seven-straight", "bench-club-3"} <= set(borders(client))
    unlocks(client)
    before = stored(client)

    on(client, behind)
    lighter = save(client, made[-1], movements=[lifting(client, BENCH, (30, 5))])
    assert "bench-club-3" in at_stake(lighter)[0]
    moved = save(client, made[3], workout_date=str(TOMORROW - timedelta(days=45)))
    assert "seven-straight" in at_stake(moved)[0]
    assert stored(client) == before
    # Nothing at stake, nothing asked.
    assert save(client, made[-1], notes="Felt good").is_success
    assert stored(client) == before


def test_taking_a_second_look_costs_nothing_until_an_award_would_go(client, monkeypatch):
    from app import profile_badges, profile_borders

    set_sex(client, "male")
    workout(client, YESTERDAY, BENCH, HEAVY)
    looks = []
    for module in (profile_badges, profile_borders):
        monkeypatch.setattr(module, "latest_day", lambda: looks.append(1) or latest_day())
    for path in (*AWARD_READS, "/api/profile/unlocks"):
        assert client.get(path).is_success
    assert wear(client, "bench-club-3").is_success
    assert looks == []


@pytest.mark.parametrize(
    "path",
    ["/api/dashboard", "/api/cardio", "/api/profile/collection", "/api/progress"],
)
def test_no_answer_of_one_day_is_given_for_another(client, path):
    workout(client, TODAY)
    cardio(client, TOMORROW, 40)
    first = on(client, TODAY).get(path)
    etag = {"If-None-Match": first.headers["etag"]}
    assert client.get(path, headers=etag).status_code == 304
    moved = on(client, TOMORROW).get(path, headers=etag)
    assert moved.headers["etag"] != first.headers["etag"]
    fresh = on(client, TOMORROW).get(path)
    assert fresh.headers["etag"] == moved.headers["etag"]
    # "Not changed" is right only for a day whose answer reads the same.
    assert moved.status_code == 200 or (moved.status_code == 304 and fresh.content == first.content)
    # Back again: the first day's own answer, not the later day's from the cache.
    again = on(client, TODAY).get(path)
    assert again.headers["etag"] == first.headers["etag"]
    assert again.content == first.content
