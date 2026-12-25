import sqlite3,sys,collections
db=sqlite3.connect('file:/tmp/relay-sample/relay.db?mode=ro',uri=True)
u=dict(db.execute('select id,username from users'))
d=collections.defaultdict(list)
for r in db.execute('select user_id,workout_date,start_time,end_time,created_at,id,name,category,is_sample from training_workouts'): d[r[:2]].append(r[2:])
c=collections.Counter()
for (uid,day),rows in sorted(d.items(),key=lambda x:(u.get(x[0][0]) or '',x[0][1])):
    if len(rows)<2: continue
    rows.sort(key=lambda r:(r[2],r[3])); t=[r for r in rows if r[0]]
    k=(u.get(uid),len(rows),'timed%d'%len(t), 'late' if [r[0] for r in t]!=sorted(r[0] for r in t) else 'ok','idorder' if [r[3] for r in rows]!=sorted(r[3] for r in rows) else 'same'); c[k]+=1
    if c[k]<=1: print(k,day,[(r[0],r[2][:16],r[4]) for r in rows])
for k,v in sorted(c.items(),key=str): print(k,v)
print(collections.Counter((u.get(r[0]),bool(r[1])) for r in db.execute('select user_id,start_time from training_workouts')))
