# E7. Which of the reads that change 13 wants to free from the date still ask for it? Endpoint (with its serializer), not only compute().
from inproc import *
import datetime as dt, sys as _s, traceback, collections
from fastapi.testclient import TestClient
import app.read_cache as rc
seen=collections.defaultdict(set)
class Spy(dt.date):
    @classmethod
    def today(cls):
        f=_s._getframe(1); seen[cur].add(f"{f.f_code.co_filename.split('/')[-1]}:{f.f_lineno} {f.f_code.co_name}"); return dt.date.today()
for n,m in list(_s.modules.items()):
    if n.startswith("app.") and n!="app.read_cache" and getattr(m,"date",None) is dt.date: m.date=Spy
c=TestClient(main.app); cur="login"
for who in ("sample-heavy","sample-regular"):
    c.post("/api/auth/login",json={"username":who,"password":"sample-data-only-1"}).raise_for_status(); rc.cache.clear()
    for cur,p in {"records":"/api/personal-records?include_blocks=true&include_fresh_start=true","baselines":"/api/exercise-history-baselines?before=2026-10-01","exercises":"/api/exercises","check-ins":"/api/body-measurements","blocks":"/api/training-blocks","snapshot":"/api/workouts/snapshot?start=2026-10-01"}.items():
        r=c.get(p); assert r.status_code==200,(p,r.status_code); print(who,cur,sorted(seen[cur]) or "never asks for today")
