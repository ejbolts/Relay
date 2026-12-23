import json,glob,statistics as st
d={}
for side in ('base','mine'):
    for f in sorted(glob.glob(f'/tmp/relay-review/back-off/b1/{side}-*.jsonl')):
        for l in open(f):
            if not l.startswith('{'): continue
            r=json.loads(l)
            v=[r['min'],r['max']] if r['n']==2 else [r['median']]
            d.setdefault(r['metric'],{}).setdefault(side,[]).extend(v)
for m in ('env.fixed-work','workout.tick-set.ready','workout.tick-set.inp','workout.tick-set.long','workout.add-set.ready','workout.add-set.inp','workout.add-set.long','workout.start.ready','workout.start.long','workout.edit-weight.ready'):
    x=d.get(m,{}); print(m,*(f"{s} median {st.median(v):.0f} ({min(v):.0f}-{max(v):.0f}) n={len(v)}" for s,v in x.items()),sep=' | ')
