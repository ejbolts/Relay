#!/usr/bin/env python3
"""B7 on the server, base against branch, taking turns request by request. cpu_ms (process CPU per request).
pair.py <rounds> <accounts...>"""
import json, statistics, sys
from pathlib import Path
sys.path.insert(0, "/tmp/relay-review/b-server")
from bench import Client, Server, TODAY
rounds = int(sys.argv[1])
ROOTS = {"base": ("/home/user/relay-base", 8287), "branch": ("/home/user/wt/narrow-records", 8288)}
servers = {name: Server(Path(root), port, "none", Path("/tmp/relay-sample")) for name, (root, port) in ROOTS.items()}
cpu = lambda a: float(a["headers"]["x-bench-cpu-ms"])
try:
    for account in sys.argv[2:]:
        clients = {name: Client(port, account) for name, (_, port) in ROOTS.items()}
        c = clients["base"]
        top = sorted(c.json("/api/progress"), key=lambda e: -e["session_count"])[0]["exercise_id"]
        cardio = next(e["id"] for e in c.json("/api/exercises") if e["name"] == "Running")
        workout = c.json("/api/workouts/snapshot?start=2026-10-01")["workouts"][0]["id"]
        out = {}
        same = True
        for n in range(rounds):
            answers = {}
            for name in (list(ROOTS) if n % 2 else list(ROOTS)[::-1]):
                c, got = clients[name], {}
                scopes = "include_blocks=true&include_fresh_start=true"
                c.change(); got["one exercise's records"] = c("GET", f"/api/personal-records?exercise_id={top}&{scopes}")
                c.change(); got["one workout's records"] = c("GET", f"/api/personal-records?workout_id={workout}&{scopes}")
                r = got["save a cardio session"] = c("POST", "/api/cardio", {"session_date": TODAY.isoformat(), "activity_type": "Running", "exercise_id": cardio, "duration_minutes": 30 + n, "distance_km": 5.1 + n})
                session = json.loads(r["body"])["id"]
                got["change its distance"] = c("PATCH", f"/api/cardio/{session}/metrics", {"distance_km": 4.2 + n})
                got["change its calories"] = c("PATCH", f"/api/cardio/{session}/calories", {"calories_kcal": 300 + n})
                for what, a in got.items():
                    assert a["status"] in (200, 201), (name, what, a)
                    out.setdefault(what, {}).setdefault(name, []).append(cpu(a))
                answers[name] = [got["one exercise's records"]["body"], got["one workout's records"]["body"]]
            drop = lambda b: sorted((r["exercise_id"], r["set_id"], r["record_type"], r["scope"], r["value"], r["achieved_date"]) for r in json.loads(b))
            same &= [drop(b) for b in answers["base"]] == [drop(b) for b in answers["branch"]]
        whole = {}
        for name, c in clients.items():
            rows = c.json("/api/personal-records?include_blocks=true&include_fresh_start=true")
            whole[name] = sorted((r["exercise_id"], r["achieved_date"], r["record_type"], r["scope"], str(r["value"]), r["unit"]) for r in rows)
        print(f"{account}: reads equal {same}; whole list after all changes equal {whole['base'] == whole['branch']} ({len(whole['base'])} records)")
        for what, by in out.items():
            print("  " + what.ljust(26) + "  ".join(f"{k} {statistics.median(v):.0f} ({min(v):.0f}-{max(v):.0f})" for k, v in by.items()) + f"  n={rounds}", flush=True)
finally:
    for s in servers.values(): s.stop()
