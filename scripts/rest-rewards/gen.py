"""Random accounts, written and read by the BASE code. Half opened Relay along the way (rows stored, some
wear a border), half never did (their rows are removed again after noting what the base would have shown)."""
import env, random, uuid, json, sys
from datetime import date, datetime, timedelta
from app.accounts import create_user
from app.config import get_settings
from app.database import SessionLocal, Base, engine
from app.models import *
from app.profile_borders import borders_for
from app.training_metrics import set_setting
from sqlalchemy import select, delete
from collections import Counter
N=int(sys.argv[1]); R=random.Random(20261223); TODAY=date(2026,12,23); out={}
CHANGED=('seven-straight','locked-in','hundred-days','monday-club','iron-habit','iron-legion','four-seasons')
Base.metadata.create_all(engine)
with SessionLocal() as db:
    for i in range(N):
        name=f'sample-h{i:03d}'
        u=create_user(db,get_settings(),username=name,display_name=name,password='sample-data-only-1')
        db.flush(); uid=u.id
        if R.random()<.4: set_setting(db,uid,'week_start',R.choice(['sunday','saturday']))
        start=TODAY-timedelta(days=R.choice((60,200,400,800,1100)))
        weigh=R.random()<.4; card=R.random()<.4; day=start; p=.5
        while day<=TODAY:
            stretch=R.choice((20,60,120,200)); p=R.choice((0,.3,.45,.6,.75,.9,.985,1.0,1.0)); mon=R.random()<.5
            for _ in range(stretch):
                if day>TODAY: break
                late=R.random()<.03; saved=datetime(day.year,day.month,day.day,19)+timedelta(days=R.randrange(3,9) if late else 0)
                if R.random()<p or (p and mon and day.weekday()==0):
                    if card and R.random()<.3:
                        db.add(CardioSession(user_id=uid,session_date=day,activity_type='Run',duration_minutes=30,distance_km=5,created_at=saved))
                    else:
                        db.add(TrainingWorkout(user_id=uid,client_session_id=str(uuid.UUID(int=R.getrandbits(128),version=4)),name='W',workout_date=day,category=WorkoutCategory.FULL_BODY,duration_minutes=50,created_at=saved,is_sample=R.random()<.03))
                elif p and weigh and R.random()<.7:
                    db.add(BodyMeasurement(user_id=uid,measurement_date=day,weight_kg=80,created_at=datetime(day.year,day.month,day.day,8)))
                day+=timedelta(days=1)
        db.commit()
        opened=R.random()<.5
        if opened:
            # opened now and then: rows keep the date they got then
            for back in (90,20): borders_for(db,u,TODAY-timedelta(days=back))
        c=borders_for(db,u,TODAY)
        held=[b.key for b in c.borders if b.unlocked]
        if opened and held:
            pick=[k for k in held if k in CHANGED] or held
            u.profile_border=R.choice(pick); db.commit()
            c=borders_for(db,u,TODAY)
        out[name]=dict(opened=opened,worn=c.selected,
            held={b.key:[str(b.unlocked_on),b.unlocked_workout_id] for b in c.borders if b.unlocked},
            locked={b.key:[b.progress.current,b.streak.best if b.streak else None] for b in c.borders if not b.unlocked and b.progress})
        if not opened:
            db.execute(delete(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id==uid)); db.commit()
json.dump(out,open('old.json','w'))
print('opened',sum(v['opened'] for v in out.values()),Counter(k for v in out.values() for k in v['held'] if k in CHANGED))
