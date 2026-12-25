"""The split's next day after Upper (with a start time) and a run from the cardio form, one day."""
import sys, httpx, datetime as dt
port=sys.argv[1]; b=f'http://127.0.0.1:{port}'
def account(name):
    c=httpx.Client(base_url=b,timeout=30)
    c.post('/api/auth/login',json={'username':name,'password':'sample-data-only-1'}).raise_for_status()
    return c
today=(dt.date.today()+dt.timedelta(days=int((sys.argv[2:] or [0])[0]))).isoformat()
def ex(c,n): return next(e for e in c.get('/api/exercises').json() if e['name']==n)['id']
for i,(steps,label) in enumerate([(['upper','cardio','lower'],'Upper, Cardio, Lower'),(['cardio','upper','lower'],'Cardio, Upper, Lower')]):
    c=account(['sample-new','sample-jules'][i])
    r=c.put('/api/training-split',json={'name':'S','enabled':True,'start_date':today,'progression':'workouts','steps':[{'workout_type_id':s} for s in steps]}); r.raise_for_status()
    up=lambda:c.get('/api/dashboard',params={'on_date':today}).json()['recommendation']['category']
    out=[up()]
    w=c.post('/api/workouts',json={'name':'Upper','workout_date':today,'category':'upper','start_time':'07:00','end_time':'07:45','movements':[{'exercise_id':ex(c,'Barbell Bench Press'),'sets':[{'reps':8,'weight_kg':50,'completed':True}]}]}); w.raise_for_status(); out.append(up())
    kinds=[e for e in c.get('/api/exercises').json() if e['kind']=='cardio']
    s=c.post('/api/cardio',json={'session_date':today,'exercise_id':kinds[0]['id'],'activity_type':kinds[0]['name'],'duration_minutes':25}); 
    if s.status_code>=400: print(s.status_code,s.text[:300])
    out.append(up()); print(f'{label}: start {out[0]}; after Upper at 07:00 {out[1]}; after a run from the cardio form {out[2]}')
