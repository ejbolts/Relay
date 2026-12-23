import sqlite3,time
c=sqlite3.connect("file:/tmp/relay-sample/relay.db?mode=ro",uri=True)
u=c.execute("select id from users where username='sample-heavy'").fetchone()[0]
print(c.execute("select distinct kind from exercises").fetchall(), c.execute("select distinct set_type from workout_sets").fetchall())
W="w.user_id=? and w.is_sample=0 and w.workout_date<='2026-12-23' and s.completed=1 and s.warmup=0 and s.set_type<>'WARMUP' and s.failed=0 and s.reps>=1"
F="from training_workouts w join workout_movements m on m.workout_id=w.id join exercises e on e.id=m.exercise_id join workout_sets s on s.movement_id=m.id where "+W+" and e.kind='STRENGTH'"
A="sum(max(coalesce(s.weight_kg,0),0)*s.reps), max(max(coalesce(s.weight_kg,0),0)), max(case when coalesce(s.weight_kg,0)>=0 then s.reps end), max(s.bodyweight_kg)"
Q={"sets, as today":f"select w.id,w.workout_date,e.id,e.name,s.weight_kg,s.reps,s.bodyweight_kg {F}",
"group m.id":f"select m.workout_id,m.exercise_id,e.name,{A} {F} group by m.id",
"group w.id,m.id":f"select m.workout_id,m.exercise_id,e.name,{A} {F} group by w.id,m.id",
"group w.id,e.id":f"select m.workout_id,m.exercise_id,e.name,{A} {F} group by w.id,m.exercise_id",
"group w.date,w.created,w.id,m.id":f"select m.workout_id,m.exercise_id,e.name,{A} {F} group by w.workout_date,w.created_at,m.id",
"group m.id kg only":f"select m.workout_id,m.exercise_id,sum(max(coalesce(s.weight_kg,0),0)*s.reps) {F} group by m.id",
"per movement subquery":"select w.id,e.id,e.name,(select sum(max(coalesce(s.weight_kg,0),0)*s.reps) from workout_sets s where s.movement_id=m.id and s.completed=1 and s.warmup=0 and s.set_type<>'WARMUP' and s.failed=0 and s.reps>=1) from training_workouts w join workout_movements m on m.workout_id=w.id join exercises e on e.id=m.exercise_id where w.user_id=? and w.is_sample=0 and w.workout_date<='2026-12-23' and e.kind='STRENGTH'",
}
for r in range(2):
  for k,q in Q.items():
    t=[]
    for _ in range(7):
        a=time.process_time(); n=len(c.execute(q,(u,)).fetchall()); t.append((time.process_time()-a)*1000)
    print(f"{k:36s} {n:6d} rows {sorted(t)[3]:6.1f} ms (min {min(t):.1f})")
for k,q in Q.items(): print(k,[r[3] for r in c.execute("explain query plan "+q,(u,))])
