"""Deterministic interleavings: another device's request lands while this one is between its first read and its first write."""
import os, sys, tempfile, threading
from collections import Counter
root = sys.argv[1]; data = tempfile.mkdtemp(prefix="rev-race-")
for k in list(os.environ):
    if k.startswith("GYM_"): del os.environ[k]
os.environ.update(GYM_DATA_DIR=data, GYM_DATABASE_PATH=data + "/t.db", GYM_SEED_SAMPLE_DATA="false", GYM_YOUTUBE_MOCK_MODE="true", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=data + "/v.pem")
sys.path.insert(0, root + "/backend"); sys.dont_write_bytecode = True; os.chdir(data)
import logging; logging.disable(logging.CRITICAL)
from fastapi.testclient import TestClient
from sqlalchemy import select
import app.tracker as tracker
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.main import create_app
from app.models import PersonalRecord, User, ProfileSharing
from app.accounts import seed_new_account
from app.auth import create_user_session
from app.training_metrics import rebuild_personal_records
Base.metadata.create_all(engine)
COLS = (PersonalRecord.exercise_id, PersonalRecord.workout_id, PersonalRecord.achieved_date, PersonalRecord.record_type, PersonalRecord.value, PersonalRecord.unit)
def account(client, name):
    with SessionLocal() as db:
        u = User(username=name, display_name=name, password_hash="x", is_admin=True); db.add(u); db.flush(); db.add(ProfileSharing(user_id=u.id, visibility="public")); tracker.bump_workout_cache_revision(db, u.id); db.commit()
        seed_new_account(db, get_settings(), u); tok = create_user_session(db, u, get_settings(), "t"); db.commit(); uid = u.id
    client.cookies.set(get_settings().session_cookie, tok); return uid
def check(uid):
    with SessionLocal() as db:
        q = select(*COLS).where(PersonalRecord.user_id == uid); a = Counter(map(tuple, db.execute(q))); rebuild_personal_records(db, uid); b = Counter(map(tuple, db.execute(q))); db.rollback()
    return a, b
def report(name, uid, *rs):
    a, b = check(uid); print(f"{name}: {'same' if a == b else 'STALE'}; statuses {[r.status_code for r in rs]}; extra {[ (str(k[3].value), k[4]) for k in (a-b)]} missing {[(str(k[3].value), k[4]) for k in (b-a)]}")
def cardio(c, eid, day, km, minutes=30): 
    r = c.post("/api/cardio", json={"session_date": day, "activity_type": "x", "exercise_id": eid, "duration_minutes": minutes, "distance_km": km}); assert r.status_code == 201, r.text; return r.json()
class Between:
    """Run `other` once, the first time tracker.<name> is entered/left."""
    def __init__(s, name, other, after=True): s.name, s.other, s.after = name, other, after
    def __enter__(s):
        s.real = getattr(tracker, s.name); done = []
        def run():
            if not done:
                done.append(1); t = threading.Thread(target=lambda: setattr(s, "result", s.other())); t.start(); t.join(20)
        def f(*a, **k):
            if not s.after: run()
            v = s.real(*a, **k)
            if s.after: run()
            return v
        setattr(tracker, s.name, f); return s
    def __exit__(s, *e): setattr(tracker, s.name, s.real)
with TestClient(create_app(), raise_server_exceptions=False) as c, TestClient(create_app(), raise_server_exceptions=False) as d:
    # 1. metrics of a session of a custom cardio exercise, while the other device merges that exercise into Running
    uid = account(c, "one"); d.cookies = c.cookies
    ex = {e["name"]: e["id"] for e in c.get("/api/exercises").json()}
    own = c.post("/api/exercises", json={"name": "My jog", "category": "cardio", "kind": "cardio", "muscle_group": "Cardio", "equipment": next(e["equipment"] for e in c.get("/api/exercises").json() if e["name"] == "Running")}).json()["id"]
    cardio(c, ex["Running"], "2026-01-01", 5); cardio(c, ex["Running"], "2026-01-10", 6); s = cardio(c, own, "2026-01-05", 5)
    with Between("load_workout", lambda: d.post(f"/api/exercises/{own}/merge", json={"target_exercise_id": ex["Running"]})) as b:
        r = c.patch(f"/api/cardio/{s['id']}/metrics", json={"distance_km": 9})
    report("metrics while the exercise is merged", uid, r, b.result)
    # 2. cardio save while the other device merges the exercise
    uid = account(c, "two"); d.cookies = c.cookies
    ex = {e["name"]: e["id"] for e in c.get("/api/exercises").json()}
    own = c.post("/api/exercises", json={"name": "My jog", "category": "cardio", "kind": "cardio", "muscle_group": "Cardio", "equipment": next(e["equipment"] for e in c.get("/api/exercises").json() if e["name"] == "Running")}).json()["id"]
    cardio(c, ex["Running"], "2026-01-01", 5); cardio(c, own, "2026-01-05", 5)
    body = {"session_date": "2026-01-09", "activity_type": "x", "exercise_id": own, "duration_minutes": 30, "distance_km": 9}
    with Between("resolve_exercise_id", lambda: d.post(f"/api/exercises/{own}/merge", json={"target_exercise_id": ex["Running"]})) as b: r = c.post("/api/cardio", json=body)
    report("cardio save while the exercise is merged", uid, r, b.result)
    # 3. cardio save while the other switches the unit, and metrics while the other edits the workout
    uid = account(c, "three"); d.cookies = c.cookies
    ex = {e["name"]: e["id"] for e in c.get("/api/exercises").json()}
    def lift(cl, day, kg): return cl.post("/api/workouts", json={"name": "L", "workout_date": day, "category": "push", "movements": [{"exercise_id": ex["Barbell Bench Press"], "sets": [{"weight_kg": kg, "reps": 5}]}]})
    lift(c, "2026-01-01", 60); lift(c, "2026-01-02", 70); cardio(c, ex["Running"], "2026-01-01", 5); s = cardio(c, ex["Running"], "2026-01-02", 6)
    with Between("resolve_exercise_id", lambda: d.put("/api/training-preferences", json={"preferred_weight_unit": "lb", "week_start": "monday", "zone2_goal_minutes": 150})) as b: r = c.post("/api/cardio", json=body | {"exercise_id": ex["Running"]})
    report("cardio save while the unit switches", uid, r, b.result)
    with Between("resolve_exercise_id", lambda: lift(d, "2026-01-03", 80)) as b: r = c.post("/api/cardio", json=body | {"exercise_id": ex["Running"], "distance_km": 11})
    report("cardio save while a lift is saved", uid, r, b.result)
    w = c.get("/api/workouts").json(); wid = next(x["id"] for x in w if x["workout_date"] == "2026-01-02" and x["movements"][0]["exercise"]["id"] == ex["Running"])
    put = {"name": "x", "workout_date": "2026-01-02", "category": "cardio", "movements": [{"exercise_id": ex["Rowing"], "sets": [{"duration_seconds": 1800, "distance_km": 6}]}]}
    with Between("load_workout", lambda: d.put(f"/api/workouts/{wid}", json=put)) as b: r = c.patch(f"/api/cardio/{s['id']}/metrics", json={"distance_km": 9})
    report("metrics while the workout moves to another exercise", uid, r, b.result)
import shutil; shutil.rmtree(data, ignore_errors=True)
