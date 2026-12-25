"""Home without a connection: what the server had, what waits on the phone, and what the server would say. upnext.py <seed> <n>"""
import json, random, sys, os
from datetime import date, timedelta
seed,want=int(sys.argv[1]),int(sys.argv[2]); sys.argv=['x','0','0']
exec(open('/tmp/relay-review/split-day-order/fuzz2.py').read().split("for i in range(n):")[0].replace("json.dump","#"))
r=random.Random(seed); out=[]
def key(x): return (x[0],x[2] is not None,x[2] or 0,x[3])
def name(steps,s,nxt):
    # the training day the start menu names on a rest day
    if steps[nxt] or steps[s]: return s
    k=s
    for a in range(1,len(steps)+1):
        if steps[(s+a)%len(steps)]: return (s+a)%len(steps)
    return s
while len(out)<want:
    steps=steps_(); size=len(steps); start=D0-timedelta(days=r.choice([0,0,1,3,6])); split=split_(steps,start)
    days=(D0-start).days+r.randint(1,8); last=start+timedelta(days=days-1); seq=0; rows=[]
    for k in range(days):
        for _ in range(r.choice([0,1,1,2,2,3])):
            rows.append((start+timedelta(days=k),r.choice(T),None if r.random()<.45 else r.randint(5,22)*60+r.randint(0,59),seq)); seq+=1
    if not rows: continue
    cut=r.randint(0,len(rows)); counted=rows[:cut]; waiting=rows[cut:cut+3]
    if not waiting: continue
    first=r.choice([D0,D0,D0,None])
    seen=max([x[0] for x in counted],default=start); today=max(waiting[-1][0],seen)
    skip=SplitShift(from_date=start+timedelta(days=r.randint(0,(seen-start).days)),step=r.randrange(size)) if r.random()<.4 else None; shifts=[skip] if skip else []
    def server(items): return new.follow_progress(split,[(d,t) for d,t,s,_ in sorted(items,key=key)],today_,shifts,first).step
    today_=seen; nxt=server(counted)
    planned=steps[name(steps,nxt,nxt)] if steps[nxt] else steps[name(steps,nxt,nxt)]
    done=[x for x in waiting if x[1] in planned]
    today_=today; w=lambda x:[str(x[0]),x[1],None if x[2] is None else f'{x[2]//60:02d}:{x[2]%60:02d}',x[3]]
    moves=[name(steps,server(counted+it),nxt)!=name(steps,nxt,nxt) for it in (done,waiting)]
    out.append(dict(first=first and str(first),steps=steps,start=str(start),seen=str(seen),today=str(today),next=nxt,shift=skip and dict(from_date=str(skip.from_date),step=skip.step),counted=[w(x) for x in counted],waiting=[w(x) for x in waiting],done=bool(done) and all(moves),then=server(counted+waiting)))
json.dump(out,open(f'/tmp/relay-review/split-day-order/upnext-{seed}.json','w')); print(len(out),sum(o['done'] for o in out))
