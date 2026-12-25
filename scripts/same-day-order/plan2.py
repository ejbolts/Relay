import os,sys,shutil,tempfile
tmp=tempfile.mkdtemp(); shutil.copy('/tmp/relay-heavy/relay.db',tmp+'/relay.db')
os.environ.update(GYM_DATA_DIR=tmp,GYM_DATABASE_PATH=tmp+'/relay.db'); sys.path.insert(0,'/home/user/wt/same-day-order/backend')
from sqlalchemy import event,text,select
from app.database import SessionLocal,engine
from app.models import *
from app import workout_order, tracker
seen=[]
event.listen(engine,'before_cursor_execute',lambda c,cur,s,p,ctx,m: seen.append((s,p)))
with SessionLocal() as db:
    uid=db.execute(text('select user_id from training_workouts group by 1 order by count(*) desc limit 1')).scalar()
    ids=db.scalars(select(TrainingWorkout.id).where(TrainingWorkout.user_id==uid).order_by(*workout_order.LAST_SAVED_FIRST).limit(10)).all()
    workout_order.in_order(db,ids,TrainingWorkout.is_sample.is_(False))
    ex=db.scalar(select(WorkoutMovement.exercise_id).join(TrainingWorkout).where(TrainingWorkout.user_id==uid))
    tracker.last_used_machine_photos(ex,db,db.get(User,uid))
    for s,p in seen[1:]:
        if 'training_workouts' in s:
            print([r[3] for r in db.connection().exec_driver_sql('explain query plan '+s,p)])
shutil.rmtree(tmp)
