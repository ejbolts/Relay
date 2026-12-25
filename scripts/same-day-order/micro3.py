import os,sys,shutil,tempfile
tmp=tempfile.mkdtemp(); shutil.copy('/tmp/relay-sample/relay.db',tmp+'/relay.db')
os.environ.update(GYM_DATA_DIR=tmp,GYM_DATABASE_PATH=tmp+'/relay.db'); sys.path.insert(0,'/home/user/wt/same-day-order/backend')
from sqlalchemy import text,select
from operator import attrgetter
from app.database import SessionLocal
from app.models import TrainingWorkout as T
from app import workout_order as wo
import time
def t(name,f,n=60):
    ts=[]
    for _ in range(n):
        a=time.process_time(); f(); ts.append((time.process_time()-a)*1000)
    print(f'{name:42} {min(ts):.2f} {sorted(ts)[n//2]:.2f}')
db=SessionLocal(); uid=db.execute(text('select user_id from training_workouts group by 1 order by count(*) desc limit 1')).scalar(); c=db.connection()
old=lambda: c.execute(select(T.id,T.name,T.workout_date,T.category,T.workout_type_id,T.duration_minutes).where(T.user_id==uid).order_by(T.workout_date.desc(),T.created_at.desc())).all()
new=lambda *o: c.execute(select(*wo.ORDER_COLUMNS,T.name,T.category,T.workout_type_id,T.duration_minutes).where(T.user_id==uid).order_by(*o)).all()
t('old query',old); t('new query, no order',new); t('new query, sql order',lambda:new(*wo.LAST_SAVED_FIRST))
rows=new(); done=new(*wo.LAST_SAVED_FIRST)
t('newest_first',lambda:wo.newest_first(rows)); t('newest_first of sorted',lambda:wo.newest_first(done))
g=attrgetter('workout_date','created_at','id'); t('sort attrgetter',lambda:sorted(rows,key=g)); t('sort _as_saved',lambda:sorted(rows,key=wo._as_saved))
db.close(); shutil.rmtree(tmp)
