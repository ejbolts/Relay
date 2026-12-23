#!/usr/bin/env python3
"""E6. The same cold read asked by several windows/devices of ONE account at once: how much processor time? flight.py <root> <port>"""
import sys,json,statistics,threading,time,os
from pathlib import Path
sys.path.insert(0,"/tmp/relay-review/b-server")
from bench import Server,Client
root,port=sys.argv[1],int(sys.argv[2]); s=Server(Path(root),port,"none",Path("/tmp/relay-sample"))
tick=os.sysconf("SC_CLK_TCK")
def used(): f=open(f"/proc/{s.process.pid}/stat").read().rsplit(")",1)[1].split(); return (int(f[11])+int(f[12]))/tick*1000
P={"records":"/api/personal-records?include_blocks=true&include_fresh_start=true","unlocks":"/api/profile/unlocks","baselines":"/api/exercise-history-baselines?before=2026-10-01"}
try:
    cs=[Client(port,"sample-heavy") for _ in range(3)]
    for name,p in P.items():
        for k in (1,2,3):
            v=[]
            for _ in range(5):
                cs[0].change(); a=used(); t=[threading.Thread(target=c,args=("GET",p)) for c in cs[:k]]; [x.start() for x in t]; [x.join() for x in t]; v.append(used()-a)
            print(root.split("/")[-1],name,k,"at once: cpu ms",f"{statistics.median(v):.0f} ({min(v):.0f}-{max(v):.0f})",flush=True)
finally: s.stop()
