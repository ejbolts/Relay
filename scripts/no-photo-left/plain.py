import glob, io, uuid, datetime, httpx, sys
from PIL import Image
port = sys.argv[1]; base = f"http://127.0.0.1:{port}"; data = max(glob.glob(f"/tmp/relay-serve-{port}-*"))
buf = io.BytesIO(); Image.effect_noise((1400, 1000), 60).convert("RGB").save(buf, "JPEG"); f = lambda: {"file": ("p.jpg", buf.getvalue(), "image/jpeg")}
files = lambda: {p for d in ("machine-photos", "profile-photos") for p in glob.glob(f"{data}/{d}/*")}
start = files(); n = lambda: len(files() - start)
a = httpx.Client(base_url=base, headers={"Origin": base}, timeout=60); name = "sample-" + uuid.uuid4().hex[:10]
print(a.post("/api/auth/register", json={"username": name, "password": "sample-data-only-1", "display_name": name, "invite_code": "RELAY-SAMPLE"}).status_code, a.post("/api/auth/login", json={"username": name, "password": "sample-data-only-1"}).status_code)
ex = next(e["id"] for e in a.get("/api/exercises").json() if e["kind"] == "strength")
w = a.post("/api/workouts", json={"name": "Push", "workout_date": datetime.date.today().isoformat(), "category": "push", "movements": [{"exercise_id": ex, "sets": [{"reps": 5, "weight_kg": 60}]}]}).json()["id"]
def step(what, r): print(f"{what:32} {r.status_code}  own files {n()}"); return r
step("profile photo", a.put("/api/profile/photo", files=f()))
step("replace it", a.put("/api/profile/photo", files=f()))
step("see it small", a.get("/api/profile/photo?variant=small"))
step("remove it", a.delete("/api/profile/photo")); step("remove again", a.delete("/api/profile/photo"))
step("profile photo again", a.put("/api/profile/photo", files=f()))
p = step("workout photo", a.post(f"/api/workouts/{w}/photos", files=f())).json()["id"]
step("see it medium", a.get(f"/api/workout-photos/{p}/image?variant=medium"))
step("delete workout", a.delete(f"/api/workouts/{w}"))
m = step("machine photo", a.post(f"/api/exercises/{ex}/machine-photos", data={"caption": "Press"}, files=f())).json()["id"]
step("delete samples (none)", a.delete("/api/sample-data"))
step("delete account", a.request("DELETE", "/api/profile", json={"password": "sample-data-only-1"}))
step("signed out", a.get("/api/auth/me"))
