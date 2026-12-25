"""A session from the cardio form is saved as a workout, through the finished-workout queue.

The phone keeps it until the server confirms it, so the same save can arrive more than once. It
must end as one cardio session holding every number the form took, the ones no set has a place
for (watts, METs and climb) included.
"""

from __future__ import annotations

from uuid import uuid4

import pytest
from sqlalchemy import select
from test_active_workouts import PATH, draft, put

from app import tracker
from app.database import SessionLocal
from app.derived_data import FINGERPRINT_KEY, refresh_derived_data
from app.models import CardioSession, ProfileBadgeUnlock, ServerSetting

METRICS = {"average_power_watts": 182, "average_mets": 7.4, "elevation_gain_m": 96.5}
SET = {
    "duration_seconds": 45 * 60,
    "distance_km": 18.25,
    "calories_kcal": 410,
    "average_heart_rate_bpm": 138,
    "speed_kph": 24.3,
    "steps_per_minute": None,
    "incline_percent": 1.2,
    "completed": True,
}


def cardio_exercise(client, position: int = 0) -> dict:
    return [item for item in client.get("/api/exercises").json() if item["kind"] == "cardio"][
        position
    ]


def cardio_save(client, session_id: str | None = None, **changes) -> dict:
    exercise = cardio_exercise(client)
    return {
        "client_session_id": session_id or str(uuid4()),
        "name": f"{exercise['name']} cardio",
        "workout_date": "2026-10-20",
        "category": "cardio",
        "notes": None,
        "duration_minutes": 45,
        "start_time": None,
        "end_time": None,
        "movements": [
            {
                "exercise_id": exercise["id"],
                "notes": "Legs felt heavy",
                "cardio_metrics": METRICS,
                "sets": [SET],
            }
        ],
        **changes,
    }


def sessions(client) -> list[dict]:
    return client.get("/api/cardio").json()["sessions"]


def metrics_of(session: dict) -> dict:
    return {key: session[key] for key in METRICS}


def test_the_save_holds_every_number_the_cardio_route_saved(client):
    exercise = cardio_exercise(client)
    direct = client.post(
        "/api/cardio",
        json={
            "session_date": "2026-10-20",
            "activity_type": exercise["name"],
            "exercise_id": exercise["id"],
            "duration_minutes": 45,
            "calories_kcal": 410,
            "average_heart_rate_bpm": 138,
            "distance_km": 18.25,
            "average_speed_kph": 24.3,
            "incline_percent": 1.2,
            "notes": "Legs felt heavy",
            **METRICS,
        },
    )
    assert direct.status_code == 201, direct.text
    saved = client.post("/api/workouts", json=cardio_save(client))
    assert saved.status_code == 201, saved.text

    both = {item["source_workout_id"]: item for item in sessions(client)}
    assert len(both) == 2
    new, old = both.pop(saved.json()["id"]), next(iter(both.values()))
    assert metrics_of(new) == METRICS
    # Its label is not shown anywhere; a workout edit has always replaced the old one's too.
    own = {"id", "source_workout_id", "created_at", "updated_at", "intensity"}
    assert {key: value for key, value in new.items() if key not in own} == {
        key: value for key, value in old.items() if key not in own
    }

    ids = {"id", "client_session_id", "created_at", "updated_at"}

    def contents(workout: dict) -> dict:
        kept = {key: value for key, value in workout.items() if key not in ids}
        movements = [
            {
                **{key: value for key, value in movement.items() if key != "id"},
                "sets": [
                    {key: value for key, value in item.items() if key != "id"}
                    for item in movement["sets"]
                ],
            }
            for movement in workout["movements"]
        ]
        return {**kept, "movements": movements}

    first = client.get(f"/api/workouts/{old['source_workout_id']}").json()
    second = client.get(f"/api/workouts/{new['source_workout_id']}").json()
    assert contents(first) == contents(second)


def test_the_same_save_twice_is_one_session(client):
    payload = cardio_save(client)
    first = client.post("/api/workouts", json=payload)
    again = client.post("/api/workouts", json=payload)
    assert (first.status_code, again.status_code) == (201, 201)
    assert again.json()["id"] == first.json()["id"]
    assert len(sessions(client)) == 1
    assert metrics_of(sessions(client)[0]) == METRICS


def test_a_repeat_after_a_lost_answer_keeps_what_another_device_changed_since(client):
    payload = cardio_save(client)
    workout = client.post("/api/workouts", json=payload).json()
    # The phone never heard the answer. Meanwhile another device changes the session.
    edit = {key: value for key, value in payload.items() if key != "client_session_id"}
    edit["duration_minutes"] = 50
    edit["movements"] = [{**payload["movements"][0], "sets": [{**SET, "calories_kcal": 999}]}]
    edited = client.put(f"/api/workouts/{workout['id']}", json=edit)
    assert edited.status_code == 200, edited.text
    path = f"/api/cardio/{sessions(client)[0]['id']}/metrics"
    changed = client.patch(path, json={**METRICS, "average_power_watts": 201})
    assert changed.status_code == 200, changed.text
    before = sessions(client)

    again = client.post("/api/workouts", json=payload)
    assert again.status_code == 201
    assert again.json()["id"] == workout["id"]
    assert again.json()["duration_minutes"] == 50
    assert sessions(client) == before
    assert before[0]["average_power_watts"] == 201


def test_logging_cardio_leaves_a_live_workout_alone(client):
    put(client, draft())
    live = client.get(PATH).json()
    assert live["draft"]
    payload = cardio_save(client)
    for _ in range(2):
        assert client.post("/api/workouts", json=payload).status_code == 201
        now = client.get(PATH).json()
        assert (now["revision"], now["draft"]) == (live["revision"], live["draft"])


def test_a_reviewed_save_that_repeats_is_not_a_conflict(client):
    """A refused session reopens as a live draft, so its save is compared with the stored copy."""
    value = draft()
    put(client, value)
    payload = cardio_save(client, value["clientSessionId"], active_workout_revision=1)
    first = client.post("/api/workouts", json=payload)
    assert first.status_code == 201, first.text
    again = client.post("/api/workouts", json=payload)
    assert again.status_code == 201, again.text
    assert again.json()["id"] == first.json()["id"]
    assert len(sessions(client)) == 1
    # Other numbers are still another version of the workout, kept on its device for review.
    payload["movements"][0]["sets"][0] = {**SET, "calories_kcal": 90}
    assert client.post("/api/workouts", json=payload).status_code == 409


def test_a_session_reopened_for_review_keeps_its_metrics_in_the_shared_draft(client):
    value = draft()
    value["movements"] = [{**value["movements"][0], "cardioMetrics": METRICS}]
    put(client, value)
    assert client.get(PATH).json()["draft"]["movements"][0]["cardioMetrics"] == METRICS


@pytest.mark.parametrize("sent", [{}, {"cardio_metrics": None}, {"cardio_metrics": {}}])
def test_an_edit_keeps_the_saved_watts_mets_and_climb(client, sent):
    payload = cardio_save(client)
    workout = client.post("/api/workouts", json=payload).json()
    movement = {
        key: value for key, value in payload["movements"][0].items() if key != "cardio_metrics"
    }
    edit = {
        **payload,
        "duration_minutes": 50,
        "movements": [{**movement, **sent, "sets": [{**SET, "duration_seconds": 3000}]}],
    }
    for headers in ({}, {"X-Relay-Version": "1.4.2"}, {"X-Relay-Version": "1.5.0"}):
        assert (
            client.put(f"/api/workouts/{workout['id']}", json=edit, headers=headers).status_code
            == 200
        )
        assert len(sessions(client)) == 1
        assert sessions(client)[0]["duration_minutes"] == 50
        assert metrics_of(sessions(client)[0]) == METRICS


def test_releases_that_do_not_know_the_field_save_as_before(client):
    payload = cardio_save(client)
    del payload["movements"][0]["cardio_metrics"]
    saved = client.post("/api/workouts", json=payload, headers={"X-Relay-Version": "1.4.2"})
    assert saved.status_code == 201
    assert metrics_of(sessions(client)[0]) == dict.fromkeys(METRICS)


def test_metrics_outside_their_limits_are_refused(client):
    for metric, value in (
        ("average_power_watts", 0),
        ("average_mets", 51),
        ("elevation_gain_m", -1),
    ):
        payload = cardio_save(client)
        payload["movements"][0]["cardio_metrics"] = {metric: value}
        assert client.post("/api/workouts", json=payload).status_code == 422
    assert sessions(client) == []


def test_a_removed_cardio_type_does_not_refuse_the_form(client):
    assert client.patch("/api/workout-types/cardio", json={"archived": True}).status_code == 200
    saved = client.post("/api/workouts", json=cardio_save(client))
    assert saved.status_code == 201, saved.text
    assert saved.json()["category"] == "cardio"
    # A workout logged live chooses its type, so the removed one is still refused there.
    live = cardio_save(client)
    del live["movements"][0]["cardio_metrics"]
    assert client.post("/api/workouts", json=live).status_code == 422


def test_the_cardio_limit_still_holds_but_never_for_a_repeat(other_client, monkeypatch):
    limits = tracker.load_account_limits

    def one_session(db, settings):
        return limits(db, settings).model_copy(update={"cardio_sessions_per_account": 1})

    monkeypatch.setattr(tracker, "load_account_limits", one_session)
    payload = cardio_save(other_client)
    assert other_client.post("/api/workouts", json=payload).status_code == 201
    refused = other_client.post("/api/workouts", json=cardio_save(other_client))
    assert 400 <= refused.status_code < 500
    assert "cardio session" in refused.json()["error"]["message"]
    # The first answer was lost, but the session was saved: confirmed, not refused.
    assert other_client.post("/api/workouts", json=payload).status_code == 201
    assert len(sessions(other_client)) == 1


def test_a_note_as_long_as_the_form_allows_is_saved(client):
    save = cardio_save(client)
    save["movements"][0]["notes"] = "n" * 2000
    assert client.post("/api/workouts", json=save).status_code == 201
    assert sessions(client)[0]["notes"] == "n" * 2000

    # Only the form's own session: an ordinary exercise keeps its limit.
    for change in ({"cardio_metrics": None}, {"notes": "n" * 2001}):
        other = cardio_save(client)
        other["movements"][0] |= {"notes": "n" * 1001} | change
        assert client.post("/api/workouts", json=other).status_code == 422
    two = cardio_save(client)
    two["movements"] = [{**two["movements"][0], "notes": "n" * 1001}, two["movements"][0]]
    assert client.post("/api/workouts", json=two).status_code == 422


def start_a_new_release() -> None:
    """A server start with other code works every mirrored cardio session out again."""
    with SessionLocal() as db:
        db.delete(db.get(ServerSetting, FINGERPRINT_KEY))
        db.commit()
        assert refresh_derived_data(db)


def test_a_release_and_an_edit_keep_an_earned_distance_badge_with_its_pin_and_date(client):
    """21.0975 km, the official half marathon, has always counted as the 21.1 km the badge asks."""
    run = next(item for item in client.get("/api/exercises").json() if item["name"] == "Running")
    logged = {"distance_km": 21.0975, "average_speed_kph": 10.55, "incline_percent": 2.36}
    direct = client.post(
        "/api/cardio",
        json={
            "session_date": "2026-03-10",
            "activity_type": run["name"],
            "exercise_id": run["id"],
            "duration_minutes": 120,
            **logged,
        },
    )
    assert direct.status_code == 201, direct.text
    # As releases before this one stored it: rounded each time it was worked out.
    kept = {"distance_km": 21.1, "average_speed_kph": 10.6, "incline_percent": 2.4}
    with SessionLocal() as db:
        session = db.scalar(select(CardioSession))
        for key, value in kept.items():
            setattr(session, key, value)
        db.commit()

    def badge() -> dict:
        badges = client.get("/api/profile/badges").json()["badges"]
        item = next(item for item in badges if item["key"] == "first-half")
        with SessionLocal() as db:
            unlock = db.scalar(
                select(ProfileBadgeUnlock).where(ProfileBadgeUnlock.badge_key == "first-half")
            )
            assert unlock is not None
            return {**item, "stored": (unlock.earned_on, unlock.created_at)}

    def climbed() -> float:
        with SessionLocal() as db:
            return db.scalar(select(CardioSession)).effective_elevation_gain_m

    assert client.put("/api/profile/badges/pins", json={"badges": ["first-half"]}).is_success
    before, climb = badge(), climbed()
    assert (before["earned_on"], before["pinned"]) == ("2026-03-10", True)

    start_a_new_release()
    assert (badge(), climbed()) == (before, climb)
    assert {key: sessions(client)[0][key] for key in kept} == kept

    workout = client.get(f"/api/workouts/{sessions(client)[0]['source_workout_id']}").json()
    movement = workout["movements"][0]
    assert movement["sets"][0]["distance_km"] == 21.0975
    edit = {
        **{key: workout[key] for key in ("name", "workout_date", "category", "duration_minutes")},
        "notes": "A note added later",
        "movements": [
            {
                "exercise_id": run["id"],
                "notes": None,
                "sets": [{key: movement["sets"][0].get(key) for key in SET}],
            }
        ],
    }
    saved = client.put(f"/api/workouts/{workout['id']}", json=edit)
    assert saved.status_code == 200, saved.text
    assert (badge(), climbed()) == (before, climb)
    assert {key: sessions(client)[0][key] for key in kept} == kept


def test_a_half_marathon_from_the_form_earns_its_badge_and_keeps_it(client):
    run = next(item for item in client.get("/api/exercises").json() if item["name"] == "Running")
    save = cardio_save(client)
    save["movements"][0] |= {
        "exercise_id": run["id"],
        "sets": [{**SET, "distance_km": 21.0975, "duration_seconds": 7200}],
    }
    assert client.post("/api/workouts", json=save).status_code == 201

    def earned_on() -> str | None:
        badges = client.get("/api/profile/badges").json()["badges"]
        return next(item["earned_on"] for item in badges if item["key"] == "first-half")

    assert earned_on() == "2026-10-20"
    start_a_new_release()
    assert earned_on() == "2026-10-20"
