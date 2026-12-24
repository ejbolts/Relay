import json,glob,re,statistics as s
from collections import defaultdict
d=defaultdict(lambda: defaultdict(list)); pairs=defaultdict(dict)
for f in sorted(glob.glob('bench1/*-82*.log')):
    k='base' if f.endswith('8277.log') else 'mine'; n=re.search(r'/(\d+)-',f).group(1)
    for l in open(f):
        if not l.startswith('{'): continue
        j=json.loads(l); m=j['metric']
        vals=[j['min'],j['max']] if j['n']==2 else [j['median']]
        if re.match(r'workout\.(tick-set|add-set)|env',m): d[m][k]+=vals; pairs[m].setdefault(n,{})[k]=sum(vals)/len(vals)
for m in sorted(d):
    b,q=d[m]['base'],d[m]['mine']
    diffs=[round(100*(p['mine']/p['base']-1)) for p in pairs[m].values() if len(p)==2 and p['base']]
    print(f"{m:26} base med {s.median(b):6.0f} ({min(b)}-{max(b)}, n{len(b)})  mine med {s.median(q):6.0f} ({min(q)}-{max(q)}, n{len(q)})  {100*(s.median(q)/max(1,s.median(b))-1):+.0f}%  within pairs {diffs}")
