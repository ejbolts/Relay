# cmp3.py before-name:final-name ... : final runs against the same day's base run
import json,sys
O='/tmp/relay-review/home-wraps/wrap/'
def load(n):
    d=json.load(open(O+n+'/wrap.json')); m={}; W=set()
    for f in d['findings']:
        for a,v in f['seen'].items():
            for t,w in v.items():
                k=(f['screen'],f['check'],t); m.setdefault(k,[set(),f['selector']]); m[k][0]|=set(map(str,w))
    return d,m
for p in sys.argv[1:]:
    b,a=p.split(':'); bd,bm=load(b); ad,am=load(a); aw={w for v in am.values() for w in v[0]}|set(map(str,ad.get('widths',[])))
    ws=set(__import__('os').environ.get('W','').split(',')) - {''}
    f=lambda s:{x for x in s if not ws or x.split('x')[0] in ws}
    cb=sum(len(f(v[0])) for v in bm.values()); ca=sum(len(f(v[0])) for v in am.values())
    print(f'== {a}: {cb} -> {ca}; missed {bd["missed"]} / {ad["missed"]}')
    for k,(w,sel) in sorted(am.items()):
        x=f(w)-bm.get(k,[set()])[0]
        if x:
            o=sorted({q[1] for q in bm if q[0]==k[0] and q[2][:12]==k[2][:12] and bm[q][0]&x})
            print('  ',k[0],'|',k[1],'|',k[2][:50],'|',','.join(sorted(x)),'| was','/'.join(o) or 'NOTHING','|',sel[-40:])
