import os,sys
d='/tmp/relay-review/same-day-order/splitdb'
os.environ.update(GYM_DATA_DIR=d,GYM_DATABASE_PATH=d+'/relay.db',GYM_SEED_SAMPLE_DATA='false')
sys.path.insert(0,'/home/user/wt/same-day-order/backend')
from datetime import date,timedelta
from sqlalchemy import select
from app.database import SessionLocal
from app.models import User,TrainingWorkout as W
from app import training_split as t, workout_order as o
def old(db,u,a,b):
    return [(d,x or c.value) for d,x,c in db.execute(select(W.workout_date,W.workout_type_id,W.category).where(W.user_id==u,W.is_sample.is_(False),W.workout_date>=a,W.workout_date<=b).order_by(W.workout_date,W.start_time,W.created_at))]
new=t.logged_split_workouts
today=date.today()
with SessionLocal() as db:
    n=diff=moved=splits=0
    for u in db.scalars(select(User)):
        a,b=old(db,u.id,date(2000,1,1),today),new(db,u.id,date(2000,1,1),today)
        n+=len(a); days=len({x[0] for x,y in zip(a,b) if x!=y}); diff+=days
        s=t.saved_training_split(db,u.id)
        if s:
            splits+=1
            t.logged_split_workouts=old; r1=t.split_read(db,u.id,s,today)
            t.logged_split_workouts=new; r2=t.split_read(db,u.id,s,today)
            moved+=r1!=r2
            if r1!=r2 or days: print(u.username,s.progression,days,r1.next_step,r2.next_step)
    print('workouts',n,'days in another order',diff,'splits',splits,'moved',moved)
