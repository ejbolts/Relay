import json,glob,re,statistics as st
D='/tmp/relay-review/back-off/more/'; runs={'base':{},'mine':{}}; missed=[]
for side in runs:
    for f in glob.glob(f'{D}{side}-*.err'):
        i=int(f.rsplit('-',1)[1][:-4]); r={}
        for l in open(f):
            m=re.match(r'(workout\.[\w-]+) (\{.*\})$',l.strip())
            if m:
                v=json.loads(m[2]); n=m[1].replace('tick-more','tick-set')
                for k in('ready','inp','long','worst'):
                    if v[k] is None: missed.append((side,i,n)); continue
                    r.setdefault(f'{n}.{k}',[]).append(v[k])
        if len(r.get('workout.add-set.ready',[]))==3: runs[side][i]=r
both=sorted(set(runs['base'])&set(runs['mine'])); both=[i for i in both if i!=1]; print('complete pairs with equal rows',both,'| taps that did not register',missed)
for m in [f'workout.{a}.{k}' for a in('start','tick-set','add-set') for k in('ready','inp','long','worst')]:
    v={s:[x for i in both for x in runs[s][i][m]] for s in runs}
    if not v['base']: break
    d=[st.median(runs['mine'][i][m])/st.median(runs['base'][i][m])-1 for i in both if st.median(runs['base'][i][m])]
    b,a=st.median(v['base']),st.median(v['mine'])
    print(f"{m:24} base {b:6.0f} ({min(v['base']):.0f}-{max(v['base']):.0f}) mine {a:6.0f} ({min(v['mine']):.0f}-{max(v['mine']):.0f}) n={len(v['base'])} pooled {100*(a/b-1) if b else 0:+.0f}% | per pair",' '.join(f'{100*x:+.0f}%' for x in d))
