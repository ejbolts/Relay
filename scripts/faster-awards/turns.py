#!/usr/bin/env python3
"""Awards after a change, base against mine taking turns: cpu ms of the unlock check, then the collection, then the
delete warning. Also checks that both give the same answers. turns.py <rounds> <accounts...>"""
import sys, json, statistics
from pathlib import Path
sys.path.insert(0, "/tmp/relay-review/b-server")
from bench import Server, Client
ROOTS = {"base": ("/home/user/relay-base", 8285), "mine": ("/home/user/wt/faster-awards", 8286)}
servers = {k: Server(Path(r), p, "none", Path("/tmp/relay-sample")) for k, (r, p) in ROOTS.items()}
cpu = lambda a: float(a["headers"]["x-bench-cpu-ms"])
try:
    for account in sys.argv[2:]:
        c = {k: Client(p, account) for k, (_, p) in ROOTS.items()}
        workouts = [w["id"] for w in c["base"].json("/api/workouts/snapshot?start=2026-10-01")["workouts"]]
        out = {k: {} for k in c}; answers = {k: [] for k in c}
        for n in range(-1, int(sys.argv[1])):          # round -1 warms both up
            for k in (list(c) if n % 2 else list(c)[::-1]):
                w = workouts[n % len(workouts)]; c[k].change()
                a, b, i = (c[k]("GET", p) for p in ("/api/profile/unlocks", "/api/profile/collection", f"/api/workouts/{w}/border-impact"))
                assert a["status"] == b["status"] == i["status"] == 200
                answers[k].append([a["body"], b["body"], i["body"]])
                if n >= 0:
                    for name, v in (("unlock check", cpu(a)), ("then collection", cpu(b)), ("both", cpu(a) + cpu(b)), ("delete warning", cpu(i))): out[k].setdefault(name, []).append(v)
        print(account, "same answers" if answers["base"] == answers["mine"] else "DIFFERENT ANSWERS", len(answers["base"]) * 3)
        for name in out["base"]:
            print(f"  {name:16s}" + "   ".join(f"{k} {statistics.median(v[name]):5.0f} ({min(v[name]):.0f}-{max(v[name]):.0f})" for k, v in out.items()), flush=True)
finally:
    for s in servers.values(): s.stop()
