import env, json, sys
from datetime import date, timedelta
from app.database import SessionLocal
from app.models import *
from app.profile_borders import borders_for, BORDERS_BY_KEY
from app.profile_collection import collection_progress
from app.profile_unlocks import new_unlocks
from sqlalchemy import select, func
from collections import Counter
CHANGED=('seven-straight','locked-in','hundred-days','monday-club','iron-habit','iron-legion','four-seasons')
TODAY=date(2026,12,23); old=json.load(open('old.json')); G=Counter(); n=Counter(); L=Counter(); drops=[]; pops=Counter()
def dates(c): return {b.key:[str(b.unlocked_on),b.unlocked_workout_id] for b in c.borders if b.unlocked}
with SessionLocal() as db:
    for i,(name,v) in enumerate(old.items()):
        if i%2!=int(sys.argv[1]): continue
        if i%20==int(sys.argv[1]): print('at',i,flush=True)
        u=db.scalar(select(User).where(User.username==name))
        c=borders_for(db,u,TODAY); new=dates(c); by={b.key:b for b in c.borders}
        who='opened' if v['opened'] else 'never opened'
        for k,(d,w) in v['held'].items():
            n[who,'held']+=1; n[who,'held, changed rule']+= k in CHANGED
            if k not in new: n[who,'LOST']+=1; print('LOST',name,k)
            else:
                if new[k][0]!=d: n[who,'DATE MOVED']+=1; print('MOVED',name,k,d,new[k])
                if new[k][1]!=w: n[who,'workout link changed']+=1; print('LINK',name,k,d,w,new[k])
        if c.selected!=v['worn']: n['UNWORN']+=1; print('UNWORN',name,v['worn'],c.selected)
        for k in new:
            if k not in v['held']: G[k]+=1
        for k,(cur,best) in v['locked'].items():
            b=by[k]
            if not b.unlocked and k in CHANGED:
                L[k,'locked before and after']+=1
                if b.progress.current<cur: L[k,'progress lower']+=1; drops.append((name,k,cur,b.progress.current,b.streak.best,b.streak.active))
        news=[x.key for x in new_unlocks(db,u,TODAY).unlocks if x.kind=='border' and x.key not in v['held']]
        pops[len(news)]+=1
        collection_progress(db,u,TODAY-timedelta(days=6),TODAY)
        # read again, and a year on
        assert dates(borders_for(db,u,TODAY))==new
        later=dates(borders_for(db,u,TODAY+timedelta(days=365)))
        assert all(later[k][0]==new[k][0] for k in new),name
for k,x in sorted(n.items(),key=str): print(k,x)
print('gained',G); print(sorted(L.items())); print('new celebrations per account on first open',sorted(pops.items())); print(len(drops),drops[:12])
