import json,sys,collections
a,b=[json.load(open(f)) for f in sys.argv[1:3]]; same=0
for k in sorted(set(a['states'])|set(b['states'])):
    x,y=a['states'].get(k),b['states'].get(k)
    if x is None or y is None: print(k,'only in','second' if x is None else 'first'); continue
    x,y=[tuple(r) for r in x],[tuple(r) for r in y]
    if x==y: same+=1; continue
    cx,cy=collections.Counter(x),collections.Counter(y); p,q=list((cx-cy).elements()),list((cy-cx).elements())
    st=[(r[0],r[1]) for r in p if any(r[0]==s[0] and r[1]==s[1] and r[3]!=s[3] for s in q)]
    print(f'{k}: {len(x)} / {len(y)} parts, differ {len(p)} / {len(q)}, of these with other styles {len(st)}', [f'{r[0][:40]} "{r[1][:20]}" {r[2]}' for r in p[:3]], '->', [f'{r[0][:40]} "{r[1][:20]}" {r[2]}' for r in q[:3]])
    for r in p[:200]:
        for s in q:
            if r[0]==s[0] and r[1]==s[1] and r[3]!=s[3]: print('     style:',r[0],[f'{u}->{v}' for u,v in zip(r[3].split('|'),s[3].split('|')) if u!=v][:4]); break
        else: continue
        break
print('same',same,'of',len(set(a['states'])|set(b['states'])),'| missed',len(a['missed']),len(b['missed']),'| errors',len(a['errors']),len(b['errors']))
if [m['screen'] for m in a['missed']]!=[m['screen'] for m in b['missed']]: print('missed differ:',set(m['screen'] for m in a['missed'])^set(m['screen'] for m in b['missed']))
