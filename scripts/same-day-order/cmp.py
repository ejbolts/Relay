import json,re
def clean(v):
    if isinstance(v,dict): return {k:clean(x) for k,x in v.items() if k not in('id','created_at')}
    if isinstance(v,list): return [clean(x) for x in v]
    return re.sub(r'2026-12-25 0\d:\d\d:\d\d.*','NOW',v) if isinstance(v,str) else v
for m in ('','swapped'):
    a,b=(json.load(open(f'{w}-{m}.json')) for w in ('parent','mine')); d={}
    for name in a:
        for key in a[name]:
            x,y=clean(a[name][key]),clean(b[name].get(key))
            if x!=y:
                n=sum(x.get(k)!=y.get(k) for k in x) if isinstance(x,dict) else sum(p!=q for p,q in zip(x,y))
                d.setdefault(key,[]).append(f'{name} {n}')
    print(m or 'as they are', len(a),'accounts', sum(len(v['records table']) for v in a.values()),'records; differences:', json.dumps(d,indent=1) if d else 'none')
