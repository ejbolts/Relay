# cmp.py wrap.json : findings that the baseline doesn't have, for the accounts and sizes both ran
import json,sys
b=json.load(open('/tmp/relay-review/a-wrap/baseline.json')); d=json.load(open(sys.argv[1]))
only=sys.argv[2] if len(sys.argv)>2 else ''
base={}
for f in b['findings']:
    for a,v in f['seen'].items():
        for t,w in v.items():
            for x in w: base.setdefault((f['screen'],f['check'],a,t),set()).add(x)
new=[];
for f in d['findings']:
    if only and not f['screen'].startswith(tuple(only.split(','))): continue
    for a,v in f['seen'].items():
        for t,w in v.items():
            extra=[x for x in w if x not in base.get((f['screen'],f['check'],a,t),())]
            if extra:
                other=sorted({k[1] for k in base if k[0]==f['screen'] and k[2]==a and k[3][:12]==t[:12] and set(extra)&base[k]})
                new.append((f['screen'],f['check'],a[7:8],t[:44],','.join(extra),'before: '+'/'.join(other) if other else 'NEW', f['selector'][-40:]))
for n in sorted(new): print(' | '.join(n))
now={(f['screen'],f['check'],a,t) for f in d['findings'] for a,v in f['seen'].items() for t in v}
scr={s if isinstance(s,str) else s['screen'] for s in d['states']}
acc={a for f in d['findings'] for a in f['seen']}
gone=[k for k in base if k[0] in scr and k[2] in acc and k not in now]
print(len(new),'new or wider;',len(gone),'text+check pairs gone;',len([k for k in base if k[0] in scr and k[2] in acc and k in now]),'still there')
