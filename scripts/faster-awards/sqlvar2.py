import sqlite3,time
c=sqlite3.connect("file:/tmp/relay-sample/relay.db?mode=ro",uri=True)
u=c.execute("select id from users where username='sample-heavy'").fetchone()[0]
W="w.user_id=? and w.is_sample=0 and w.workout_date<='2026-12-23' and s.completed=1 and s.warmup=0 and s.set_type<>'WARMUP' and s.failed=0 and s.reps>=1"
F="from training_workouts w join workout_movements m on m.workout_id=w.id join exercises e on e.id=m.exercise_id join workout_sets s on s.movement_id=m.id where "+W+" and e.kind='STRENGTH' group by m.id"
Q={"guarded":f"select m.workout_id,m.exercise_id,e.name,sum(max(coalesce(s.weight_kg,0),0)*s.reps), max(max(coalesce(s.weight_kg,0),0)), max(case when coalesce(s.weight_kg,0)>=0 then s.reps end), max(s.bodyweight_kg) {F}",
"plain":f"select m.workout_id,m.exercise_id,e.name,coalesce(sum(s.weight_kg*s.reps),0), coalesce(max(s.weight_kg),0), max(s.reps), max(s.bodyweight_kg) {F}"}
t={k:[] for k in Q}
for r in range(25):
  for k,q in Q.items():
    a=time.process_time(); c.execute(q,(u,)).fetchall(); t[k].append((time.process_time()-a)*1000)
for k,v in t.items(): print(k,round(sorted(v)[12],1),round(min(v),1))
