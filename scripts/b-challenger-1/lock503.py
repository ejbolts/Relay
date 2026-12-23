# E2e. Remedy check: the ready-made answer for a save that cannot get the write lock.
from inproc import *
import sqlite3, time
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from fastapi.responses import JSONResponse
c=TestClient(main.app,raise_server_exceptions=False); c.post("/api/auth/login",json={"username":"sample-edge","password":"sample-data-only-1"}).raise_for_status()
hold=sqlite3.connect(os.environ["GYM_DATABASE_PATH"],isolation_level=None,check_same_thread=False); hold.execute("BEGIN IMMEDIATE")
for name,method,path,body in (("setting","PUT","/api/workout-auto-save",{"after_minutes":705}),("weigh-in","POST","/api/body-measurements",{"measurement_date":"2026-12-01","weight_kg":80})):
    t=time.perf_counter(); r=c.request(method,path,json=body); print("today",name,r.status_code,r.text[:80],f"{time.perf_counter()-t:.1f} s")
hold.execute("ROLLBACK"); r=c.put("/api/workout-auto-save",json={"after_minutes":705}); print("after the lock is free:",r.status_code)
