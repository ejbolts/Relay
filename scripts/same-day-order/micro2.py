import os,sys,shutil,tempfile
tmp=tempfile.mkdtemp(); shutil.copy('/tmp/relay-sample/relay.db',tmp+'/relay.db')
os.environ.update(GYM_DATA_DIR=tmp,GYM_DATABASE_PATH=tmp+'/relay.db'); sys.path.insert(0,'/home/user/wt/same-day-order/backend')
from sqlalchemy import text,select
from app.database import SessionLocal
from app.models import TrainingWorkout
import time
from app import workout_order as wo, tracker
def t(name,f,n=30):
    ts=[]
    for _ in range(n):
        with SessionLocal() as db:
            db.execute(text('select 1')); a=time.process_time(); f(db); ts.append((time.process_time()-a)*1000)
    print(f'{name:30} {min(ts):.2f} {sorted(ts)[n//2]:.2f}')
with SessionLocal() as db:
    uid=db.execute(text('select user_id from training_workouts group by 1 order by count(*) desc limit 1')).scalar()
own=TrainingWorkout.user_id==uid
q=lambda *c: select(*c).where(own).order_by(*wo.LAST_SAVED_FIRST).limit(10)
with SessionLocal() as db: ids=db.scalars(q(TrainingWorkout.id)).all()
t('ids',lambda db: db.scalars(q(TrainingWorkout.id)).all())
t('in_order',lambda db: wo.in_order(db,ids,own))
t('by id',lambda db: tracker.workouts_by_id(db,ids))
t('one query, as before',lambda db: list(db.scalars(q(TrainingWorkout).options(*tracker.workout_options()))))

from sqlalchemy import and_, tuple_
from sqlalchemy.orm import aliased
_shown=aliased(TrainingWorkout)
def sql(db,shown,distinct=True,fetch=True):
    q=select(TrainingWorkout.user_id,*wo.ORDER_COLUMNS).join(shown,and_(shown.user_id==TrainingWorkout.user_id,shown.workout_date==TrainingWorkout.workout_date)).where(shown.id.in_(ids),own)
    if distinct: q=q.distinct()
    return db.execute(q).all()
import tempfile
t('new alias',lambda db: sql(db,aliased(TrainingWorkout)))
t('one alias',lambda db: sql(db,_shown))
t('one alias, not distinct',lambda db: sql(db,_shown,False))
t0=TrainingWorkout.__table__; t1=t0.alias('shown'); cols=[t0.c.user_id,t0.c.id,t0.c.workout_date,t0.c.start_time,t0.c.created_at]
from sqlalchemy import exists
def days(db):
    d=db.execute(select(TrainingWorkout.user_id,TrainingWorkout.workout_date).where(TrainingWorkout.id.in_(ids)).distinct()).all()
    return db.execute(select(TrainingWorkout.user_id,*wo.ORDER_COLUMNS).where(tuple_(TrainingWorkout.user_id,TrainingWorkout.workout_date).in_(d),own)).all()
t('two queries',days)
shutil.rmtree(tmp)
