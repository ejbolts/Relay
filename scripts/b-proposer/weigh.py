# weigh-in saves: stored records after the scoped refresh equal a full rebuild; and how long the refresh takes
from inproc import *
import time as _time
import random
from datetime import date,timedelta
from app.training_metrics import *
import app.training_metrics as tm
random.seed(5)
def recs(db,uid): return sorted((r.exercise_id,r.workout_id,r.set_id,str(r.achieved_date),str(r.record_type),r.value,r.unit,r.normalized_weight,r.formula) for r in db.execute(select(PersonalRecord.__table__).where(PersonalRecord.user_id==uid)))
def key(l): return [tuple("" if x is None else x for x in r[:5])+tuple(str(x) for x in r[5:]) for r in l]
for name in ("sample-heavy","sample-regular","sample-edge"):
    db=SessionLocal(); u=user(db,name); uid=u.id; bad=0; ts=[]; n=0
    days=[date.today()]+[date.today()-timedelta(days=random.randrange(0,1500 if name=="sample-heavy" else 120)) for _ in range(14)]
    for d in days:
        m=db.scalar(select(BodyMeasurement).where(BodyMeasurement.user_id==uid,BodyMeasurement.measurement_date==d))
        op=random.choice(["set","del"]) if m else "new"
        if op=="del": db.delete(m)
        elif op=="set": m.weight_kg=round(m.weight_kg*random.uniform(.8,1.2),1)
        else: db.add(BodyMeasurement(user_id=uid,measurement_date=d,weight_kg=round(random.uniform(55,110),1)))
        db.flush(); a=_time.process_time(); tm.refresh_records_after_weigh_in(db,uid,d); ts.append((_time.process_time()-a)*1000); db.flush()
        got=key(recs(db,uid)); rebuild_personal_records(db,uid); db.flush(); want=key(recs(db,uid)); n+=1
        if sorted(got)!=sorted(want): bad+=1
    db.rollback(); print(name,"checks",n,"different",bad,"refresh ms first(today)",round(ts[0]),"median",round(sorted(ts)[len(ts)//2]),"max",round(max(ts)))
