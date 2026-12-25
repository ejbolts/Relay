"""Try rules for the order of a day in a split. Positions are unrolled (never reduced mod size)."""
import random, sys
from collections import Counter
T=['upper','lower','push','pull','cardio']
def replay(steps, pos, types):
    size=len(steps); unfinished=[]; done=[]
    for t in types:
        if t in unfinished: unfinished.remove(t); continue
        off=next((n for n in range(size) if t in steps[(pos+n)%size]),None)
        if off is None: continue
        d=pos+off; done.append(d); unfinished+= [x for x in steps[d%size] if x!=t]; pos=d+1
    return pos,done
def came_round(steps,r):
    pos,done=r; return pos%len(steps) in {d%len(steps) for d in done}
def old(steps,pos,day):
    un=[t for s,t in day if s is None]; ti=[t for s,t in sorted((x for x in day if x[0] is not None),key=lambda x:x[0])]
    return replay(steps,pos,un+ti)
def last(steps,pos,day):
    un=[t for s,t in day if s is None]; ti=[t for s,t in sorted((x for x in day if x[0] is not None),key=lambda x:x[0])]
    a=replay(steps,pos,un+ti)
    if un and ti and came_round(steps,a):
        b=replay(steps,pos,ti+un)
        if not came_round(steps,b): return b
    return a
def greedy_order(steps,pos,un,ti):
    un=list(un); ti=list(ti); out=[]; size=len(steps); p=pos
    def off(t): return next((n for n in range(size) if t in steps[(p+n)%size]),size)
    while un or ti:
        c=[(off(t),0,i) for i,t in enumerate(un)]+([(off(ti[0]),1,0)] if ti else [])
        _,k,i=min(c); t=(ti if k else un).pop(i); out.append(t); p=replay(steps,pos,out)[0]
    return out
def greedy(steps,pos,day):
    un=[t for s,t in day if s is None]; ti=[t for s,t in sorted((x for x in day if x[0] is not None),key=lambda x:x[0])]
    a=replay(steps,pos,un+ti)
    if un and ti and came_round(steps,a):
        b=replay(steps,pos,greedy_order(steps,pos,un,ti))
        if not came_round(steps,b): return b
    return a
def rnd(r):
    size=r.randint(2,7); steps=[]
    while not any(steps):
        steps=[[] if r.random()<.2 else r.sample(T,2) if r.random()<.2 else [r.choice(T)] for _ in range(size)]
    return steps
RULES={'last':last,'greedy':greedy}
if __name__=='__main__':
    r=random.Random(1); 
    for name,rule in RULES.items():
        c=Counter(); ex=[]
        for _ in range(300000):
            steps=rnd(r); size=len(steps); pos=r.randrange(size)
            day=[(None if r.random()<.5 else r.randint(5,22),r.choice(T)) for _ in range(r.choice([2,2,2,3,3,4]))]
            a,da=old(steps,pos,day); b,db=rule(steps,pos,day)
            c['days']+=1
            if a%size==b%size: continue
            c['changed']+=1
            if b>=a: c['further, no round']+=1; continue
            k=[d for d in da if (a-d)%size==0]
            if k and b>max(k): c['past a day done today']+=1
            elif k and b>min(k): c['between']+=1
            else:
                c['BACK']+=1
                if len(ex)<4: ex.append((steps,pos,day,a,da,b,db))
        print(name,dict(c)); [print('  ',e) for e in ex]
