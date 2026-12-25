import sqlite3,sys
db=sqlite3.connect('/tmp/relay-sample/relay.db')
uid=db.execute("select id from users where username='sample-heavy'").fetchone()[0]
for q in ["select id,workout_date,start_time,created_at from training_workouts where user_id=? and workout_date<'2026-09-25'",]:
    print(db.execute('explain query plan '+q,(uid,)).fetchall())
