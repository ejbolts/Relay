"""Many days. Unrolled positions for old and new; compare at the end of every day."""
import random,sys
from collections import Counter
from sim import *
from sim3 import both
def rest(steps,pos): return pos+1 if not steps[pos%len(steps)] else pos
def run(seed,realistic,n=40000):
    r=random.Random(seed); c=Counter(); ex=[]
    for _ in range(n):
        steps=rnd(r); size=len(steps); o=m=0; lastdone={}; hist=[]
        for d in range(21):
            day=[]
            if r.random()<.65:
                want=steps[o%size]
                t=r.choice(want) if realistic and want and r.random()<.85 else r.choice(T)
                day.append((r.randint(5,22) if r.random()<.85 else None,t))
                if r.random()<.35: day.append((None if r.random()<.7 else r.randint(5,22),'cardio' if r.random()<.7 else r.choice(T)))
            was=o%size==m%size
            on,od=old(steps,o,day); mn,md=both(steps,m,day)
            if not od: on=rest(steps,on)
            if not md: mn=rest(steps,mn)
            for x in md: lastdone[x]=d
            o,m=on,mn; hist.append(day)
            c['days']+=1
            if o%size!=m%size:
                c['days apart']+=1
                k=m-((m-o)%size)  # the day old names, as new passed it last
                if k in lastdone: c['old names a day new has as done %s'%('that day' if lastdone[k]==d else 'earlier')]+=1
                elif not steps[k%size]: c['old names a rest that is over']+=1
                else:
                    c['old names a day new skipped']+=1
                    if len(ex)<3 and size<5: ex.append((steps,hist[:],o%size,m%size))
            if was and o%size!=m%size: c['times it parts']+=1
            if not was and o%size==m%size: c['times it meets']+=1
            if o%size==m%size: o=m   # the same place again
    print('realistic' if realistic else 'random',dict(c))
    for e in ex: print('  ',e)
run(1,True); run(2,False)
