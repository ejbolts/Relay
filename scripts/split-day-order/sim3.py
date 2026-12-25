import random,sys
from sim import *
def both(steps,pos,day):
    un=[t for s,t in day if s is None]; ti=[t for s,t in sorted((x for x in day if x[0] is not None),key=lambda x:x[0])]
    size=len(steps); a=replay(steps,pos,un+ti)
    if un and ti and came_round(steps,a):
        b=replay(steps,pos,ti+un)
        if a[0]%size in {d%size for d in b[1]} and not came_round(steps,b): return b
    return a
if __name__=='__main__':
    r=random.Random(int(sys.argv[1])); c=Counter(); ex=[]
    for _ in range(700000):
        steps=rnd(r); size=len(steps); pos=r.randrange(size)
        day=[(None if r.random()<.5 else r.randint(5,22),r.choice(T)) for _ in range(r.choice([2,3,4,5]))]
        a,da=old(steps,pos,day); b,db=both(steps,pos,day); l,_=last(steps,pos,day)
        c['last changed']+=l%size!=a%size
        if a%size==b%size: continue
        c['changed']+=1; c['further, one more round' if b>a else 'fewer skipped']+=1
        k0=pos+(a-pos)%size
        if b<=k0: c['BACK']+=1
    print(dict(c))
    for steps,day in [([['upper'],['cardio'],['lower']],[(17,'upper'),(None,'cardio')]),([['cardio'],['upper'],['lower']],[(18,'upper'),(None,'cardio')]),([['upper'],['cardio'],['upper'],['lower']],[(18,'upper'),(None,'cardio')]),([['upper'],['cardio'],['upper'],['lower']],[(18,'cardio'),(None,'upper')])]:
        print(steps,day,'old',steps[old(steps,0,day)[0]%len(steps)],'new',steps[both(steps,0,day)[0]%len(steps)])
