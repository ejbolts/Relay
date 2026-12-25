"""Real server, real threads: a photo uploads on one device while the account is deleted on another,
and another save holds the database now and then. Counts files nobody's row names. Sample data only."""
import glob, io, random, sqlite3, sys, threading, time, uuid
import httpx
from PIL import Image
port, rounds = int(sys.argv[1]), int(sys.argv[2])
base = f"http://127.0.0.1:{port}"
data = max(glob.glob(f"/tmp/relay-serve-{port}-*"))
buf = io.BytesIO(); Image.effect_noise((1400, 1000), 60).convert("RGB").save(buf, "JPEG"); photo = buf.getvalue()
stop = threading.Event()
def other_saves():
    c = sqlite3.connect(f"{data}/relay.db", timeout=5, isolation_level=None)
    while not stop.is_set():
        c.execute("BEGIN IMMEDIATE"); time.sleep(random.uniform(.05, .4)); c.execute("ROLLBACK"); time.sleep(random.uniform(.01, .1))
def orphans():
    c = sqlite3.connect(f"file:{data}/relay.db?mode=ro", uri=True)
    named = set()
    for t in ("machine_photos", "workout_photos"):
        for f, th in c.execute(f"select full_filename, thumbnail_filename from {t}"):
            named |= {f, th, f.replace("-full.webp", "-medium.webp")}
    for (f,) in c.execute("select profile_photo_filename from users where profile_photo_filename is not null"):
        named |= {f, f.replace(".webp", "-small.webp")}
    files = {p.split("/")[-1] for d in ("machine-photos", "profile-photos") for p in glob.glob(f"{data}/{d}/*")}
    return files - named
before = orphans()
answers = {}
threading.Thread(target=other_saves, daemon=True).start()
H = {"Origin": base}
def one(i):
    name = "sample-" + uuid.uuid4().hex[:10]
    with httpx.Client(base_url=base, headers=H, timeout=60) as a:
        r = a.post("/api/auth/register", json={"username": name, "password": "sample-data-only-1", "display_name": name, "invite_code": "RELAY-SAMPLE"}); assert r.status_code == 201, r.text
        r = a.post("/api/auth/login", json={"username": name, "password": "sample-data-only-1"}); assert r.status_code == 200, r.text
        ex = next(e["id"] for e in a.get("/api/exercises").json() if e["kind"] == "strength")
        cookies = a.cookies
        out = {}
        def up():
            with httpx.Client(base_url=base, headers=H, cookies=cookies, timeout=60) as b:
                f = {"file": ("p.jpg", photo, "image/jpeg")}
                r = b.put("/api/profile/photo", files=f) if i % 2 else b.post(f"/api/exercises/{ex}/machine-photos", data={"caption": "Press"}, files=f)
                out["up"] = r.status_code
        t = threading.Thread(target=up); t.start()
        time.sleep(random.uniform(.1, .9))
        r = a.request("DELETE", "/api/profile", json={"password": "sample-data-only-1"})
        t.join()
        k = (out.get("up"), r.status_code); answers[k] = answers.get(k, 0) + 1
for i in range(rounds): one(i)
stop.set(); time.sleep(.5)
left = orphans() - before
print("rounds", rounds, "answers (upload, delete)", answers, "files left without an owner:", len(left), sorted(x[-14:] for x in left)[:6])
