"""E3/E4: random histories, narrow answer against full answer. random_compare.py <seeds from> <to>
Runs in the prototype worktree; `_base_*` are the untouched base modules beside it."""
import os, sys, tempfile, random, json, collections, shutil, atexit
from datetime import date, datetime, timedelta, time, UTC
D=tempfile.mkdtemp(prefix="b-ch1r-"); atexit.register(shutil.rmtree, D, True)
for k in [k for k in os.environ if k.startswith("GYM_")]: del os.environ[k]
os.environ.update(GYM_DATA_DIR=D, GYM_DATABASE_PATH=D+"/r.db", GYM_SEED_SAMPLE_DATA="false", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=D+"/v.pem", GYM_YOUTUBE_MOCK_MODE="true")
ROOT="/home/user/wt/b-ch1"; os.chdir(ROOT); sys.path.insert(0,ROOT+"/backend"); sys.dont_write_bytecode=True
import logging, warnings; warnings.simplefilter("ignore"); logging.disable(logging.CRITICAL)
from sqlalchemy import select, delete, func
import app.main
from app.database import Base, SessionLocal, engine
from app.models import *
from app.models import movement_machine_photos
import app.tracker as tr, app.training_metrics as tm, app.border_impact as bi, app.profile_borders as pb, app.profile_badges as bd
import app._base_profile_borders as pb0, app._base_border_impact as bi0
from app.training_metrics import set_setting, get_setting
Base.metadata.create_all(engine)
SHOW=os.environ.get("SHOW"); MUT=os.environ.get("MUT"); T=date.today(); narrow=tm.replay_workouts
def cut(db,u,start,end=None,exercise_ids=None): return narrow(db,u,start,end,exercise_ids)[1:]
def full(db,u,start,end=None,exercise_ids=None): return narrow(db,u,start,end)
if MUT: tm.replay_workouts=cut; bi.replay_workouts=cut
TIES=os.environ.get("TIES","1")=="1"
def account(db,rng,n):
    u=User(username=f"u{n}",display_name="U",password_hash="x",sex=rng.choice([None,"male","female"])); db.add(u); db.flush(); uid=u.id
    ex=[]
    for name,kind,cat,mg,eq in [("Barbell Bench Press","S","push","Chest","Barbell"),("Back Squat","S","lower","Quadriceps","Barbell"),("Deadlift","S","pull","Hamstrings","Barbell"),("Pull-up","S","pull","Lats","Bodyweight"),("Dips","S","push","Triceps","Body weight"),("Leg Press","S","lower","Quadriceps","Machine"),("Side Bend","S","lower","Core",None),("Treadmill Run","C","cardio","","Machine"),("Rowing Machine","C","cardio","","Machine")]:
        e=Exercise(user_id=uid,name=name,kind=ExerciseKind.STRENGTH if kind=="S" else ExerciseKind.CARDIO,category=WorkoutCategory[cat.upper()] ,muscle_group=mg,equipment=eq); db.add(e); ex.append(e)
    db.flush(); press=ex[5]; photos=[]
    for i in range(3):
        p=MachinePhoto(user_id=uid,exercise_id=press.id,caption=f"m{i}",original_filename="a",full_filename=new_uuid(),thumbnail_filename=new_uuid(),file_size=1,width=1,height=1); db.add(p); photos.append(p)
    db.flush()
    if rng.random()<.4: photos[2].merged_into_id=photos[1].id
    if rng.random()<.7: set_setting(db,uid,f"weight_mapping:{press.id}",json.dumps({"enabled":True,"reference_machine_id":photos[0].id,"machines":{photos[1].id:[rng.choice([40,50]),50],photos[2].id:[80,50]}}))
    if rng.random()<.5: set_setting(db,uid,"preferred_weight_unit","lb")
    span=rng.choice([20,120,900])
    day=lambda:T-timedelta(days=rng.randint(-2,span))
    blocks=[{"id":new_uuid(),"name":f"B{i}","start_date":str(d)} for i,d in enumerate(sorted({day() for _ in range(rng.randint(0,3))}))]
    set_setting(db,uid,"training_blocks",json.dumps({"blocks":blocks,"fresh_starts":[str(day()) for _ in range(rng.randint(0,2))]}))
    for d in {day() for _ in range(rng.randint(0,12))}: db.add(BodyMeasurement(user_id=uid,measurement_date=d,weight_kg=round(rng.uniform(70,90),1),is_sample=rng.random()<.1,created_at=datetime.combine(d,time(8),UTC)))
    base=datetime(2026,1,1,tzinfo=UTC)
    for w in range(rng.randint(3,40)): add_workout(db,rng,uid,ex,photos,day(),base)
    db.flush(); return u,ex,photos,day,base
def add_workout(db,rng,uid,ex,photos,d,base):
    saved=(base+timedelta(seconds=rng.randint(0,3)) if TIES else datetime.combine(d,time(rng.randint(5,20)),UTC)+timedelta(days=rng.choice([0,0,0,5]),microseconds=rng.randint(0,999999)))
    w=TrainingWorkout(user_id=uid,name="W",workout_date=d,category=WorkoutCategory.PUSH,is_sample=rng.random()<.08,duration_minutes=rng.choice([None,0,45,60]),start_time=None,created_at=saved)
    for i in range(rng.randint(0,5)):
        e=rng.choice(ex); m=WorkoutMovement(exercise=e,order_index=i)
        for s in range(rng.randint(0,4)):
            if e.kind==ExerciseKind.CARDIO: m.sets.append(WorkoutSet(order_index=s,duration_seconds=rng.choice([None,600,1200,1800,2400]),distance_km=rng.choice([None,1,2.5,5,10]),completed=rng.random()<.9,warmup=rng.random()<.1))
            else: m.sets.append(WorkoutSet(order_index=s,weight_kg=rng.choice([None,0,20,40,60,60,61.23496995,80,100,102.05828325]),reps=rng.choice([None,0,1,3,5,8,12,31]),bodyweight_kg=rng.choice([None,None,75.5,82]),completed=rng.random()<.9,warmup=rng.random()<.1,set_type=rng.choice([SetType.NORMAL]*4+[SetType.WARMUP,SetType.DROP]),failed=rng.random()<.15,target_reps=rng.choice([None,5]),machine_photo_id=rng.choice([None]+[p.id for p in photos]) if e is ex[5] else None))
        w.movements.append(m)
    db.add(w); db.flush(); return w
def stored(db,uid): return sorted(map(str,db.execute(select(PersonalRecord.exercise_id,PersonalRecord.workout_id,PersonalRecord.set_id,PersonalRecord.achieved_date,PersonalRecord.record_type,PersonalRecord.value,PersonalRecord.unit,PersonalRecord.normalized_weight,PersonalRecord.formula).where(PersonalRecord.user_id==uid))))
def reads(db,u,e,w): return [json.dumps(r.model_dump(mode="json"),sort_keys=True) for r in tr.personal_records(db,u,e,w,True,True)]
bad=collections.Counter(); n=collections.Counter(); first={}
def check(what,a,b,seed):
    n[what]+=1
    if a!=b:
        bad[what]+=1; first.setdefault(what,seed)
        if what.startswith("award") and SHOW:
            names=["values","streaks","activity","dates","set_body_weights","region_days","lift_sets+sources","records","pr_sources","badges"]
            for i,(x,y) in enumerate(zip(a,b)):
                for nme,p,q in zip(names,x,y):
                    if p!=q:
                        if isinstance(p,dict): d={k:(p.get(k),q.get(k)) for k in {*p,*q} if p.get(k)!=q.get(k)}
                        elif isinstance(p,list): d=([z for z in p if z not in q][:4],[z for z in q if z not in p][:4],len(p),len(q),"order only" if sorted(map(str,p))==sorted(map(str,q)) else "")
                        else: d=(p,q)
                        print("seed",seed,what,"read",i,nme,"prototype / base:",str(d)[:600],flush=True)
WORST=[0.0]; moved=[0]
def awards(db,u,without=None):
    out=[]; kg={}
    for mod in (pb,pb0):
        for d in (T,T-timedelta(days=30)):
            h=mod.load_border_history(db,u,d,without=without); 
            for t in (d,d-timedelta(days=9)):
                s=h.stats_on(t); v=dict(s.values); kg.setdefault((d,t),[]).append(v['tonnes']*1000)
                out.append((mod is pb,{k:x for k,x in v.items() if k!='tonnes'},{k:x.model_dump() for k,x in s.streaks.items()},sorted(s.activity,key=str),h.dates(),h.set_body_weights,sorted((a,sorted(b)) for a,b in h.region_days),sorted(zip(map(str,h.lift_sets),h.lift_set_sources)),sorted(h.records),sorted(h.pr_sources),bd.found_badges(db,u,h,without=without).days))
    for x,y in kg.values(): WORST[0]=max(WORST[0],abs(x-y)); assert abs(x-y)<1e-6
    k=len(out)//2; return [x[1:] for x in out[:k]],[x[1:] for x in out[k:]]
for seed in range(int(sys.argv[1]),int(sys.argv[2])):
    rng=random.Random(seed); db=SessionLocal(); u,ex,photos,day,base=account(db,rng,seed); uid=u.id
    tm.rebuild_personal_records(db,uid); db.flush()
    ws=list(db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id==uid)))
    # one exercise's and one workout's records
    for e in ex:
        tr.replay_workouts=(cut if MUT else narrow); a=reads(db,u,e.id,None); tr.replay_workouts=full; check("records of one exercise",a,reads(db,u,e.id,None),seed)
    for w in rng.sample(ws,min(4,len(ws))):
        tr.replay_workouts=(cut if MUT else narrow); a=reads(db,u,None,w.id); tr.replay_workouts=full; check("records of one workout",a,reads(db,u,None,w.id),seed)
        e=rng.choice(ex); tr.replay_workouts=(cut if MUT else narrow); a=reads(db,u,e.id,w.id); tr.replay_workouts=full; check("one exercise in one workout",a,reads(db,u,e.id,w.id),seed)
    # awards: whole and without one workout; records as after a delete
    check("award history",*awards(db,u),seed)
    for w in rng.sample(ws,min(2,len(ws))):
        check("award history without a workout",*awards(db,u,w.id),seed)
        xs={m.exercise_id for m in w.movements}
        if xs: 
            f=lambda r:[sorted(r[0]),sorted(r[1]),sorted(r[2])]
            check("records without a workout",f(bi.records_without(db,uid,w,xs,T)),f(bi0.records_without(db,uid,w,xs,T)),seed)
        check("delete warning",bi.border_impact(db,u,w).model_dump(),bi0.border_impact(db,u,w).model_dump(),seed)
    # a chain of changes, each followed by the narrow rebuild; compared with a full one
    for step in range(6):
        kind=os.environ.get("KIND") or rng.choice(["cardio","cardio","strength","delete","merge photo","cardio figures"])
        if kind=="cardio" or kind=="strength":
            w=add_workout(db,rng,uid,ex[7:] if kind=="cardio" else ex,photos,day(),base); ids={m.exercise_id for m in w.movements}
        elif kind=="delete":
            ws=list(db.scalars(select(TrainingWorkout).where(TrainingWorkout.user_id==uid))); w=rng.choice(ws); ids={m.exercise_id for m in w.movements}; db.delete(w); db.flush()
        elif kind=="delete photo":
            left=[p for p in photos if p not in db.deleted and p.id in {x for x in db.scalars(select(MachinePhoto.id).where(MachinePhoto.user_id==uid,MachinePhoto.merged_into_id.is_(None)))}]
            if not left: continue
            p=rng.choice(left); gone=[i.id for i in p.images]; before=tm.rebuild_personal_records(db,uid) or stored(db,uid)
            db.execute(delete(movement_machine_photos).where(movement_machine_photos.c.machine_photo_id.in_(gone))); photos=[x for x in photos if x.id not in gone]; ids={ex[5].id}; db.delete(p); db.flush(); db.expire_all()
        elif kind=="merge photo": 
            photos[1].merged_into_id=None; photos[2].merged_into_id=photos[1].id; db.flush(); ids={ex[5].id}
        else:
            m=db.scalar(select(WorkoutMovement).join(TrainingWorkout).where(TrainingWorkout.user_id==uid,WorkoutMovement.exercise_id.in_([ex[7].id,ex[8].id]))); 
            if not m: continue
            for s in m.sets: s.distance_km=rng.choice([None,3,7]); 
            ids={m.exercise_id}
        if not ids: continue
        tm.rebuild_personal_records(db,uid,ids); got=stored(db,uid); tm.replay_workouts=narrow; tm.rebuild_personal_records(db,uid); tm.replay_workouts=cut if MUT else narrow; check("narrow rebuild: "+kind,got,stored(db,uid),seed)
        if kind=="delete photo": moved[0]+=before!=got
    # weigh-in, narrowed to the exercises trained in reach (in the prototype, left out of the proposal)
    d=day(); m=db.scalar(select(BodyMeasurement).where(BodyMeasurement.user_id==uid,BodyMeasurement.measurement_date==d))
    if m: m.weight_kg=66
    else: db.add(BodyMeasurement(user_id=uid,measurement_date=d,weight_kg=66))
    db.flush(); tm.refresh_records_after_weigh_in(db,uid,d); got=stored(db,uid); tm.replay_workouts=narrow; tm.rebuild_personal_records(db,uid); tm.replay_workouts=cut if MUT else narrow; check("weigh-in",got,stored(db,uid),seed)
    db.rollback(); db.close()
print("photo deletions that changed a record:",moved[0]); print("largest difference in kilos lifted",WORST[0]); print("MUTATED" if MUT else "","TIES",TIES,"seeds",sys.argv[1:3]); [print(f"  {k:38s} {n[k]:5d} checks, {bad[k]} different"+(f", first seed {first[k]}" if k in first else "")) for k in n]
