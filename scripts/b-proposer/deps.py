# Which tables each opening read mentions, and whether it asks for today's date while working the answer out.
from inproc import *
import re, sys, datetime as dt, logging, time as tm
from sqlalchemy import event
from fastapi.testclient import TestClient
import app.read_cache as rc, app.models as models
logging.disable(logging.CRITICAL)
TABLES=set(models.Base.metadata.tables); seen=set(); dates=[0]; where=set()
@event.listens_for(engine,"before_cursor_execute")
def _(conn,cur,sql,params,ctx,many): seen.update(set(re.findall(r"\w+",sql))&TABLES)
class D(dt.date):
    @classmethod
    def today(cls):
        f=sys._getframe(1); dates[0]+=1; where.add(f.f_code.co_name); return dt.date.today()
for n,m in list(sys.modules.items()):
    if n.startswith("app.") and getattr(m,"date",None) is dt.date: m.date=D
P={"records":"/api/personal-records?include_blocks=true&include_fresh_start=true","baselines":"/api/exercise-history-baselines?before=2026-10-01","unlocks":"/api/profile/unlocks","collection":"/api/profile/collection","library":"/api/progress","snapshot":"/api/workouts/snapshot?start=2026-10-01","exercises":"/api/exercises","measurements":"/api/body-measurements","blocks":"/api/training-blocks","dashboard":"/api/dashboard?on_date=2026-12-23&calendar_start=2026-10-01","cardio":"/api/cardio"}
real=rc.conditional_read; inner={}
def cr(request,response,db,user,compute,variation=()):
    def c():
        seen.clear(); dates[0]=0; where.clear(); a=tm.process_time(); r=compute(); inner[request.url.path]=(sorted(seen),dates[0],sorted(where),round((tm.process_time()-a)*1000)); return r
    return real(request,response,db,user,c,variation=variation) if variation!=() else real(request,response,db,user,c)
for n,m in list(sys.modules.items()):
    if n.startswith("app.") and n!="app.read_cache" and hasattr(m,"conditional_read"): m.conditional_read=cr
c=TestClient(main.app)
for who in ("sample-heavy","sample-regular"):
    r=c.post("/api/auth/login",json={"username":who,"password":"sample-data-only-1"}); print(who,r.status_code)
    for k,p in P.items():
        rc.cache.clear(); r=c.get(p); t=inner.get(p.split("?")[0]); print(" ",k,r.status_code,"ms",t and t[3],"today()",t and t[1:3],"tables",t and [x for x in t[0]])
