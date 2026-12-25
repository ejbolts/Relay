"""Small API client for a private server copy, and the assisted lifts the sample accounts lack."""
import httpx, sys, json
PW = 'sample-data-only-1'
def client(port, name):
    c = httpx.Client(base_url=f'http://127.0.0.1:{port}/api', timeout=60, headers={'Origin': f'http://127.0.0.1:{port}'})
    r = c.post('/auth/login', json={'username': name, 'password': PW}); r.raise_for_status()
    c.me = c.get('/auth/me').json(); return c
def exercise(c, name, equipment, muscle='Lats', category='pull'):
    for e in c.get('/exercises').json():
        if e['name'] == name: return e['id']
    r = c.post('/exercises', json={'name': name, 'category': category, 'muscle_group': muscle, 'equipment': equipment}); r.raise_for_status()
    return r.json()['id']
def log(c, ex, day, *sets):
    r = c.post('/workouts', json={'name': 'Help day', 'workout_date': day, 'category': 'pull', 'movements': [{'exercise_id': ex, 'sets': [{'weight_kg': w, 'reps': n} for w, n in sets]}]})
    assert r.status_code == 201, r.text
    return r.json()
def ranking(c, ex): return [(e['member']['display_name'][:18], e['best']['weight_kg'], e['best']['reps'], e['best']['estimated_1rm'], e['best'].get('assisted')) for e in c.get(f'/sharing/lifts/{ex}').json()['entries']]
def versus(c, other, ex):
    l = next(l for l in c.get(f'/sharing/profiles/{other}/lifts').json()['lifts'] if l['exercise_id'] == ex)
    return [l[k] and (l[k]['weight_kg'], l[k]['reps'], l[k]['estimated_1rm'], l[k].get('assisted')) for k in ('yours', 'theirs')]
