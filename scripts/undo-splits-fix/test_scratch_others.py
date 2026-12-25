"""Other writers against an undo: what does the member get, and is anything left broken?"""
import pytest
from fastapi.testclient import TestClient
from test_exercise_goes_during_save import imported, meanwhile, second_device  # noqa
from test_import_mapping_undo import exercise, undo, use_in_live_workout
from test_tracker import workout_payload, upload_machine_photo
from sqlalchemy import text
from app import tracker, active_workouts
from app.database import SessionLocal

CASES = {
 "workout": ("assign_workout_type", lambda c, e: c.post("/api/workouts", json=workout_payload(e))),
 "favourite": ("bump_workout_cache_revision", lambda c, e: c.patch(f"/api/exercises/{e}/favorite", json={"is_favorite": True})),
 "rename": ("bump_workout_cache_revision", lambda c, e: c.patch(f"/api/exercises/{e}", json={"name": "Mine now"})),
 "partial": ("bump_workout_cache_revision", lambda c, e: c.patch(f"/api/exercises/{e}/partial-sets", json={"partial_sets_enabled": False})),
}
@pytest.mark.parametrize("case", CASES)
def test_other(client, second_device, imported, meanwhile, case):
    function, send = CASES[case]
    e = exercise(client, "Hammer thing")["id"]
    quiet = TestClient(client.app, raise_server_exceptions=False); quiet.cookies = client.cookies
    sent = meanwhile(tracker, function, lambda: undo(second_device, imported))
    r = send(quiet, e)
    u = sent[0].result()
    left = [x["name"] for x in client.get("/api/exercises").json() if x["is_custom"]]
    with SessionLocal() as db: fk = db.execute(text("PRAGMA foreign_key_check")).all()
    print("\nRESULT", case, r.status_code, r.text[:90], "| undo", u.status_code, "| left", left, "| home", client.get("/api/dashboard").status_code, "| broken references", len(fk))
def test_live_after_undo(client, imported):
    e = exercise(client, "Hammer thing")["id"]
    assert undo(client, imported).status_code == 200
    use_in_live_workout(client, e)
    r = client.post("/api/workouts", json=workout_payload(e))
    print("\nRESULT live draft after undo accepted:", client.get("/api/active-workout").json()["draft"]["movements"][0]["exerciseId"] == e, "| finish", r.status_code, r.text[:120])
