# python3 diff.py a.heapsnapshot b.heapsnapshot : what there is more of in b, by type and name
import json,sys,collections
def load(p):
    s=json.load(open(p)); m=s['snapshot']['meta']; F=m['node_fields']; T=m['node_types'][0]; N=s['nodes']; S=s['strings']; w=len(F)
    ti,ni,si,di=F.index('type'),F.index('name'),F.index('self_size'),F.index('detachedness') if 'detachedness' in F else None
    c=collections.Counter(); z=collections.Counter(); det=collections.Counter(); total=0
    for i in range(0,len(N),w):
        t=T[N[i+ti]]; name=S[N[i+ni]]
        if t in('string','concatenated string','sliced string'): name='(text)'
        elif t in('code',): name='(code) '+name[:40].split(' / ')[0]
        elif t=='number': name='(number)'
        k=(t,name[:70]); c[k]+=1; z[k]+=N[i+si]; total+=N[i+si]
        if di is not None and N[i+di]==2: det[name[:70]]+=1
    return c,z,det,total
a,b=load(sys.argv[1]),load(sys.argv[2]); print(f"total {a[3]/1e6:.2f} -> {b[3]/1e6:.2f} MB, detached {sum(a[2].values())} -> {sum(b[2].values())}")
by=collections.Counter()
for k in set(a[1])|set(b[1]): by[k[0]]+=b[1][k]-a[1][k]
print('by type:',', '.join(f"{k} {v/1e3:+.0f} kB" for k,v in by.most_common() if abs(v)>2000))
ks=sorted(set(a[1])|set(b[1]),key=lambda k:a[1][k]-b[1][k])[:int(sys.argv[3]) if len(sys.argv)>3 else 25]
for k in ks: print(f"{(b[1][k]-a[1][k])/1e3:+9.1f} kB {b[0][k]-a[0][k]:+7} ({a[0][k]} -> {b[0][k]})  {k[0]}: {k[1]}")
