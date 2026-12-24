from uuid import uuid4
from test_active_workout_unanswered_saves import PATH, movement, workout
from test_workout_save_sessions import payload_for


def test_finish_without_revision(client):
    session = str(uuid4())
    first = workout(movement("squat", 8), clientSessionId=session)
    put = lambda d, b, r: client.put(PATH, json={"draft": d, "base": b, "revision": r}).json()
    put(first, None, 0)  # arrives, answer lost
    more = {**first, "movements": [movement("squat", 8, 9)]}
    assert not put(more, first, 1)["conflict"]  # another device logs a set
    body = {**payload_for(client), "client_session_id": session, "active_workout_session_id": session}
    answer = client.post("/api/workouts", json=body)
    print("RESULT", answer.status_code, client.get(PATH).json())
