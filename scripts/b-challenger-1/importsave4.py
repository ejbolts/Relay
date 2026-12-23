#!/usr/bin/env python3
"""E2d. FOUR members save at once. What happens to other members' SAVES and reads while one member imports a file. importsave.py <root> <cap> <port> <days of heavy's history>"""
import sys,json,time,threading,statistics
from pathlib import Path
from datetime import date,timedelta
import httpx
sys.path.insert(0,"/tmp/relay-review/b-server")
from bench import Server,PASSWORD
root,cap,port,days=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
s=Server(Path(root),port,cap,Path("/tmp/relay-sample"),plain=True); B=f"http://127.0.0.1:{port}"
def login(n):
    c=httpx.Client(base_url=B,timeout=600); c.post("/api/auth/login",json={"username":n,"password":PASSWORD}).raise_for_status(); return c
try:
    heavy,new,edge,reg=login("sample-heavy"),login("sample-new"),login("sample-edge"),login("sample-regular")
    csv=heavy.get("/api/workouts/export.csv",params={"start_date":str(date.today()-timedelta(days=days)),"end_date":str(date.today())}).content
    stop=False; saves=[]; opens=[]; reads=[]; n=0
    def saver():
        i=0; c4=login("sample-edge")
        while not stop:
            i+=1; t=time.perf_counter()
            r=c4.put("/api/workout-auto-save",json={"after_minutes":705 if i%2 else 720}); saves.append((time.perf_counter()-t,r.status_code,r.text[:60] if r.status_code>=400 else "")); time.sleep(.3)
    def opener():
        while not stop:
            for p in ("/api/auth/me","/api/dashboard","/api/exercises","/api/home-layout"):
                t=time.perf_counter(); r=reg.get(p); opens.append((time.perf_counter()-t,r.status_code))
            time.sleep(2)
    def reader():
        c=httpx.Client(base_url=B,timeout=600,cookies=edge.cookies)
        while not stop:
            t=time.perf_counter(); r=c.get("/api/auth/me"); reads.append((time.perf_counter()-t,r.status_code)); time.sleep(.2)
    th=[threading.Thread(target=f) for f in (saver,saver,saver,saver,opener,reader)]; [t.start() for t in th]; time.sleep(5)
    t=time.perf_counter(); a=new.post("/api/workouts/import",files={"file":("x.csv",csv,"text/csv")},data={"source":"gym"}); took=time.perf_counter()-t
    time.sleep(.5); stop=True; [x.join() for x in th]
    bad=lambda l:sum(x[1]>=400 for x in l)
    print(json.dumps({"root":root.split("/")[-1],"cap":cap,"days":days,"import s":round(took,1),"import status":a.status_code,"saves":len(saves),"saves failed":bad(saves),"slowest save s":round(max(x[0] for x in saves),1),"failure":next((x[1:] for x in saves if x[1]>=400),None),"slowest Home read s":round(max(x[0] for x in opens),1),"Home reads over 2 s":sum(x[0]>2 for x in opens),"of":len(opens),"home reads failed":bad(opens),"slowest session check s":round(max(x[0] for x in reads),1)}),flush=True)
finally: s.stop()
