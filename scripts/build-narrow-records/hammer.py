"""Two devices, real server. python hammer.py <checkout> <port> <rounds> [merge]"""
import os, sys, tempfile, threading, subprocess, time, random, json, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
root, port, rounds, merge = sys.argv[1], sys.argv[2], int(sys.argv[3]), "merge" in sys.argv
data = tempfile.mkdtemp(prefix="rev-ham-")
for k in list(os.environ):
    if k.startswith("GYM_"): del os.environ[k]
os.environ.update(GYM_DATA_DIR=data, GYM_DATABASE_PATH=data + "/t.db", GYM_SEED_SAMPLE_DATA="false", GYM_YOUTUBE_MOCK_MODE="true", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=data + "/v.pem", PYTHONDONTWRITEBYTECODE="1", PYTHONPATH=root + "/backend")
sys.path.insert(0, root + "/backend"); sys.dont_write_bytecode = True
subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=root, check=True, capture_output=True)
import logging; logging.disable(logging.CRITICAL)
import httpx
from sqlalchemy import select
from app.config import get_settings
from app.database import SessionLocal
from app.models import PersonalRecord, User, ProfileSharing
from app.accounts import seed_new_account
from app.auth import create_user_session
from app.tracker import bump_workout_cache_revision
from app.training_metrics import rebuild_personal_records
with SessionLocal() as db:
    u = User(username="sample-x", display_name="x", password_hash="x", is_admin=True); db.add(u); db.flush(); db.add(ProfileSharing(user_id=u.id, visibility="public")); bump_workout_cache_revision(db, u.id); db.commit()
    seed_new_account(db, get_settings(), u); tok = create_user_session(db, u, get_settings(), "t"); db.commit(); uid = u.id
server = subprocess.Popen([sys.executable, "-W", "ignore", "-m", "uvicorn", "app.main:app", "--app-dir", root + "/backend", "--host", "127.0.0.1", "--port", port, "--no-access-log", "--log-level", "error"], cwd=root, stderr=open(data + "/server.log", "w"))
COLS = (PersonalRecord.exercise_id, PersonalRecord.workout_id, PersonalRecord.set_id, PersonalRecord.record_type, PersonalRecord.value, PersonalRecord.unit, PersonalRecord.normalized_weight)
def check():
    with SessionLocal() as db:
        q = select(*COLS).where(PersonalRecord.user_id == uid); a = Counter(map(tuple, db.execute(q))); rebuild_personal_records(db, uid); b = Counter(map(tuple, db.execute(q))); db.rollback()
    return a, b
codes, stale, r = Counter(), 0, random.Random(5)
try:
    dev = [httpx.Client(base_url=f"http://127.0.0.1:{port}", cookies={get_settings().session_cookie: tok}, timeout=60) for _ in range(2)]
    for _ in range(200):
        try:
            if dev[0].get("/api/exercises").status_code == 200: break
        except httpx.HTTPError: time.sleep(.3)
    ex = {e["name"]: e for e in dev[0].get("/api/exercises").json()}
    R, B = ex["Running"], ex["Barbell Bench Press"]
    day = lambda: f"2026-{r.randint(1, 11):02}-{r.randint(1, 28):02}"
    def cardio(d, eid): return d.post("/api/cardio", json={"session_date": day(), "activity_type": "x", "exercise_id": eid, "duration_minutes": 30, "distance_km": r.choice((3, 5, 7, 9, 12))})
    def lift(d): return d.post("/api/workouts", json={"name": "L", "workout_date": day(), "category": "push", "movements": [{"exercise_id": B["id"], "sets": [{"weight_kg": r.randint(40, 120), "reps": 5}]}, {"exercise_id": R["id"], "sets": [{"duration_seconds": r.randint(600, 3000), "distance_km": 5}]}]})
    def delete_one(d):
        listed = d.get('/api/workouts')
        if listed.headers.get("content-type", "").split(";")[0] != "application/json" or listed.status_code != 200:
            print("LIST", n, listed.status_code, listed.headers.get("content-type"), listed.text[:200], flush=True); return listed
        return d.delete(f"/api/workouts/{r.choice(listed.json())['id']}")
    for n in range(rounds):
        own = dev[0].post("/api/exercises", json={"name": f"Jog {n}", "category": "cardio", "kind": "cardio", "muscle_group": "Cardio", "equipment": R["equipment"]}).json()["id"]
        mine = [cardio(dev[0], own).json()["id"] for _ in range(2)]; mine.append(cardio(dev[0], R["id"]).json()["id"])
        jobs = [lambda d, i=i: d.patch(f"/api/cardio/{i}/metrics", json={"distance_km": r.choice((2, 6, 14, 15, 16))}) for i in mine]
        jobs += [lambda d: cardio(d, R["id"]), lift, lambda d: cardio(d, own), lambda d: d.post("/api/body-measurements", json={"measurement_date": day(), "weight_kg": r.randint(60, 90)}),
                 lambda d: d.put("/api/training-preferences", json={"preferred_weight_unit": r.choice(("kg", "lb")), "week_start": "monday", "zone2_goal_minutes": 150}),
                 delete_one]
        if merge: jobs = [*jobs, lambda d: d.post(f"/api/exercises/{own}/merge", json={"target_exercise_id": R["id"]})]
        r.shuffle(jobs)
        with ThreadPoolExecutor(len(jobs)) as pool:
            for x in [pool.submit(j, dev[i % 2]) for i, j in enumerate(jobs)]:
                answer = x.result(); codes[answer.status_code] += 1
                if answer.status_code >= 500: print(n, answer.request.method, answer.request.url.path[:40], answer.status_code, answer.text[:80], flush=True)
        a, b = check()
        if a != b:
            stale += 1; print("STALE round", n, "extra", len(a - b), "missing", len(b - a))
            with SessionLocal() as db: rebuild_personal_records(db, uid); db.commit()
finally:
    server.terminate(); server.wait()
print(root, "rounds", rounds, "stale", stale, "codes", dict(codes), "records", sum(b.values()))
open(f'{sys.argv[1].split(chr(47))[-1]}-server.log', 'w').write(open(data + '/server.log').read())
import shutil; shutil.rmtree(data, ignore_errors=True)
