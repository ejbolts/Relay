"""The hard cases, on top of seed.py: no help, same help, pounds, very long names, normalised machines, exercises that differ."""
import sys; from api import *
port = sys.argv[1]
who = {n: client(port, 'sample-' + n) for n in ('regular', 'avery', 'blake', 'casey', 'heavy', 'edge')}
c = who['regular']
def friends(a, b):
    print(a.post(f"/sharing/friends/{b.me['id']}").status_code, b.post(f"/sharing/friends/{a.me['id']}/accept").status_code)
friends(who['edge'], c)
PU, LONG = 'Assisted Pull-up', 'Assisted Neutral-grip Pull-up with Thick Resistance Band'
ids = {n: exercise(w, PU, 'Machine') for n, w in who.items()}
log(who['casey'], ids['casey'], '2026-12-15', (0, 5))
log(who['heavy'], ids['heavy'], '2026-12-16', (20, 10))
log(who['edge'], ids['edge'], '2026-12-16', (110.25 / 2.2046226218, 12))
for n, sets in {'regular': (50.125, 12), 'avery': (61.875, 8), 'edge': (0, 1), 'blake': (50.125, 12)}.items():
    log(who[n], exercise(who[n], LONG, 'Resistance band'), '2026-12-17', sets)
# The same name on a barbell for one, on a machine for the other.
for n, eq in {'regular': 'Barbell', 'avery': 'Machine'}.items():
    log(who[n], exercise(who[n], 'Band-assisted Bench Press', eq, 'Chest', 'push'), '2026-12-17', (60, 8), (80, 5))
# Only the friend has done it.
exercise(c, 'Assisted Dip', 'Machine', 'Chest', 'push'); log(who['avery'], exercise(who['avery'], 'Assisted Dip', 'Machine', 'Chest', 'push'), '2026-12-17', (15, 1))
for name in (PU, LONG, 'Band-assisted Bench Press', 'Assisted Dip'):
    ex = exercise(c, name, None); print(name[:30], ranking(c, ex)); print('   vs avery', versus(c, who['avery'].me['id'], ex))
if len(sys.argv) > 2:
    p = c.get('/training-preferences').json(); p['preferred_weight_unit'] = sys.argv[2]; r = c.put('/training-preferences', json=p); print(r.status_code)
