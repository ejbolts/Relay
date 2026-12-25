"""Old server against new server with the real code; writes the same cases for the app.  fuzz.py <seed> <n>"""
import importlib.util, itertools, json, random, sys, os
from collections import Counter
from datetime import date, timedelta
ROOT='/home/user/wt/split-day-order/backend'; HERE='/tmp/relay-review/split-day-order'
sys.path[:0]=[ROOT,HERE]
os.environ['GYM_DATA_DIR']=HERE+'/nodata'
import app.training_split as new
from app.tracker_schemas import TrainingSplit, SplitShift
spec=importlib.util.spec_from_file_location('app.training_split_old',HERE+'/training_split_old.py'); old=importlib.util.module_from_spec(spec); spec.loader.exec_module(old)
import sim  # an implementation of its own, with positions that are never folded back
T=['upper','lower','push','pull','cardio','a-custom-type']; D0=date(2026,11,9)  # any day; the rule gets it as an argument
r=random.Random(int(sys.argv[1])); n=int(sys.argv[2]); c=Counter(); cases=[]
def steps_():
    while True:
        s=[[] if r.random()<.2 else r.sample(T,2) if r.random()<.2 else [r.choice(T)] for _ in range(r.randint(1,7))]
        if any(s): return s
def split_(steps,start): return TrainingSplit(name='S',start_date=start,steps=[{'workout_type_id':s[0] if s else None,'extra_workout_type_ids':s[1:]} for s in steps])
def day_(day,most):
    items=[(None if r.random()<.45 else r.randint(5,22),r.choice(T)) for _ in range(r.choice(range(most+1)))]
    un=[t for s,t in items if s is None]; ti=[t for s,t in sorted((x for x in items if x[0] is not None),key=lambda x:x[0])]
    return [(day,t,False) for t in un]+[(day,t,True) for t in ti]
O=lambda rows:[(d,t) for d,t,_ in rows]; N=O
for i in range(n):
    steps=steps_(); size=len(steps)
    # 1. A whole history over the change of date, with skips. Until the date nothing differs.
    start=D0-timedelta(days=r.randint(0,25)); split=split_(steps,start); days=r.randint(1,40)
    rows=[x for k in range(days) for x in day_(start+timedelta(days=k),r.choice([1,1,2,3]))]
    shifts=[SplitShift(from_date=start+timedelta(days=k),step=r.randrange(size)) for k in sorted(r.sample(range(days+1),min(days+1,r.choice([0,0,1,2]))))]
    parted=False
    for k in range(days):
        today=start+timedelta(days=k); seen=[x for x in rows if x[0]<=today]; sh=[s for s in shifts if s.from_date<=today+timedelta(days=1)]
        a=old.follow_progress(split,O(seen),today,sh); b=new.follow_progress(split,N(seen),today,sh,D0); none=new.follow_progress(split,N(seen),today,sh)
        assert (a.step,a.next_date,a.missed)==(none.step,none.next_date,none.missed)  # without a day: as before
        c['history days']+=1
        if today<D0: assert (a.step,a.next_date,a.missed)==(b.step,b.next_date,b.missed),(steps,seen,sh,a,b); c['before the date, identical']+=1
        assert a.next_date==b.next_date
        if a.step!=b.step: c['history days apart']+=1
    last=start+timedelta(days=days-1)
    base=next((s for s in reversed(shifts) if s.from_date<=last),None)
    if not any(s.from_date>last for s in shifts):
        cases.append(dict(steps=steps,start=str(base.from_date if base else start),step=base.step if base else 0,until=str(last),logged=[(str(d),t,u) for d,t,u in rows],expected=b.step,without=a.step,first=str(D0)))
    # 2. One day from any place: the same, or later than the day old named and never passing over more.
    day=D0+timedelta(days=r.randint(0,60)); pos=r.randrange(size); rows=day_(day,5); at=[SplitShift(from_date=day,step=pos)]; one=split_(steps,day)
    a=old.follow_progress(one,O(rows),day,at).step; b=new.follow_progress(one,N(rows),day,at,D0).step
    ts=[t for _,t,_ in rows]; ap,ad=sim.replay(steps,pos,ts); assert ap%size==a; c['days']+=1
    same=lambda p,d:any(steps[p%size]==steps[x%size] for x in d)
    want=ap
    if len(ts)<=4 and same(ap,ad):
        best=[(same(p,d),p) for p,d in (sim.replay(steps,pos,o) for o in itertools.permutations(ts)) if p<ap]
        if best: want=min(best)[1]
    assert b==want%size,(steps,pos,ts,a,b,want)
    c['same' if want==ap else 'fewer days on']+=1
    if a!=b: c['another day named']+=1
    c['names a type done that day, before']+=same(ap,ad); c['and now']+=any(steps[b]==steps[x%size] for x in ad) if want==ap else min(best)[0]
print(dict(c)); json.dump(cases,open(f'{HERE}/cases-{sys.argv[1]}.json','w'))
