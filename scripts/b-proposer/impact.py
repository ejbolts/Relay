from inproc import *
import time as _time
import json, random, app.border_impact as bi, app.tracker as t
from datetime import date
random.seed(3); out={}
for name in ("sample-heavy","sample-regular","sample-edge"):
    db=SessionLocal(); u=user(db,name); ids=[r for r in db.scalars(select(TrainingWorkout.id).where(TrainingWorkout.user_id==u.id).order_by(TrainingWorkout.workout_date,TrainingWorkout.id))]
    pick=sorted(set(random.sample(range(len(ids)),min(12,len(ids))))|{0,len(ids)-1})
    ts=[]
    for i in pick:
        db.close(); db=SessionLocal(); u=user(db,name); w=t.load_workout(db,u.id,ids[i]); a=_time.process_time(); r=bi.border_impact(db,u,w); ts.append((_time.process_time()-a)*1000); out[f"{name}/{i}"]=r.model_dump(mode="json")
    ts.sort(); print(name,"median ms",round(ts[len(ts)//2]),"min",round(ts[0]),"max",round(ts[-1]))
json.dump(out,open(sys.argv[1],"w"),indent=0,sort_keys=True)
