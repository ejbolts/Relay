"""An edit that would take away a border or badge is refused once, with the list, when the app
asks for that."""

from __future__ import annotations

import json
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, text
from test_auth import named
from test_border_impact import START, week
from test_one_moment_reads import other_device  # noqa: F401
from test_profile_badges import listing
from test_profile_borders import BENCH, SQUAT, borders, set_sex, wear, weigh_in, workout

from app import border_impact, profile_badges, profile_borders, tracker
from app.database import SessionLocal, engine
from app.models import BodyMeasurement


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


def payload(saved: dict, **changes) -> dict:
    """What the editor sends for a saved workout, with some of it changed."""
    return {
        **{
            key: saved[key]
            for key in (
                "name",
                "workout_date",
                "category",
                "workout_type_id",
                "notes",
                "duration_minutes",
                "start_time",
                "end_time",
            )
        },
        "base_revision": saved["revision"],
        "movements": [
            {
                "exercise_id": movement["exercise"]["id"],
                "notes": movement["notes"],
                "sets": [
                    {key: item[key] for key in item if key not in ("id", "order_index")}
                    for item in movement["sets"]
                ],
            }
            for movement in saved["movements"]
        ],
        **changes,
    }


def lifting(test_client: TestClient, exercise: str, *sets: tuple[float, int]) -> dict:
    return {
        "exercise_id": named(test_client, exercise)["id"],
        "sets": [{"weight_kg": kg, "reps": reps} for kg, reps in sets],
    }


def save(test_client: TestClient, saved: dict, *, check: bool = True, **changes):
    return test_client.put(
        f"/api/workouts/{saved['id']}",
        params={"check_awards": "true"} if check else None,
        json=payload(saved, **changes),
    )


def at_stake(response) -> tuple[list[str], list[str]]:
    assert response.status_code == 409, response.text
    error = response.json()["error"]
    assert error["code"] == "awards_at_stake"
    return tuple([item["key"] for item in error["awards"][kind]] for kind in ("borders", "badges"))


def everything_stored() -> str:
    """Every row of every table, to compare before and after a refused save."""
    with engine.connect() as connection:
        tables = connection.scalars(
            text("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        ).all()
        rows = {
            table: sorted(
                json.dumps(list(row), default=str)
                for row in connection.execute(text(f'SELECT * FROM "{table}"'))
            )
            for table in tables
        }
    # Reading a page can note when the session was last used.
    rows.pop("user_sessions", None)
    return json.dumps(rows)


def test_correcting_a_lift_asks_first_and_changes_nothing(client):
    set_sex(client, "male")
    workout(client, START, BENCH, [{"weight_kg": 90, "reps": 5}])
    typo = workout(client, START + timedelta(days=2), BENCH, [{"weight_kg": 145, "reps": 3}])
    held = {key for key, border in borders(client).items() if border["unlocked"]}
    assert {"bench-club-3", "bench-club-4"} <= held
    assert wear(client, "bench-club-4").status_code == 200
    listing(client)
    fixed = [lifting(client, BENCH, (90, 3))]

    opened = client.get(f"/api/workouts/{typo['id']}").json()
    before = everything_stored()
    refused = save(client, typo, movements=fixed)
    lost, _ = at_stake(refused)
    assert {"bench-club-3", "bench-club-4"} <= set(lost)
    worn = [item["key"] for item in refused.json()["error"]["awards"]["borders"] if item["worn"]]
    assert worn == ["bench-club-4"]
    assert everything_stored() == before
    assert client.get(f"/api/workouts/{typo['id']}").json() == opened

    # Saved without the question, exactly what it listed is gone.
    assert save(client, typo, check=False, movements=fixed).status_code == 200
    after = borders(client)
    assert {key for key in held if not after.get(key, {}).get("unlocked")} == set(lost)
    assert client.get("/api/profile/borders").json()["selected"] is None


def test_a_pinned_badge_is_asked_about_too(client):
    run = {
        "exercise_id": named(client, "Running")["id"],
        "sets": [{"duration_seconds": 1800, "distance_km": 5.2}],
    }
    saved = workout(client, START, movements=[run])
    assert listing(client)["first-5k"]["earned_on"]
    assert client.put("/api/profile/badges/pins", json={"badges": ["first-5k"]}).status_code == 200
    shorter = [{**run, "sets": [{"duration_seconds": 1800, "distance_km": 3.2}]}]

    refused = save(client, saved, movements=shorter)
    _, badges = at_stake(refused)
    assert badges == ["first-5k"]
    assert refused.json()["error"]["awards"]["badges"][0]["pinned"]
    assert listing(client)["first-5k"]["earned_on"]

    assert save(client, saved, check=False, movements=shorter).status_code == 200
    assert not listing(client)["first-5k"]["earned_on"]


def test_an_edit_that_costs_nothing_is_saved(client):
    set_sex(client, "male")
    saved = workout(client, START, BENCH, [{"weight_kg": 145, "reps": 3}])
    borders(client)
    listing(client)

    # Another type, a note, one more set, and lighter without reaching below a standard held.
    for changes in (
        {"category": "lower", "workout_type_id": None},
        {"notes": "Paused reps"},
        {"movements": [lifting(client, BENCH, (145, 3), (100, 8))]},
        {"movements": [lifting(client, BENCH, (144, 3))]},
    ):
        response = save(client, saved, **changes)
        assert response.status_code == 200, response.text
        saved = response.json()
    assert saved["movements"][0]["sets"][0]["weight_kg"] == 144


def test_a_day_an_exercise_or_a_set_taken_away_asks(client):
    set_sex(client, "male")
    week(client, 6)
    saved = workout(
        client,
        START + timedelta(days=6),
        movements=[lifting(client, BENCH, (100, 5), (145, 2)), lifting(client, SQUAT, (100, 5))],
    )
    assert borders(client)["seven-straight"]["unlocked"]
    bench, squat = payload(saved)["movements"]

    moved, _ = at_stake(save(client, saved, workout_date=str(START + timedelta(days=5))))
    assert "seven-straight" in moved
    removed, _ = at_stake(save(client, saved, movements=[bench]))
    assert "squat-club-1" in removed
    fewer, _ = at_stake(
        save(client, saved, movements=[{**bench, "sets": bench["sets"][:1]}, squat])
    )
    assert "bench-club-4" in fewer
    # Moved past today, it counts for nothing yet.
    later, _ = at_stake(save(client, saved, workout_date=str(date.today() + timedelta(days=3))))
    assert {"seven-straight", "bench-club-4", "squat-club-1"} <= set(later)


def test_an_older_app_that_does_not_ask_saves_as_before(client):
    set_sex(client, "male")
    saved = workout(client, START, BENCH, [{"weight_kg": 145, "reps": 3}])
    assert borders(client)["bench-club-4"]["unlocked"]
    older = payload(saved, movements=[lifting(client, BENCH, (90, 3))])
    del older["base_revision"]

    response = client.put(f"/api/workouts/{saved['id']}", json=older)
    assert response.status_code == 200, response.text
    assert not borders(client)["bench-club-4"]["unlocked"]


def test_a_change_on_another_device_is_asked_about_before_the_awards(client):
    set_sex(client, "male")
    opened = workout(client, START, BENCH, [{"weight_kg": 145, "reps": 3}])
    borders(client)
    elsewhere = save(client, opened, notes="From the tablet").json()
    fixed = [lifting(client, BENCH, (90, 3))]

    stale = save(client, opened, movements=fixed)
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "workout_conflict"
    assert at_stake(save(client, elsewhere, movements=fixed))
    # The question changed nothing, so the answer still fits the revision it was asked about.
    assert save(client, elsewhere, check=False, movements=fixed).status_code == 200


def test_an_award_that_ended_earlier_is_not_blamed_on_the_edit(client):
    set_sex(client, "male")
    weigh_in(client, START, 100)
    saved = workout(client, START, BENCH, [{"weight_kg": 100, "reps": 5}])
    assert listing(client)["bodyweight-bar"]["earned_on"]
    # Its weigh-in goes, and nothing has read the badges since.
    with SessionLocal() as db:
        db.query(BodyMeasurement).delete()
        db.commit()

    response = save(client, saved, movements=[lifting(client, BENCH, (100, 4))])
    assert response.status_code == 200, response.text
    assert response.json()["movements"][0]["sets"][0]["reps"] == 4
    assert response.json()["revision"] == saved["revision"] + 1
    assert not listing(client)["bodyweight-bar"]["earned_on"]


def test_the_check_reads_the_history_once_even_with_a_border_worn(client, monkeypatch):
    set_sex(client, "male")
    saved = workout(client, START, BENCH, [{"weight_kg": 145, "reps": 3}])
    borders(client)
    assert wear(client, "bench-club-1").status_code == 200
    reads = []
    real = profile_borders.load_border_history

    def counted(*args, **kwargs):
        reads.append(args)
        return real(*args, **kwargs)

    for module in (tracker, profile_badges, border_impact):
        monkeypatch.setattr(module, "load_border_history", counted)

    assert save(client, saved, movements=[lifting(client, BENCH, (144, 3))]).status_code == 200
    assert len(reads) == 1


def during_the_second_look(monkeypatch, save_elsewhere, *, before_query: str) -> None:
    """Another device's save lands once the edit is undone, just before a query of that look."""
    real = tracker.edit_impact

    def looked_at(*args):
        landed = []

        def before(_conn, _cursor, statement, _parameters, _context, _executemany) -> None:
            if not landed and before_query in statement:
                landed.append(True)
                save_elsewhere()

        event.listen(engine, "before_cursor_execute", before)
        try:
            return real(*args)
        finally:
            event.remove(engine, "before_cursor_execute", before)
            assert landed

    monkeypatch.setattr(tracker, "edit_impact", looked_at)


def test_the_list_is_whole_when_another_device_saves_meanwhile(client, other_device, monkeypatch):  # noqa: F811
    set_sex(client, "male")
    weigh_in(client, START, 80)
    typo = workout(client, START, BENCH, [{"weight_kg": 90, "reps": 3}])
    rest = [lifting(client, SQUAT, (150, 3)), lifting(client, "Deadlift", (170, 3))]
    other = workout(client, START, movements=rest)
    assert borders(client)["pound-for-pound-2"]["unlocked"]

    def log_again() -> None:
        assert other_device.delete(f"/api/workouts/{other['id']}").status_code == 204
        workout(other_device, START, movements=rest)

    # Between the day's workouts and their sets.
    during_the_second_look(monkeypatch, log_again, before_query="workout_sets")
    lost, _ = at_stake(save(client, typo, movements=[lifting(client, BENCH, (70, 3))]))
    assert "pound-for-pound-2" in lost


def test_a_workout_deleted_elsewhere_meanwhile_is_not_found(client, other_device, monkeypatch):  # noqa: F811
    set_sex(client, "male")
    typo = workout(client, START, BENCH, [{"weight_kg": 145, "reps": 3}])
    assert borders(client)["bench-club-4"]["unlocked"]

    def delete() -> None:
        assert other_device.delete(f"/api/workouts/{typo['id']}").status_code == 204

    during_the_second_look(monkeypatch, delete, before_query="FROM users")
    response = save(client, typo, movements=[lifting(client, BENCH, (90, 3))])
    assert response.status_code == 404, response.text


def test_more_in_an_earlier_session_can_take_a_later_record(client):
    set_sex(client, "male")
    workout(client, START - timedelta(days=130), SQUAT, [{"weight_kg": 100, "reps": 5}])
    middle = workout(client, START - timedelta(days=60), SQUAT, [{"weight_kg": 95, "reps": 5}])
    workout(client, START, SQUAT, [{"weight_kg": 105, "reps": 5}])
    assert borders(client)["old-rival"]["unlocked"]
    lost, _ = at_stake(save(client, middle, movements=[lifting(client, SQUAT, (110, 5))]))
    assert "old-rival" in lost


def test_another_accounts_workout_is_not_found(client, other_client):
    saved = workout(client, START, BENCH, [{"weight_kg": 145, "reps": 3}])
    response = other_client.put(
        f"/api/workouts/{saved['id']}", params={"check_awards": "true"}, json=payload(saved)
    )
    assert response.status_code == 404
