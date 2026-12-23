from inproc import *
import cProfile,pstats,io, time as tm
from datetime import date
import app.tracker as t, app.tracker_csv as tc
from app.models import *
db=SessionLocal(); h=user(db); 
since=date(int(sys.argv[1]),1,1)
ws=list(db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id==h.id,TrainingWorkout.workout_date>=since).options(*t.workout_options()).order_by(TrainingWorkout.workout_date)))
raw=tc.export_workouts(ws,[]).encode("utf-8-sig"); db.close()
db=SessionLocal(); n=user(db,"sample-new"); print(len(ws),"workouts",len(raw)//1024,"KB")
def T(name,f):
    a=tm.process_time(); r=f(); print(f"{name}: {(tm.process_time()-a)*1000:.0f} ms"); return r
plan=T("plan",lambda:t.plan_import(db,n.id,raw,source="gym",weight_unit="kg",distance_unit="km",exercise_mappings={}))
p=cProfile.Profile() if len(sys.argv)>2 else None
if p: p.enable()
s=T("import_workouts",lambda:t.import_workouts(db,n.id,raw,plan=plan,on_workout=t.sync_workout_cardio_sessions,batch=ImportBatch(user_id=n.id,file_name="x",source="gym")))
if p:
    p.disable(); o=io.StringIO(); pstats.Stats(p,stream=o).sort_stats("cumtime").print_stats(45); print("\n".join(l[:150] for l in o.getvalue().splitlines()[4:]))
T("rebuild",lambda:t.rebuild_personal_records(db,n.id)); T("commit",db.commit) if False else db.rollback()
print(s)
