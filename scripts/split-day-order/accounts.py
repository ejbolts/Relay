"""Every sample account: its own split and six usual ones, day by day, old server against new."""
import os,sys,shutil,tempfile,importlib.util
from datetime import date,timedelta
from collections import Counter
HERE='/tmp/relay-review/split-day-order'; d=tempfile.mkdtemp(prefix='relay-split-'); shutil.copytree('/tmp/relay-sample',d,dirs_exist_ok=True)
os.environ.update(GYM_DATA_DIR=d,GYM_DATABASE_PATH=d+'/relay.db',GYM_SEED_SAMPLE_DATA='false'); sys.path[:0]=['/home/user/wt/split-day-order/backend',HERE]
from sqlalchemy import select
from app.database import SessionLocal; from app.models import User
from app.tracker_schemas import TrainingSplit; import app.training_split as new
spec=importlib.util.spec_from_file_location('app.training_split_old',HERE+'/training_split_old.py'); old=importlib.util.module_from_spec(spec); spec.loader.exec_module(old)
USUAL=[['upper','lower',None],['push','pull','lower',None],['upper','cardio','lower'],['cardio','upper','lower'],['push','pull','lower','cardio'],['full_body','cardio']]
today=date.today(); f=lambda p:(p.step,p.next_date,p.missed) if p else None
from app.models import TrainingWorkout as W, WorkoutCategory
import random
r=random.Random(4)
for label,since in (('as shipped',new.UNTIMED_CAN_COUNT_LAST_FROM),('if it had always counted so',date(2000,1,1)),('with a run without a start time on half the lifting days, as shipped',new.UNTIMED_CAN_COUNT_LAST_FROM),('the same runs, counted so for the last 60 days',today-timedelta(days=60))):
    if label.startswith('with a run'):
        with SessionLocal() as db:
            for u,day in db.execute(select(W.user_id,W.workout_date).where(W.start_time.is_not(None)).distinct()).all():
                if r.random()<.5: db.add(W(user_id=u,name='Run',workout_date=day,category=WorkoutCategory.CARDIO))
            db.commit()
    new.UNTIMED_CAN_COUNT_LAST_FROM=since; c=Counter()
    with SessionLocal() as db:
        for u in db.scalars(select(User)):
            own=new.saved_training_split(db,u.id); a=old.split_read(db,u.id,own,today); b=new.split_read(db,u.id,own,today)
            c['own splits']+=own is not None; c['own splits that differ']+=a!=b
            for steps in USUAL:
                split=TrainingSplit(name='S',start_date=today-timedelta(days=120),steps=[{'workout_type_id':s} for s in steps])
                for k in range(121):
                    day=split.start_date+timedelta(days=k); x,y=(f(m.split_progress(db,u.id,split,day)) for m in (old,new))
                    c['days']+=1; c['days that differ']+=x!=y; c['of these, today']+=x!=y and k==120; c['of these, before the date']+=x!=y and day<since
    print(label,dict(c))
shutil.rmtree(d)
