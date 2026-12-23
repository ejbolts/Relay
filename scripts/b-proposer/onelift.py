from inproc import *
import sys, time as _time, json, hashlib, app.tracker as t
out={}
for name in ("sample-heavy","sample-regular","sample-edge"):
    db=SessionLocal(); u=user(db,name); ts=[];tw=[]
    ex=sorted(set(db.scalars(select(WorkoutMovement.exercise_id).join(TrainingWorkout).where(TrainingWorkout.user_id==u.id))))[:14]
    ws=list(db.scalars(select(TrainingWorkout.id).where(TrainingWorkout.user_id==u.id).order_by(TrainingWorkout.workout_date.desc(),TrainingWorkout.id)))[::max(1,1652//14)][:14]
    for e in ex:
        a=_time.process_time(); r=t.personal_records(db,u,e,None,True,True); ts.append((_time.process_time()-a)*1000); out[name+e]=[x.model_dump(mode="json") for x in r]
    for w in ws:
        a=_time.process_time(); r=t.personal_records(db,u,None,w,True,True); tw.append((_time.process_time()-a)*1000); out[name+w]=[x.model_dump(mode="json") for x in r]
    m=lambda l:(round(sorted(l)[0]),round(sorted(l)[len(l)//2]),round(sorted(l)[-1])) if l else None
    print(name,"one lift ms",m(ts),"n",len(ts),"one workout ms",m(tw),"n",len(tw),"records",sum(map(len,out.values())))
json.dump(out,open(sys.argv[1],"w"),sort_keys=True,indent=0)
