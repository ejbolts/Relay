# cardio create: the stored records after rebuilding only the cardio exercise equal a full rebuild
from inproc import *
import time as _time
from datetime import date
import app.training_metrics as tm
def recs(db,uid): return sorted(tuple(str(x) for x in r) for r in db.execute(select(PersonalRecord.exercise_id,PersonalRecord.workout_id,PersonalRecord.set_id,PersonalRecord.achieved_date,PersonalRecord.record_type,PersonalRecord.value,PersonalRecord.unit).where(PersonalRecord.user_id==uid)))
for name in ("sample-heavy","sample-regular","sample-edge"):
    db=SessionLocal(); uid=user(db,name).id
    ex=[e.id for e in db.scalars(select(Exercise).where(Exercise.user_id==uid)) if str(e.kind).lower().endswith("cardio")]
    ts=[];tf=[];bad=0
    for e in ex[:6]:
        a=_time.process_time(); tm.rebuild_personal_records(db,uid,{e}); db.flush(); ts.append((_time.process_time()-a)*1000); got=recs(db,uid)
        a=_time.process_time(); tm.rebuild_personal_records(db,uid); db.flush(); tf.append((_time.process_time()-a)*1000)
        bad+=got!=recs(db,uid)
    db.rollback(); print(name,"cardio exercises",len(ex),"different",bad,"scoped ms",[round(x) for x in sorted(ts)],"full ms",[round(x) for x in sorted(tf)])
