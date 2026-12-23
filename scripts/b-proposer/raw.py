from inproc import *
import sqlite3
db=SessionLocal(); uid=user(db).id
c=sqlite3.connect(D+"/relay.db")
Q1="""select s.movement_id,s.id,s.order_index,s.completed,s.warmup,s.set_type,s.failed,s.target_reps,s.reps,s.weight_kg,s.bodyweight_kg,s.duration_seconds,s.distance_km,s.machine_photo_id
 from workout_sets s join workout_movements m on m.id=s.movement_id join training_workouts w on w.id=m.workout_id where w.user_id=? order by s.order_index"""
Q2=Q1.replace(" order by s.order_index","")
Q3="""select m.exercise_id,w.workout_date,s.id,s.weight_kg,s.reps,s.bodyweight_kg,s.machine_photo_id from training_workouts w join workout_movements m on m.workout_id=w.id join workout_sets s on s.movement_id=m.id where w.user_id=? and s.completed and not s.warmup and s.set_type not in ('WARMUP','DROP','warmup','drop') and s.weight_kg>=0 and s.reps>0 """
Q4="select count(*), sum(s.weight_kg*s.reps) from training_workouts w join workout_movements m on m.workout_id=w.id join workout_sets s on s.movement_id=m.id where w.user_id=? and s.completed"
Q5="select w.workout_date, w.id, sum(s.weight_kg*s.reps) from training_workouts w join workout_movements m on m.workout_id=w.id join workout_sets s on s.movement_id=m.id where w.user_id=? and s.completed group by w.id"
Q6="select id,workout_date,created_at from training_workouts where user_id=?"
Q7="select m.id,m.workout_id,m.exercise_id,m.order_index from training_workouts w join workout_movements m on m.workout_id=w.id where w.user_id=? order by m.order_index"
for n,q in list(globals().items()):
    if n.startswith("Q"): 
        r=c.execute(q,(uid,)).fetchall(); print(n,len(r),best(lambda:c.execute(q,(uid,)).fetchall(),9))
print(c.execute("select set_type,count(*) from workout_sets group by 1").fetchall())
print(c.execute("explain query plan "+Q1,(uid,)).fetchall()); print(c.execute("explain query plan "+Q3,(uid,)).fetchall())
print(c.execute("pragma index_list(workout_sets)").fetchall(), c.execute("pragma index_list(workout_movements)").fetchall(),c.execute("pragma index_list(training_workouts)").fetchall())
