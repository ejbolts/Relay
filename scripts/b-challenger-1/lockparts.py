# E2b. Where an import's time goes, and how much of it needs the write lock. One of my cores, processor time (so not the wait of a busy machine).
from inproc import *
import datetime as dt, app.tracker as tr, app.tracker_csv as tc, app.training_metrics as tm, io, time
from fastapi.testclient import TestClient
c=TestClient(main.app); c.post("/api/auth/login",json={"username":"sample-heavy","password":"sample-data-only-1"}).raise_for_status()
T=dt.date.today(); p=time.process_time
for days in (365,5000):
    raw=c.get("/api/workouts/export.csv",params={"start_date":str(T-dt.timedelta(days=days)),"end_date":str(T)}).content
    db=SessionLocal(); u=user(db,"sample-new"); a=p(); plan=tc.plan_import(db,u.id,raw); b=p(); tr.check_import_plan(db,u,tr.load_account_limits(db,tr.get_settings()) if hasattr(tr,"get_settings") else tr.load_account_limits(db,main.app.state.settings),plan); x=p()
    tc.import_workouts(db,u.id,raw,plan=plan,on_workout=tr.sync_workout_cardio_sessions,batch=ImportBatch(user_id=u.id,file_name="x",source="gym")); d=p(); tm.rebuild_personal_records(db,u.id); e=p(); db.commit(); f=p()
    n=db.execute(text("select count(*) from training_workouts where user_id=:u"),{"u":u.id}).scalar()
    print(f"{days} days: {n} workouts, {len(raw)//1024} KB. plan {b-a:.2f} s, checks {x-b:.2f}, write rows {d-x:.2f}, records {e-d:.2f}, commit {f-e:.2f}; plan is {100*(b-a)/(f-a):.0f}% of the lock time",flush=True); db.close()
    c2=TestClient(main.app); c2.post("/api/auth/login",json={"username":"sample-new","password":"sample-data-only-1"})
    db=SessionLocal(); u=user(db,"sample-new"); [db.delete(w) for w in db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id==u.id))]; db.commit(); db.close()
