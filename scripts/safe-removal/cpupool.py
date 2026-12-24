import sys,json,glob,statistics as s
from collections import defaultdict
d=defaultdict(list); pair=defaultdict(dict); bad=0
for f in sorted((glob.glob(sys.argv[1]) if len(sys.argv)>1 else glob.glob('cpu-*.log')+glob.glob('cpuadd-*.log'))):
    for l in open(f):
        if not l.startswith('{"kind"'): continue
        j=json.loads(l)
        if not j['ok']: bad+=1; continue
        for m in ('script','style','task'): d[j['kind'],m,j['k']].append(j[m]); pair[j['kind'],m].setdefault((f,j['i']),{})[j['k']]=j[m]
for kind in ('tick','add'):
    for m in ('script','style','task'):
        b,q=d[kind,m,'base'],d[kind,m,'mine']
        if not b or not q: continue
        r=sorted(100*(p['mine']/p['base']-1) for p in pair[kind,m].values() if len(p)==2)
        print(f"{kind:4} {m:6} base {s.median(b):5.0f} ({min(b)}-{max(b)}, n{len(b)})  mine {s.median(q):5.0f} ({min(q)}-{max(q)}, n{len(q)})  medians {100*(s.median(q)/s.median(b)-1):+.1f}%  paired median {s.median(r):+.1f}% (middle half {r[len(r)//4]:+.0f} to {r[-len(r)//4]:+.0f}, {len(r)} pairs)")
print('not counted', bad)
