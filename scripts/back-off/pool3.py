import json,glob,os,statistics as st
D='/tmp/relay-review/back-off/swapped/'
runs={'base':{},'mine':{}}
for side in runs:
    for f in glob.glob(f'{D}{side}-*.jsonl'):
        i=int(f.rsplit('-',1)[1][:-6]); rows={}
        for l in open(f):
            if l.startswith('{'):
                r=json.loads(l); rows[r['metric']]=[r['min'],r['max']] if r['n']==2 else [r['median']]
        if 'workout.add-set.ready' in rows: runs[side][i]=rows
both=sorted(set(runs['base'])&set(runs['mine'])); print('complete pairs',both)
for m in ('env.fixed-work','workout.start.ready','workout.tick-set.ready','workout.tick-set.inp','workout.tick-set.long','workout.tick-set.worst','workout.add-set.ready','workout.add-set.inp','workout.add-set.long','workout.add-set.worst'):
    v={s:[x for i in both for x in runs[s][i][m]] for s in runs}
    d=[st.mean(runs['mine'][i][m])/st.mean(runs['base'][i][m])-1 for i in both if st.mean(runs['base'][i][m])]
    b,a=st.median(v['base']),st.median(v['mine'])
    print(f"{m:26} base {b:6.0f} ({min(v['base']):.0f}-{max(v['base']):.0f}) mine {a:6.0f} ({min(v['mine']):.0f}-{max(v['mine']):.0f}) n={len(v['base'])} pooled {100*(a/b-1) if b else 0:+.0f}% | per pair median {100*st.median(d):+.0f}% slower in {sum(x>0 for x in d)}/{len(d)}")
