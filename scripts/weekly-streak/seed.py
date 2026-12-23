"""Accounts for the streak's states, on a running private copy: python3 seed.py <port>"""
import http.client, json, sys
from datetime import date, timedelta
port = int(sys.argv[1]); PASSWORD = "sample-data-only-1"; TODAY = date.today()
MONDAY = TODAY - timedelta(days=TODAY.weekday())

class Client:
    def __init__(self): self.c = http.client.HTTPConnection("127.0.0.1", port, timeout=120); self.cookie = ""
    def __call__(self, method, path, body=None, ok=True):
        h = {"Content-Type": "application/json", **({"Cookie": self.cookie} if self.cookie else {})}
        try:
            self.c.request(method, path, json.dumps(body) if body is not None else None, h); a = self.c.getresponse()
        except (http.client.HTTPException, ConnectionError):
            self.c.close(); self.c.request(method, path, json.dumps(body) if body is not None else None, h); a = self.c.getresponse()
        data = a.read()
        for name, value in a.getheaders():
            if name.lower() == "set-cookie" and value.startswith(f"relay_{port}=") and "Max-Age=0" not in value: self.cookie = value.split(";")[0]
        if ok and a.status >= 400: raise SystemExit(f"{method} {path} {a.status} {data[:300]}")
        return a.status, json.loads(data or b"null")

def account(username, name):
    c = Client()
    status, _ = c("POST", "/api/auth/login", {"username": username, "password": PASSWORD}, ok=False)
    if status != 200:
        c("POST", "/api/auth/register", {"username": username, "display_name": name, "password": PASSWORD, "invite_code": "RELAY-SAMPLE"})
        c.cookie = ""; c("POST", "/api/auth/login", {"username": username, "password": PASSWORD})
    return c

def train(c, weeks_ago, days=(0, 2, 4)):
    lift = c("GET", "/api/exercises")[1]; bench = next(e["id"] for e in lift if e["name"] == "Barbell Bench Press")
    if c("GET", "/api/dashboard")[1]["history"]["total_workouts"]: return  # Done by an earlier run.
    for w in weeks_ago:
        for d in days:
            day = MONDAY - timedelta(weeks=w) + timedelta(days=d)
            if day > TODAY: continue
            c("POST", "/api/workouts", {"name": "Push day", "workout_date": day.isoformat(), "category": "push", "duration_minutes": 45,
              "movements": [{"exercise_id": bench, "sets": [{"reps": 8, "weight_kg": 60}] * 3}]})

def cardio(c, days):
    run = next(e["id"] for e in c("GET", "/api/exercises")[1] if e["kind"] == "cardio")
    for day in days:
        c("POST", "/api/workouts", {"name": "Run", "workout_date": day.isoformat(), "category": "cardio", "duration_minutes": 30,
          "movements": [{"exercise_id": run, "sets": [{"duration_seconds": 1800}]}]})

ended = account("sample-ended", "Ended Sample"); train(ended, range(5, 14))
paused = account("sample-paused", "Paused Sample"); train(paused, range(3, 12))
mwf = account("sample-mwf", "Mon Wed Fri Sample"); train(mwf, range(0, 12)); cardio(mwf, [MONDAY])
offline = account("sample-offline", "Offline Sample"); train(offline, (1, 2, 3))
heavy = account("sample-heavy", ""); cardio(heavy, [MONDAY, MONDAY + timedelta(days=min(1, TODAY.weekday()))])
for n, c in dict(ended=ended, paused=paused, mwf=mwf, offline=offline, heavy=heavy).items():
    d = c("GET", "/api/dashboard")[1]; print(n, d.get("week_streak"), d["current_streak"], d["workouts_this_week"])
