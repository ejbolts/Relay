import sys, os, time, shutil, tempfile
tmp = tempfile.mkdtemp(); shutil.copy('/tmp/relay-sample/relay.db', tmp + '/relay.db')
os.environ.update(GYM_DATA_DIR=tmp, GYM_DATABASE_PATH=tmp + '/relay.db', GYM_SEED_SAMPLE_DATA='false')
sys.path.insert(0, '/home/user/wt/same-day-order/backend')
from sqlalchemy import select, func
from app.database import SessionLocal
from app.models import TrainingWorkout as T
from app.workout_order import ORDER_COLUMNS, newest_first
def best(f, n=30):
    o=[]
    for _ in range(n):
        a=time.process_time(); r=f(); o.append(time.process_time()-a)
    return round(min(o)*1000,2)
with SessionLocal() as db:
    uid = db.execute(select(T.user_id).group_by(T.user_id).order_by(func.count().desc())).scalars().first()
    c=db.connection()
    old=select(T.id,T.name,T.workout_date,T.category,T.workout_type_id,T.duration_minutes).where(T.user_id==uid).order_by(T.workout_date.desc(),T.created_at.desc())
    new=select(*ORDER_COLUMNS,T.name,T.category,T.workout_type_id,T.duration_minutes).where(T.user_id==uid)
    light=select(*ORDER_COLUMNS).where(T.user_id==uid)
    print('old', best(lambda: c.execute(old).all()), 'new', best(lambda: c.execute(new).all()), 'light', best(lambda: c.execute(light).all()))
    rows=c.execute(new).all(); print('newest_first', best(lambda: newest_first(rows)), len(rows))
    r2=rows[::-1]; print('reversed in', best(lambda: newest_first(r2)))
    print('sort key only', best(lambda: sorted(rows,key=lambda w:(w.workout_date,w.created_at.replace(tzinfo=None),w.id))))
    seen=db.scalars(select(T).where(T.user_id==uid)).all(); print('orm', best(lambda: newest_first(seen)))
shutil.rmtree(tmp)
