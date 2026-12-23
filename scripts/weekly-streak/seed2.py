import sys; sys.argv=[sys.argv[0], sys.argv[1]]
src=open('/tmp/relay-review/weekly-streak/seed.py').read().split('ended = account')[0]; exec(src)
c=account("sample-offline-c","Offline Three Sample"); train(c,(1,2,3))
lift={e["name"]:e["id"] for e in c("GET","/api/exercises")[1]}
for name,cat,ex,day in (("Pull day","pull","Barbell Row",1),("Leg day","lower","Back Squat",3)):
    c("POST","/api/workouts",{"name":name,"workout_date":(MONDAY-timedelta(weeks=2)+timedelta(days=day)).isoformat(),"category":cat,"duration_minutes":40,"movements":[{"exercise_id":lift[ex],"sets":[{"reps":8,"weight_kg":60}]*2}]})
d=c("GET","/api/dashboard")[1]; print(d["week_streak"],d["recommendation"]["session_name"])
