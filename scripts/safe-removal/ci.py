# 95% bootstrap range of the paired ratio mine/base (geometric mean).
import json,glob,math,random
from collections import defaultdict
random.seed(1); P=defaultdict(dict)
for f in glob.glob('cpu-*.log')+glob.glob('cpuadd-*.log'):
    for l in open(f):
        if l.startswith('{"kind"'):
            j=json.loads(l)
            for m in ('script','task'): P[j['kind'],m].setdefault((f,j['i']),{})[j['k']]=j[m]
for key,p in sorted(P.items()):
    r=[math.log(x['mine']/x['base']) for x in p.values() if len(x)==2]; g=lambda v:100*(math.exp(sum(v)/len(v))-1)
    b=sorted(g(random.choices(r,k=len(r))) for _ in range(4000)); print(key,f"{g(r):+.1f}% (95% {b[100]:+.1f} to {b[3899]:+.1f}), {len(r)} pairs")
