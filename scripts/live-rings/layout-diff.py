import json,sys
for acc in sys.argv[1:]:
    a,b=[json.load(open(f'lay-{t}-{acc}.json')) for t in ('old','new')]
    n=0
    for k in a:
        x=[l for l in a[k]['r']]; y=[l for l in b.get(k,{'r':[]})['r']]
        import re
        strip=lambda l: l
        d=[(p,q) for p,q in zip(x,y) if p!=q]
        if d or len(x)!=len(y): n+=1; print(acc,k,len(x),len(y),d[:3])
    print(acc,len(a),'states,',n,'differ; elements compared',sum(len(v['r']) for v in a.values()))
