# E2c. What the writing part of an import spends its processor time on.
from inproc import *
import datetime as dt, app.tracker as tr, app.tracker_csv as tc, cProfile, pstats, time
from fastapi.testclient import TestClient
c=TestClient(main.app); c.post("/api/auth/login",json={"username":"sample-heavy","password":"sample-data-only-1"}).raise_for_status()
T=dt.date.today(); raw=c.get("/api/workouts/export.csv",params={"start_date":str(T-dt.timedelta(days=365)),"end_date":str(T)}).content
db=SessionLocal(); u=user(db,"sample-new"); plan=tc.plan_import(db,u.id,raw)
f=cProfile.Profile(); f.enable(); tc.import_workouts(db,u.id,raw,plan=plan,on_workout=tr.sync_workout_cardio_sessions,batch=ImportBatch(user_id=u.id,file_name="x",source="gym")); db.flush(); f.disable(); db.rollback()
s=pstats.Stats(f); s.sort_stats("cumulative").print_stats(38)
