"""Real server, two sessions of one sample account: a split is saved on one while the other undoes the import its exercise came from."""
import random, sys, threading, time, collections
import httpx
port, rounds, account, seed = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], int(sys.argv[4])
random.seed(seed)
base = f"http://127.0.0.1:{port}"
def signin():
    c = httpx.Client(base_url=base, headers={"Origin": base}, timeout=60)
    r = c.post("/api/auth/login", json={"username": account, "password": "sample-data-only-1"}); assert r.status_code == 200, r.text
    return c
a, b = signin(), signin()
seen = collections.Counter(); slow = []; broken = 0
for i in range(rounds):
    time.sleep(1.5)
    name = "Hammer " + "".join(random.choices("bcdfghjklmnpqrstvwxz", k=9))
    rows = "".join(f"2026-07-{d:02d},{name},80,,8,84,,,0\n" for d in range(1, 20))
    r = a.post("/api/workouts/import", files={"file": ("h.csv", (open("/tmp/relay-review/undo-splits-fix/head.csv").read() + rows).encode(), "text/csv")}, data={"exercise_mappings": "{}"})
    assert r.status_code == 201, r.text
    batch = r.json()["batch_id"]
    ex = next(e["id"] for e in a.get("/api/exercises").json() if e["name"] == name)
    body = {"name": "Race", "days": [{"workout_type_id": "push", "movements": [{"exercise_id": ex, "sets": [{"reps": 8, "weight_kg": 40}]}]}, {"workout_type_id": None, "movements": []}]}
    out = {}
    def save():
        t = time.perf_counter(); out["save"] = a.post("/api/routines", json=body); slow.append(time.perf_counter() - t)
    t = threading.Thread(target=save); wait = random.uniform(-.004, .012)
    if wait < 0:
        u = threading.Thread(target=lambda: out.update(undo=b.delete(f"/api/workouts/import/batches/{batch}"))); u.start(); time.sleep(-wait); t.start(); u.join()
    else:
        t.start(); time.sleep(wait); out["undo"] = b.delete(f"/api/workouts/import/batches/{batch}")
    t.join()
    s, u = out["save"], out["undo"]
    lost = ""
    if s.status_code == 201:
        mine = next(x for x in b.get("/api/routines").json() if x["id"] == s.json()["id"])
        if not mine["days"][0]["movements"]: lost = "EMPTY DAY"
        z = a.delete(f"/api/routines/{mine["id"]}"); 
        while z.status_code == 429: time.sleep(5); z = a.delete(f"/api/routines/{mine["id"]}")
        assert z.status_code == 204, (i, z.status_code, z.text)
    seen[(s.status_code, u.status_code, lost)] += 1
    if s.status_code >= 400: msg = s.json()["error"]["message"]; seen[msg] += 1
print(account, 'done', i + 1, "rounds", rounds, "(split save, undo, result):", dict(seen), "slowest save %.0f ms" % (max(slow) * 1000))
