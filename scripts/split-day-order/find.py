import sys,random,itertools
sys.path.insert(0,'/home/user/wt/split-day-order/backend')
from app import training_split as T
r=random.Random(1); best=None
A=['upper','cardio','lower']
for _ in range(400000):
    n=r.randint(2,6); s=[[r.choice(A)] if r.random()<.85 else [] for _ in range(n)]
    if not any(s): continue
    ty=[r.choice(A) for _ in range(r.randint(2,4))]
    g=T._replay(s,0,ty)
    if not T._names_done_day(s,g): continue
    o=[T._replay(s,0,p) for p in itertools.permutations(ty)]; o=[d for d in o if d.moved<g.moved]
    if not o: continue
    a=min(o,key=lambda d:d.moved); b=min(o,key=lambda d:(T._names_done_day(s,d),d.moved))
    if a.index!=b.index and (best is None or len(ty)*10+n<best[0]): best=(len(ty)*10+n,s,ty,g,a,b); print(best)
