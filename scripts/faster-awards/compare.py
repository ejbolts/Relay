"""Random histories, awards of the base against the new code. compare.py <seed from> <to>
Runs in ./tree: my app package with the untouched base award modules beside it as _base_*."""
import os, sys, tempfile, random, json, collections, shutil, atexit
from datetime import date, datetime, timedelta, time, UTC
from uuid import UUID
D=tempfile.mkdtemp(prefix="fa-cmp-"); atexit.register(shutil.rmtree, D, True)
for k in [k for k in os.environ if k.startswith("GYM_")]: del os.environ[k]
os.environ.update(GYM_DATA_DIR=D, GYM_DATABASE_PATH=D+"/r.db", GYM_SEED_SAMPLE_DATA="false", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=D+"/v.pem", GYM_YOUTUBE_MOCK_MODE="true")
ROOT="/tmp/relay-review/faster-awards/tree"; os.chdir(ROOT); sys.path.insert(0,ROOT+"/backend"); sys.dont_write_bytecode=True
import logging, warnings; warnings.simplefilter("ignore"); logging.disable(logging.CRITICAL)
from sqlalchemy import select, delete, func
import app.main
from app.database import Base, SessionLocal, engine
from app.models import *
import app.training_metrics as tm, app.profile_borders as pb, app.profile_badges as bd, app.border_impact as bi
import app._base_profile_borders as pb0, app._base_profile_badges as bd0, app._base_border_impact as bi0
from app.training_metrics import set_setting
Base.metadata.create_all(engine)
T=date.today(); MUT=os.environ.get("MUT")
if MUT=="kg":   # the comparison must notice a lost set
    real=pb.read_lifting
    def cut(*a):
        r=real(*a); return r._replace(lifted=r.lifted[:-1])
    pb.read_lifting=cut
if MUT=="lift":
    real=pb.read_lifting
    def cut(*a):
        r=real(*a); return r._replace(lifts=r.lifts[1:])
    pb.read_lifting=cut
if MUT=="records":
    real=bi.replay_workouts; bi.replay_workouts=lambda *a,**k: real(*a,**k)[1:]
held=collections.Counter()
EX=[("Barbell Bench Press","S","push","Chest","Barbell"),("Back Squat","S","lower","Quadriceps","Barbell"),("Deadlift","S","pull","Hamstrings","Barbell"),("Sumo Deadlift","S","pull","Glutes","Barbell"),("Military Press","S","push","Shoulders","Barbell"),("Pull-up","S","pull","Lats","Bodyweight"),("Chin Ups","S","pull","Biceps","Bodyweight"),("Dips","S","push","Triceps","Body weight"),("Leg Press","S","lower","Quadriceps","Machine"),("Cable Row","S","pull","Mid / Upper Back","Cable"),("Treadmill Run","C","cardio","","Machine"),("Rowing Machine","C","cardio","","Machine")]
def account(db,rng,n):
    u=User(username=f"u{n}",display_name="U",password_hash="x",sex=rng.choice([None,"male","female","male","female"])); db.add(u); db.flush(); uid=u.id; ex=[]
    for name,kind,cat,mg,eq in EX:
        e=Exercise(user_id=uid,name=name,kind=ExerciseKind.STRENGTH if kind=="S" else ExerciseKind.CARDIO,category=WorkoutCategory[cat.upper()],muscle_group=mg,equipment=eq); db.add(e); ex.append(e)
    if rng.random()<.5: set_setting(db,uid,"preferred_weight_unit","lb")
    if rng.random()<.3: set_setting(db,uid,"week_start","sunday")
    span=rng.choice([20,120,900]); day=lambda:T-timedelta(days=rng.randint(-2,span))
    for d in {day() for _ in range(rng.randint(0,14))}: db.add(BodyMeasurement(user_id=uid,measurement_date=d,weight_kg=round(rng.uniform(55,95),1),is_sample=rng.random()<.1,created_at=datetime.combine(d,time(8),UTC)+timedelta(days=rng.choice([0,0,0,6]))))
    for w in range(rng.choice([3,12,40,90])): add_workout(db,rng,uid,ex,day())
    db.flush()
    ws=list(db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id==uid)))
    if rng.random()<.5: db.add(ImportBatch(user_id=uid,file_name="x.csv",source="strong",workout_ids=[w.id for w in ws if rng.random()<.25],measurements=[]))
    for w in ws:  # cardio a workout created, and cardio of its own
        if any(m.exercise.kind==ExerciseKind.CARDIO for m in w.movements) and rng.random()<.8: db.add(CardioSession(user_id=uid,session_date=w.workout_date,created_at=w.created_at,source_workout_id=w.id,source_movement_index=0,activity_type=rng.choice(["Running","Rowing"]),duration_minutes=rng.randint(5,90),distance_km=rng.choice([None,2,5,7,12])))
    for _ in range(rng.randint(0,8)):
        d=day(); db.add(CardioSession(user_id=uid,session_date=d,created_at=datetime.combine(d,time(9),UTC)+timedelta(days=rng.choice([0,0,4])),activity_type=rng.choice(["Running","Walking","Cycling"]),duration_minutes=rng.randint(10,120),distance_km=rng.choice([None,3,5,10,22])))
    if rng.random()<.5:
        s=T-timedelta(days=rng.randint(0,60)); fam=rng.choice([f for f in bd.CHALLENGES]); key=next(b.key for b in bd.BADGES if b.family==fam)
        db.add(ProfileChallengeRun(user_id=uid,badge_key=key,started_on=s,ends_on=s+timedelta(days=30)))
    db.flush()
    if rng.random()<.5:  # land exactly on 200 or 1,000 tonnes
        target=rng.choice([200,1000])*1000; d=T-timedelta(days=rng.randint(0,15)); left=target-pb0.load_border_history(db,u,T).stats_on(T).values["tonnes"]*1000
        if left>0:
            w=TrainingWorkout(user_id=uid,name="Top up",workout_date=d,category=WorkoutCategory.PUSH,created_at=datetime.combine(d,time(20),UTC)); m=WorkoutMovement(exercise=ex[8],order_index=0); w.movements.append(m); i=0
            while left>0:
                kg=rng.choice([612.35,333.3,787.7,100.1]); reps=rng.randint(10,30)
                if kg*reps>left: kg,reps=left,1
                m.sets.append(WorkoutSet(order_index=i,weight_kg=kg,reps=reps,completed=True)); left-=kg*reps; i+=1
            db.add(w); db.flush(); held["exactly on a tonnes target"]+=1
    return u,ex,day
def add_workout(db,rng,uid,ex,d):
    saved=datetime.combine(d,time(rng.randint(5,20)),UTC)+timedelta(days=rng.choice([0,0,0,0,5]),seconds=rng.randint(0,2))
    start=rng.choice([None,time(5),time(12),time(22)])
    w=TrainingWorkout(user_id=uid,name="W",workout_date=d,category=WorkoutCategory.PUSH,is_sample=rng.random()<.08,duration_minutes=rng.choice([None,0,45,60,75]),start_time=start,end_time=start and time(23),created_at=saved)
    for i,e in enumerate(rng.choice(ex) for _ in range(rng.randint(0,6))):
        m=WorkoutMovement(exercise=e,order_index=i)
        for s in range(rng.randint(0,4)):
            if e.kind==ExerciseKind.CARDIO: m.sets.append(WorkoutSet(order_index=s,duration_seconds=rng.choice([None,600,1200,1800,2400]),distance_km=rng.choice([None,1,3,5,10]),completed=rng.random()<.9,warmup=rng.random()<.1))
            else: m.sets.append(WorkoutSet(order_index=s,weight_kg=rng.choice([None,0,20,40,60,61.23496995,80,100,102.05828325,140,190.5]),reps=rng.choice([None,0,1,3,5,8,12,31]),bodyweight_kg=rng.choice([None,None,None,0,75.5,82]),completed=rng.random()<.9,warmup=rng.random()<.1,set_type=rng.choice([SetType.NORMAL]*4+[SetType.WARMUP,SetType.DROP]),failed=rng.random()<.15,target_reps=rng.choice([None,5])))
        w.movements.append(m)
    db.add(w); db.flush(); return w
n=collections.Counter(); bad=collections.Counter(); first={}; far=[0.0]
def check(what,new,old,seed):
    n[what]+=1
    if new!=old:
        bad[what]+=1; first.setdefault(what,seed)
        if os.environ.get("SHOW"):
            a,b=json.dumps(new,default=str,indent=0,sort_keys=True).split("\n"),json.dumps(old,default=str,indent=0,sort_keys=True).split("\n")
            print("seed",seed,what,[(x,y) for x,y in zip(a,b) if x!=y][:4],len(a),len(b),flush=True)
def rows(db,uid): return sorted(map(tuple,db.execute(select(ProfileBorderUnlock.border_key,ProfileBorderUnlock.unlocked_on).where(ProfileBorderUnlock.user_id==uid))))+sorted(map(tuple,db.execute(select(ProfileBadgeUnlock.badge_key,ProfileBadgeUnlock.earned_on).where(ProfileBadgeUnlock.user_id==uid))))
def collection(db,u,borders,badges):
    """What the collection shows and what it stores, undone afterwards."""
    with db.begin_nested() as point:
        out={"borders":borders.borders_for(db,u,T).model_dump(mode="json"),"badges":badges.badges_for(db,u,T).model_dump(mode="json")}; db.flush(); out["rows"]=rows(db,u.id); out["worn"]=u.profile_border; point.rollback()
    db.expire(u); return out
def numbers(db,u,mod,day):
    h=mod.load_border_history(db,u,day); out=[]
    for through in (day,day-timedelta(days=9),day-timedelta(days=200)):
        s=h.stats_on(through); v=dict(s.values); out.append((v.pop("tonnes"),v,{k:x.model_dump() for k,x in s.streaks.items()},sorted(s.activity,key=str),h.dates(),h.set_body_weights,sorted((a,sorted(b)) for a,b in h.region_days)))
    return out
for seed in range(int(sys.argv[1]),int(sys.argv[2])):
    rng=random.Random(seed); db=SessionLocal(); u,ex,day=account(db,rng,seed); uid=u.id; db.commit=db.flush
    tm.rebuild_personal_records(db,uid); db.flush()
    for d in (T,T-timedelta(days=30)):
        new,old=numbers(db,u,pb,d),numbers(db,u,pb0,d)
        far[0]=max([far[0],*(abs(a[0]-b[0])*1000 for a,b in zip(new,old))]); check("stats",[x[1:] for x in new],[x[1:] for x in old],seed)
    old=collection(db,u,pb0,bd0); check("collection, first look",collection(db,u,pb,bd),old,seed); held["borders"]+=sum(b["unlocked"] for b in old["borders"]["borders"]); held["rows stored"]+=len(old["rows"]); held["tonnes borders"]+=sum(k in ("whale-lifter","million-kilo") for k,_ in old["rows"])
    # Everything the base stored, one border worn: the new code keeps every row and date.
    pb0.borders_for(db,u,T); bd0.badges_for(db,u,T); mine=[k for k,_ in rows(db,uid) if pb.find_border(k)]; u.profile_border=rng.choice(mine) if mine else None; db.flush(); before=rows(db,uid)
    got=collection(db,u,pb,bd); check("collection, stored unlocks",got,collection(db,u,pb0,bd0),seed); check("rows and dates kept",got["rows"],before,seed)
    ws=list(db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id==uid)))
    for w in rng.sample(ws,min(3,len(ws))):
        a,b=bi.border_impact(db,u,w).model_dump(),bi0.border_impact(db,u,w).model_dump(); check("delete warning",a,b,seed); held["lost in a warning"]+=len(b["borders"])+len(b["badges"])
        xs={m.exercise_id for m in w.movements}
        if xs: f=lambda r:[sorted(r[0]),sorted(r[1]),sorted(r[2])]; check("records without it",f(bi.records_without(db,uid,w,xs,T)),f(bi0.records_without(db,uid,w,xs,T)),seed)
    # Then really delete one: both agree again.
    if ws:
        w=rng.choice(ws); xs={m.exercise_id for m in w.movements}; db.delete(w); db.flush(); tm.rebuild_personal_records(db,uid,xs); db.flush(); db.expire_all(); check("collection after a delete",collection(db,u,pb,bd),collection(db,u,pb0,bd0),seed)
    db.rollback(); db.close()
print("MUTATED "+MUT if MUT else "","seeds",sys.argv[1:3],"largest difference in kilos lifted",far[0],"in play",dict(held)); [print(f"  {k:28s} {n[k]:5d} checks, {bad[k]} different"+(f", first seed {first[k]}" if k in first else "")) for k in n]
