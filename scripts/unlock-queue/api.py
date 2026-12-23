import requests, sys, json, uuid, datetime as dt
class R:
    def __init__(s,port,user):
        s.b=f'http://127.0.0.1:{port}/api'; s.s=requests.Session(); s.s.post(s.b+'/auth/login',json=dict(username=user,password='sample-data-only-1')).raise_for_status()
        s.ex={e['name']:e['id'] for e in s.s.get(s.b+'/exercises').json()}
    def get(s,p): r=s.s.get(s.b+p); r.raise_for_status(); return r.json()
    def workout(s,day,plan,start=None,mins=60,name='Push'):
        body=dict(client_session_id=str(uuid.uuid4()),name=name,workout_date=str(day),category='push',duration_minutes=mins,movements=[dict(exercise_id=s.ex[e],sets=[dict(reps=r,weight_kg=kg,completed=True) if not isinstance(kg,dict) else kg for _ in range(n)]) for e,kg,r,n in plan])
        r=s.s.post(s.b+'/workouts',json=body); 
        if not r.ok: print(r.status_code,r.text[:500])
        return r.json()
    def unlocks(s): return [(u['kind'],u['key'],u['rarity'] or u['badge_kind'],u['unlocked_on']) for u in s.get('/profile/unlocks')['unlocks']]
