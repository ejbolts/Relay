# python3 retain.py a b <type> <name-part> [samples]: objects in b that were not in a, and who holds them (shortest way from the root)
import json,sys,collections,os
GROUP=os.environ.get('GROUP')
from array import array
sa=json.load(open(sys.argv[1])); m=sa['snapshot']['meta']; F=m['node_fields']; w=len(F); idi=F.index('id'); old=set(sa['nodes'][idi::w]); del sa
s=json.load(open(sys.argv[2])); N,E,S=s['nodes'],s['edges'],s['strings']; NT=m['node_types'][0]; ET=m['edge_types'][0]; ef=len(m['edge_fields'])
ti,ni,si,ei=F.index('type'),F.index('name'),F.index('self_size'),F.index('edge_count'); n=len(N)//w
par=array('i',[-1])*n; pe=array('i',[-1])*n; first=array('i',[0])*(n+1); p=0
for i in range(n): first[i]=p; p+=N[i*w+ei]
first[n]=p
q=collections.deque([0]); par[0]=0
while q:
    u=q.popleft()
    for e in range(first[u],first[u+1]):
        t=ET[E[e*ef]]
        if t in('weak',): continue
        v=E[e*ef+2]//w
        if t=='internal' and isinstance(E[e*ef+1],int) and 'part of key' in S[E[e*ef+1]]: continue
        if par[v]<0 and v: par[v]=u; pe[v]=e; q.append(v)
def label(i): return f"{S[N[i*w+ni]][:60]}"
def path(i):
    out=[]
    while i and len(out)<40:
        e=pe[i]
        if e<0: out.append('?'); break
        t=ET[E[e*ef]]; k=E[e*ef+1]; k=f'[{k}]' if t in('element','hidden') else '.'+S[k][:40]
        out.append(f"{label(par[i])}{k}"); i=par[i]
    return out
want_t,want_n=sys.argv[3],sys.argv[4]; k=int(sys.argv[5]) if len(sys.argv)>5 else 3
hits=[i for i in range(n) if N[i*w+idi] not in old and NT[N[i*w+ti]]==want_t and want_n in S[N[i*w+ni]]]
print(len(hits),'new objects',sum(N[i*w+si] for i in hits)/1e3,'kB')
g=collections.Counter(); ex={}
for i in hits:
    p=path(i); key=' < '.join(x for x in p[-16:-5]) if GROUP else ' < '.join(p[:7]); g[key]+=1; ex.setdefault(key,(i,p))
for key,c in g.most_common(k): i,p=ex[key]; print(f"\n{c}x  {label(i)}"); print('   '+'\n   '.join(p[:26]))
