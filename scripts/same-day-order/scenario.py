"""Two sessions of one lift on a day, through the API: usage scenario.py <port> [account]"""
import sys, httpx, datetime as dt, statistics
port, account = sys.argv[1], (sys.argv[2:] or ['sample-regular'])[0]
c = httpx.Client(base_url=f'http://127.0.0.1:{port}', timeout=60)
assert c.post('/api/auth/login', json={'username': account, 'password': 'sample-data-only-1'}).status_code == 200
name = 'Zottman Curl test'
ex = c.post('/api/exercises', json={'name': name, 'category': 'pull', 'kind': 'strength', 'muscle_group': 'Biceps', 'equipment': 'Dumbbell'})
if ex.status_code >= 400:
    ex = next(e for e in c.get('/api/exercises').json() if e['name'] == name)
else: ex = ex.json()
today = dt.date.today()
def save(day, start, kg, reps=8, title=None):
    end = f'{int(start[:2])+1:02d}{start[2:]}' if start else None
    r = c.post('/api/workouts', json=dict(name=title or f'{"Morning" if start and start < "12" else "Evening" if start else "Untimed"} curls', workout_date=str(day), category='pull', start_time=start, end_time=end, duration_minutes=60,
      movements=[dict(exercise_id=ex['id'], sets=[dict(reps=reps, weight_kg=kg, completed=True)])]))
    r.raise_for_status(); return r.json()['id']
names = {}
# A: ten days, both sessions saved right after they were done. B: today, the morning's typed in after the evening's.
for n in range(12, 2, -1):
    d = today - dt.timedelta(days=n)
    names[save(d, '07:00', 10)] = (str(d), 'morning'); names[save(d, '18:00', 12)] = (str(d), 'evening')
d = today - dt.timedelta(days=1)
names[save(d, '18:00', 14)] = (str(d), 'evening'); names[save(d, '07:00', 11)] = (str(d), 'morning')
def order(label, ids, newest_first):
    seen = [names[i] for i in ids if i in names]
    if newest_first: seen = seen[::-1]
    days = {}
    for day, part in seen: days.setdefault(day, []).append(part)
    wrong = [day for day, parts in days.items() if parts != ['morning', 'evening']]
    print(f'{label:34} {len(days)-len(wrong)}/{len(days)} days in order; yesterday {"wrong" if str(d) in wrong else "right" if str(d) in days else "-"}')
p = c.get(f"/api/progress/{ex['id']}").json()
order('progress chart points', [x['workout_id'] for x in p['points']], False)
order('progress by machine', [x['workout_id'] for x in p['machine_points']], False)
order('GET /workouts', [w['id'] for w in c.get('/api/workouts').json()], True)
order('snapshot', [w['id'] for w in c.get('/api/workouts/snapshot').json()['workouts']], True)
h = c.get('/api/dashboard').json()['heatmap']
order('calendar day', [w['id'] for day in h for w in day['workouts'][::-1]], False)
lib = next(x for x in c.get('/api/progress').json() if x['exercise_id'] == ex['id']) if c.get('/api/progress').status_code == 200 else None
print('exercise list, latest estimate', lib and lib['latest_estimated_1rm'], '(evening is', round(14*(1+8/30), 1), ')')
t = c.get('/api/sharing/timeline', params={'limit': 50})
if t.status_code == 200: order('feed', [x['workout']['id'] for x in t.json()['items']], True)
print('records', [(r['workout_id'] in names and names[r['workout_id']], r['weight_kg']) for r in c.get('/api/personal-records', params={'exercise_id': ex['id']}).json()][:6])
b = c.get('/api/exercise-history-baselines', params={'before': str(today)}).json()
latest = next(x['latest'] for x in b if x['exercise_id'] == ex['id'])
print('older history, latest session', names[latest['workout_id']], latest['sets'][0]['weight_kg'])
