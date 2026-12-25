import random,sys
from sim import *
r=random.Random(int(sys.argv[1])); c=Counter(); ex=[]
for _ in range(700000):
    steps=rnd(r); size=len(steps); pos=r.randrange(size)
    day=[(None if r.random()<.5 else r.randint(5,22),r.choice(T)) for _ in range(r.choice([2,3,4,5]))]
    a,da=old(steps,pos,day); b,db=last(steps,pos,day)
    if a%size==b%size: continue
    c['changed']+=1
    k0=pos+(a-pos)%size
    if b<=k0:
        c['BACK']+=1; ex.append((steps,pos,day,a,da,b,db))
print(dict(c)); [print(e) for e in ex[:5]]
