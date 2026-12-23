from inproc import *
import cProfile, pstats, time as tm
import app.border_impact as bi, app.tracker as t
db=SessionLocal(); u=user(db); ids=list(db.scalars(select(TrainingWorkout.id).where(TrainingWorkout.user_id==u.id).order_by(TrainingWorkout.workout_date.desc())))
ts=[]
for i in (0,1,2,3,4):
    db.close(); db=SessionLocal(); u=user(db); w=t.load_workout(db,u.id,ids[i]); a=tm.process_time(); bi.border_impact(db,u,w); ts.append(round((tm.process_time()-a)*1000))
print(ts)
p=cProfile.Profile(); p.enable(); bi.border_impact(db,u,t.load_workout(db,u.id,ids[7])); p.disable(); pstats.Stats(p).sort_stats("cumtime").print_stats(45)
