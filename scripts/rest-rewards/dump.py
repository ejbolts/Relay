import json, urllib.request, http.cookiejar
def client(port, name):
    o=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    r=urllib.request.Request(f'http://127.0.0.1:{port}/api/auth/login',json.dumps({'username':name,'password':'sample-data-only-1'}).encode(),{'content-type':'application/json'}); o.open(r).read()
    return lambda p: json.load(o.open(f'http://127.0.0.1:{port}{p}'))
c=client(8291,'sample-regular'); json.dump(c('/api/profile/collection'),open('new-collection.json','w'))
d=client(8291,'sample-devon')
ws=[w for w in d('/api/workouts/snapshot?start=2026-09-01')['workouts']]
import datetime
mond=[w for w in ws if datetime.date.fromisoformat(w['workout_date'][:10]).weekday()==0]
print(len(ws),len(mond)); 
for w in sorted(mond,key=lambda w:w['workout_date'])[-3:]:
    print(w['workout_date'], json.dumps(d(f"/api/workouts/{w['id']}/border-impact"))[:400])
