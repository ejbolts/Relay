# E1. The shipped web and mobile apps keep the label they SENT when the answer is 304 (frontend api.ts readSaved: rememberAnswer(..., sent, ...);
# mobile conditionalReads.ts: answered.set(hash, etag)). What does the 2nd, 3rd... opening of an unchanged day cost the server?
from inproc import *
import datetime as dt, time as tm
from fastapi.testclient import TestClient
import app.read_cache as rc
# reads the web labels itself (accountRead) / leaves to the browser's own cache (which does take a 304's new label)
JS={"records":"/api/personal-records?include_blocks=true&include_fresh_start=true","baselines":"/api/exercise-history-baselines?before=2026-10-01","exercises":"/api/exercises","friends":"/api/sharing/friends","feed":"/api/sharing/feed?limit=5","timeline":"/api/sharing/timeline?offset=0&limit=10","notifications":"/api/sharing/notifications"}
BR={"unlocks":"/api/profile/unlocks","collection":"/api/profile/collection","library":"/api/progress","measurements":"/api/body-measurements","blocks":"/api/training-blocks","cardio":"/api/cardio"}
class Next(dt.date):
    @classmethod
    def today(cls): return dt.date.today()+dt.timedelta(days=1)
c=TestClient(main.app); c.post("/api/auth/login",json={"username":"sample-heavy","password":"sample-data-only-1"}).raise_for_status()
tags={}
def go(what):
    out={}; kb=0; full=[]; a0=tm.process_time()
    for k,p in {**JS,**BR}.items():
        a=tm.process_time(); r=c.get(p,headers={"If-None-Match":tags[k]} if k in tags else {}); out[k]=(tm.process_time()-a)*1000
        if r.status_code==200: full.append(k); kb+=len(r.content)/1024
        if r.headers.get("etag") and (r.status_code==200 or k in BR): tags[k]=r.headers["etag"]
    js=sum(out[k] for k in JS); print(f"{what:58s} cpu {(tm.process_time()-a0)*1000:6.0f} ms (reads the apps label themselves {js:6.0f}), full answers {len(full)}, raw {kb:.0f} KB",flush=True)
print("ROOT",ROOT); go("first opening"); go("2nd"); go("3rd (settled)")
rc.date=Next
go("next day, 1st opening"); go("next day, 2nd opening"); go("next day, 3rd opening")
rc.cache._entries.clear(); rc.cache.size=0; go("next day, 4th; bodies pushed out by other members"); 
rc.cache._entries.clear(); rc.cache.size=0; go("next day, 5th; pushed out again")
