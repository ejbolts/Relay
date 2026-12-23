# Opening reads sent with the label of the last answer: how many come back as 304, and the bytes (gzip 5) of the rest.
from inproc import *
import datetime as dt, logging, gzip, json, time as tm
from fastapi.testclient import TestClient
import app.read_cache as rc
logging.disable(logging.CRITICAL)
P={"records":"/api/personal-records?include_blocks=true&include_fresh_start=true","baselines":"/api/exercise-history-baselines?before=2026-10-01","unlocks":"/api/profile/unlocks","collection":"/api/profile/collection","library":"/api/progress","snapshot":"/api/workouts/snapshot?start=2026-10-01","exercises":"/api/exercises","measurements":"/api/body-measurements","blocks":"/api/training-blocks","dashboard":"/api/dashboard?on_date=2026-12-23&calendar_start=2026-10-01","cardio":"/api/cardio","friends":"/api/sharing/friends","feed":"/api/sharing/feed?limit=5","timeline":"/api/sharing/timeline?offset=0&limit=10"}
class Next(dt.date):
    @classmethod
    def today(cls): return dt.date.today()+dt.timedelta(days=1)
def one(who,other):
    c,o=TestClient(main.app),TestClient(main.app)
    for x,n in ((c,who),(o,other)): assert x.post("/api/auth/login",json={"username":n,"password":"sample-data-only-1"}).status_code==200
    tags={}
    def go(what):
        same=[];b=0;new=[];a=tm.process_time()
        for k,p in P.items():
            r=c.get(p,headers={"If-None-Match":tags[k]} if k in tags else {})
            assert r.status_code in (200,304),(k,r.status_code)
            if r.headers.get("etag"): tags[k]=r.headers["etag"]
            if r.status_code==304: same.append(k)
            else: new.append(k); b+=len(gzip.compress(r.content,5))
        print(f"  {what}: 304 {len(same)}/{len(P)}, {b/1024:.0f} KB, cpu {(tm.process_time()-a)*1000:.0f} ms, full: {new}")
    print(who); go("first"); go("again")
    rc.date=Next; go("next day (cache key's date only)"); rc.date=dt.date; go("back")
    me=o.get("/api/auth/me").json(); name=(me.get("user") or me)["display_name"]
    print("   rename",o.patch("/api/profile",json={"display_name":name+" x"}).status_code); go("another member renamed"); o.patch("/api/profile",json={"display_name":name}); go("renamed back")
    print("   weigh-in",c.post("/api/body-measurements",json={"measurement_date":str(dt.date.today()-dt.timedelta(days=1)),"weight_kg":81.3}).status_code); go("after a weigh-in")
    rc.PROCESS="other"; rc.cache.clear(); go("after a restart"); 
one("sample-heavy","sample-new"); one("sample-regular","sample-new")
