# cmp2.py screen-account ... : after against before of the same day. Lists what is new at a size, and counts.
import json,sys
O='/tmp/relay-review/home-wraps/wrap/'
def load(p):
    d=json.load(open(p)); m={}
    for f in d['findings']:
        for a,v in f['seen'].items():
            for t,w in v.items():
                k=(f['screen'],f['check'],t); m.setdefault(k,[set(),f['selector']]); m[k][0]|=set(w)
    return d,m
tot=[0,0]
for n in sys.argv[1:]:
    b,bm=load(O+f'before-{n}/wrap.json'); a,am=load(O+f'after-{n}/wrap.json')
    cb=sum(len(v[0]) for v in bm.values()); ca=sum(len(v[0]) for v in am.values()); tot[0]+=cb; tot[1]+=ca
    miss=[(x['missed']) for x in (b,a)]
    print(f'== {n}: {cb} -> {ca} text x size; missed {miss}')
    for k,(w,sel) in sorted(am.items()):
        x=w-bm.get(k,[set()])[0]
        if x:
            o=sorted({q[1] for q in bm if q[0]==k[0] and q[2][:12]==k[2][:12] and bm[q][0]&x})
            print('  ',k[0],'|',k[1],'|',k[2][:46],'|',','.join(sorted(x)),'| was',"/".join(o) or 'NOTHING','|',sel[-38:])
    if '-v' in sys.argv: pass
print(tot)
