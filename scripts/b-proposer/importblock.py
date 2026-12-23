#!/usr/bin/env python3
"""Does one member's file import stop the server for everyone? importblock.py <cap> [port] [days of heavy's history]"""
import sys,json,time,threading
from pathlib import Path
from datetime import date,timedelta
import httpx
sys.path.insert(0,"/tmp/relay-review/b-server")
from bench import Server,PASSWORD
cap=sys.argv[1]; port=int(sys.argv[2]); s=Server(Path(__import__("os").environ["ROOT"]),port,cap,Path("/tmp/relay-sample"),plain=True); B=f"http://127.0.0.1:{port}"
def login(n):
    c=httpx.Client(base_url=B,timeout=600); c.post("/api/auth/login",json={"username":n,"password":PASSWORD}).raise_for_status(); return c
try:
    heavy,new,edge=login("sample-heavy"),login("sample-new"),login("sample-edge")
    for days in [int(x) for x in sys.argv[3:]] or [365]:
        csv=heavy.get("/api/workouts/export.csv",params={"start_date":str(date.today()-timedelta(days=days)),"end_date":str(date.today())}).content
        for what,path in (("preview","/api/workouts/import/preview"),("import","/api/workouts/import")):
            stop=False; h=[]; r=[]
            def ping(c,p,out):
                while not stop:
                    t=time.perf_counter(); c.get(p); out.append((time.perf_counter()-t)*1000); time.sleep(.05)
            th=[threading.Thread(target=ping,args=(httpx.Client(base_url=B,timeout=600),"/api/health",h)),threading.Thread(target=ping,args=(edge,"/api/auth/me",r))]
            [t.start() for t in th]; time.sleep(.5); before=max(h)
            t=time.perf_counter(); a=new.post(path,files={"file":("x.csv",csv,"text/csv")},data={"source":"gym"}); took=time.perf_counter()-t; time.sleep(.3); stop=True; [x.join() for x in th]
            j=a.json(); print(json.dumps({"cap":cap,"days":days,"what":what,"KB":len(csv)//1024,"rows":csv.count(b"\n"),"status":a.status_code,"took s":round(took,2),"health before max ms":round(before),"health worst ms":round(max(h)),"another member's session check worst ms":round(max(r)),"summary":{k:v for k,v in j.items() if isinstance(v,int)} if isinstance(j,dict) else str(j)[:200]}),flush=True)
finally: s.stop()
