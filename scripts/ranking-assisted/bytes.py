import os,re,glob,json,sys
def chunks(d):
    out={}
    for f in glob.glob(d+'/frontend/dist/assets/*'):
        n=os.path.basename(f)
        if n.endswith('.br') or n.endswith('.map'): continue
        base=re.sub(r'-[\w-]{8}(\.\w+)$',r'\1',n)
        out.setdefault(base,[0,0]); out[base][0]+=os.path.getsize(f); out[base][1]+=os.path.getsize(f+'.br') if os.path.exists(f+'.br') else 0
    return out
a,b=chunks('parent'),chunks('/home/user/wt/ranking-assisted')
for k in sorted(set(a)|set(b)):
    if a.get(k)!=b.get(k): print(k,a.get(k),b.get(k))
print('total',[sum(x[i] for x in a.values()) for i in (0,1)],[sum(x[i] for x in b.values()) for i in (0,1)])
