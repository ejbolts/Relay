import random,sys
from sim import *
def orders(steps,pos,day):
    un=[t for s,t in day if s is None]; ti=[t for s,t in sorted((x for x in day if x[0] is not None),key=lambda x:x[0])]
    return replay(steps,pos,un+ti),replay(steps,pos,ti+un)
def shorter(steps,pos,day,guard=True):
    a,b=orders(steps,pos,day); size=len(steps)
    if came_round(steps,a) and b[0]<a[0] and (not guard or a[0]%size in {d%size for d in b[1]}): return b
    return a
if __name__=='__main__':
    r=random.Random(int(sys.argv[1])); c=Counter(); ex={}
    for _ in range(700000):
        steps=rnd(r); size=len(steps); pos=r.randrange(size)
        day=[(None if r.random()<.5 else r.randint(5,22),r.choice(T)) for _ in range(r.choice([2,2,3,3,4,5]))]
        a,da=old(steps,pos,day); k0=pos+(a-pos)%size
        for name,g in (('guard',1),('no guard',0)):
            b,db=shorter(steps,pos,day,g)
            if a%size==b%size: continue
            c[name+' changed']+=1
            if b<=k0: c[name+' BACK']+=1; ex.setdefault(name,(steps,pos,day,a,da,b,db))
            if came_round(steps,(b,db)): c[name+' to a day also done today']+=1
    print(dict(c),ex)
