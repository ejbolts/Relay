"""A finished workout never stays live: its draft ends with the save, however the save arrives.

On a patchy link a phone can finish a workout before the server ever acknowledged its draft
(so the save carries no ``active_workout_revision``), or a draft save can race the finish.
Either way the server must not keep the finished workout as the live one, which every device
would then reopen as still in progress. Another session's draft is never touched.
"""

from __future__ import annotations

from datetime import date
from uuid import uuid4

from test_active_workouts import PATH, draft, put
from test_workout_save_sessions import payload_for

import app.active_workouts as active_workouts
from app.database import SessionLocal
from app.models import ActiveWorkoutSync, TrainingWorkout, WorkoutCategory


def save_without_revision(client, session_id: str) -> dict:
    response = client.post("/api/workouts", json=payload_for(client, session_id))
    assert response.status_code == 201, response.text
    return response.json()


def test_a_save_without_a_revision_ends_the_draft_of_its_own_session(client):
    value = draft()
    put(client, value)
    save_without_revision(client, value["clientSessionId"])
    assert client.get(PATH).json() == {"revision": 2, "draft": None}
    # The finishing app's own clean-up afterwards (an older release sends one) is not a conflict.
    cleared = put(client, None, value, 1)
    assert cleared == {"revision": 2, "draft": None, "conflict": False}
    # A late copy of the finished workout's draft cannot bring it back.
    assert put(client, value, value, 1)["conflict"]
    assert put(client, {**value, "notes": "late"}, None, 2)["conflict"]
    assert client.get(PATH).json()["draft"] is None


def test_a_save_never_ends_another_sessions_live_workout(client):
    # A second device started a new workout; this one saves the session it finished offline.
    started_elsewhere = draft()
    put(client, started_elsewhere)
    save_without_revision(client, str(uuid4()))
    assert client.get(PATH).json() == {"revision": 1, "draft": started_elsewhere}
    # With a revision too: the other session's draft is refused, not consumed.
    stale = {**payload_for(client, str(uuid4())), "active_workout_revision": 1}
    assert client.post("/api/workouts", json=stale).status_code == 409
    assert client.get(PATH).json() == {"revision": 1, "draft": started_elsewhere}


def test_a_resumed_save_without_a_revision_ends_its_sessions_draft(client):
    original = payload_for(client)
    saved = client.post("/api/workouts", json=original).json()
    value = {**draft(), "resumingWorkoutId": saved["id"]}
    put(client, value)
    resumed = {
        **original,
        "notes": "Extra sets",
        "active_workout_session_id": value["clientSessionId"],
        "base_revision": saved["revision"],
    }
    response = client.put(f"/api/workouts/{saved['id']}", json=resumed)
    assert response.status_code == 200, response.text
    assert client.get(PATH).json() == {"revision": 2, "draft": None}
    # A late copy of the resumed draft is refused by the ended session.
    assert put(client, value, None, 2)["conflict"]


def test_a_draft_save_that_loses_the_race_with_the_finish_is_refused(client, monkeypatch):
    """The draft save checks for a saved session, then the finish commits, then it writes."""
    value = draft()
    real = active_workouts.session_saved
    calls = []

    def finish_lands_after_the_first_check(db, user_id, session):
        result = real(db, user_id, session)
        calls.append(result)
        if len(calls) == 1:
            with SessionLocal() as other:
                other.add(
                    TrainingWorkout(
                        user_id=user_id,
                        client_session_id=session,
                        name="Finished elsewhere",
                        workout_date=date.today(),
                        category=WorkoutCategory.UPPER,
                    )
                )
                other.commit()
        return result

    monkeypatch.setattr(active_workouts, "session_saved", finish_lands_after_the_first_check)
    result = client.put(PATH, json={"draft": value, "base": None, "revision": 0})
    assert result.status_code == 200, result.text
    assert result.json()["conflict"]
    assert calls == [False, True]
    monkeypatch.undo()
    assert client.get(PATH).json()["draft"] is None


def test_reading_ends_a_finished_workout_left_live_by_an_older_app(client):
    value = draft()
    put(client, value)
    other_session = draft()
    # How an older server left it: the workout saved, its draft still live.
    user_id = client.user["id"]
    with SessionLocal() as db:
        db.add(
            TrainingWorkout(
                user_id=user_id,
                client_session_id=value["clientSessionId"],
                name="Saved",
                workout_date=date.today(),
                category=WorkoutCategory.UPPER,
            )
        )
        db.commit()
    with client.websocket_connect("/api/presence/ws") as socket:
        assert client.get(PATH).json() == {"revision": 2, "draft": None}
        assert socket.receive_json() == {"type": "active_workout"}
    with SessionLocal() as db:
        assert db.get(ActiveWorkoutSync, user_id).session_id == value["clientSessionId"]
    # A new workout's draft reads as it is.
    put(client, other_session, None, 2)
    assert client.get(PATH).json() == {"revision": 3, "draft": other_session}
