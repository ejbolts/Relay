#!/usr/bin/env python3
"""E5. After a change: unlocks then collection (what one opening asks), the delete warning, one lift's records, a cardio save. cpu_ms. pair.py <root> <port> <runs> <accounts...>"""
import sys,json,statistics
from pathlib import Path
sys.path.insert(0,"/tmp/relay-review/b-server")
from bench import Server,Client,TODAY
root,port,runs=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); s=Server(Path(root),port,"none",Path("/tmp/relay-sample"))
cpu=lambda a:float(a["headers"]["x-bench-cpu-ms"])
try:
    for account in sys.argv[4:]:
        c=Client(port,account); out={}
        ex=c.json("/api/exercises"); top=sorted(c.json("/api/progress"),key=lambda e:-e["session_count"])[0]["exercise_id"]; cardio=next(e["id"] for e in ex if e["kind"]=="cardio")
        w=c.json("/api/workouts/snapshot?start=2026-10-01")["workouts"][0]["id"]
        for n in range(runs):
            c.change(); a=c("GET","/api/profile/unlocks"); b=c("GET","/api/profile/collection"); out.setdefault("unlocks",[]).append(cpu(a)); out.setdefault("then collection",[]).append(cpu(b)); out.setdefault("both",[]).append(cpu(a)+cpu(b))
            out.setdefault("delete warning",[]).append(cpu(c("GET",f"/api/workouts/{w}/border-impact")))
            c.change(); out.setdefault("one lift's records",[]).append(cpu(c("GET",f"/api/personal-records?exercise_id={top}&include_blocks=true&include_fresh_start=true")))
            r=c("POST","/api/cardio",{"session_date":TODAY.isoformat(),"activity_type":"Running","exercise_id":cardio,"duration_minutes":30+n,"distance_km":5.1}); assert r["status"]==201,r; out.setdefault("cardio save",[]).append(cpu(r))
        print(root.split("/")[-1],account,{k:f"{statistics.median(v):.0f} ({min(v):.0f}-{max(v):.0f})" for k,v in out.items()},flush=True)
finally: s.stop()
