import json,sys,collections
for f in sys.argv[1:]:
    s=json.load(open(f+'.heapsnapshot')); m=s['snapshot']['meta']; F=m['node_fields']; w=len(F); N,E,S=s['nodes'],s['edges'],s['strings']; ei=F.index('edge_count'); ni=F.index('name'); ET=m['edge_types'][0]
    c=collections.Counter(); ids=collections.defaultdict(collections.Counter); p=0
    for i in range(0,len(N),w):
        k={}
        for e in range(p,p+N[i+ei]):
            if ET[E[e*3]]=='property': k[S[E[e*3+1]]]=E[e*3+2]
        p+=N[i+ei]
        if S[N[i+ni]]!='Object': continue
        if 'movements' in k and 'id' in k: kind='workout'
        elif 'sets' in k and 'exercise' in k: kind='movement'
        elif 'reps' in k and 'weight_kg' in k: kind='set'
        elif 'points' in k and 'exercise' in k: kind='exercise answer'
        else: continue
        c[kind]+=1
        if 'id' in k: ids[kind][S[N[k['id']+ni]]]+=1
    print(f, dict(c), {k:(len(v),'different; copies of one:',dict(collections.Counter(v.values()))) for k,v in ids.items() if k in('workout',)})
