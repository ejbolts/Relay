"""How long each save holds the write lock on sample-heavy (5 years, 1,650 workouts): from BEGIN IMMEDIATE, or the first
write where there is none, to the commit. In process, on a private copy of the sample data. lock.py <checkout> <rounds>"""
import os, shutil, statistics, sys, tempfile, time, uuid
root, rounds = sys.argv[1], int(sys.argv[2])
d = tempfile.mkdtemp(prefix="relay-lock-"); shutil.copytree("/tmp/relay-sample", d, dirs_exist_ok=True)
os.environ.update(GYM_DATA_DIR=d, GYM_DATABASE_PATH=d + "/relay.db", GYM_SEED_SAMPLE_DATA="false", GYM_YOUTUBE_MOCK_MODE="true", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=d + "/v.pem")
os.chdir(root); sys.path.insert(0, root + "/backend")
from sqlalchemy import event
from fastapi.testclient import TestClient
from app.database import engine
from app.main import create_app
held, start = [], {}
def before(conn, cur, sql, *_):
    s = sql.lstrip().upper()
    c = id(cur.connection)
    if c not in start and s.startswith(("BEGIN IMMEDIATE", "INSERT", "UPDATE", "DELETE")): start[c] = None
def after(conn, cur, sql, *_):
    c = id(cur.connection)
    if c in start and start[c] is None: start[c] = time.perf_counter()
def done(conn):
    c = id(conn.connection.driver_connection)
    if start.get(c): held.append(time.perf_counter() - start[c])
    start.pop(c, None)
event.listen(engine, "before_cursor_execute", before); event.listen(engine, "after_cursor_execute", after)
import sqlalchemy
@event.listens_for(engine, "commit")
def _c(conn): pass
from sqlalchemy.engine.default import DefaultDialect
orig = engine.dialect.do_commit
def do_commit(dbapi):
    orig(dbapi); c = id(dbapi.driver_connection if hasattr(dbapi, "driver_connection") else dbapi)
    if start.get(c): held.append(time.perf_counter() - start[c])
    start.pop(c, None)
engine.dialect.do_commit = do_commit
app = create_app()
c = TestClient(app, headers={"Origin": "http://testserver"})
r = c.post("/api/auth/login", json={"username": "sample-heavy", "password": "sample-data-only-1"}); assert r.status_code == 200, r.text
app.state.save_rate_limiter.allow = lambda *a: True
splits = c.get("/api/routines").json(); mine = max(splits, key=lambda s: sum(len(d["movements"]) for d in s["days"]))
ex = mine["days"][0]["movements"][0]["exercise_id"]
def times(name, call, cleanup=None):
    out, total = [], []
    for _ in range(rounds):
        held.clear(); t = time.perf_counter(); r = call(); total.append(time.perf_counter() - t); assert r.is_success, r.text
        out.append(sum(held) * 1000)
        if cleanup: cleanup(r)
    print(f"{name:22} held {statistics.median(out):6.1f} ms (max {max(out):6.1f})   whole request {statistics.median(total)*1000:7.1f} ms")
drop = lambda r: c.delete("/api/routines/" + r.json()["id"])
body = {"name": mine["name"], "days": mine["days"]}
times("new split", lambda: c.post("/api/routines", json=body), drop)
times("edited split", lambda: c.put("/api/routines/" + mine["id"], json=body))
times("use split", lambda: c.post(f"/api/routines/{mine['id']}/use", json={"start_date": "2026-12-20"}))
times("captured split", lambda: c.post("/api/routines/from-split"), drop)
friends = [f for f in c.get("/api/sharing/friends").json().get("friends", [])] if c.get("/api/sharing/friends").is_success else []
for f in friends:
    fid = f.get("user_id") or f.get("id") or f.get("user", {}).get("id")
    theirs = c.get(f"/api/routines/profile/{fid}")
    if theirs.is_success and theirs.json():
        rid = theirs.json()[0]["id"]; times("copied split", lambda: c.post(f"/api/routines/profile/{fid}/{rid}/copy"), drop); break
else: print("no friend with a split")
times("workout type", lambda: c.put("/api/workout-type-exercises/push", json={"movements": mine["days"][0]["movements"]}))
times("machine settings", lambda: c.put(f"/api/exercises/{ex}/machine-settings", json={"settings": [{"name": "Seat", "value": "4"}]}))
times("matched weights", lambda: c.put(f"/api/exercises/{ex}/weight-mapping", json={"enabled": False, "machines": []}))
shutil.rmtree(d)
