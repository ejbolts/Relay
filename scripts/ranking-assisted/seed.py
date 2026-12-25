import sys; from api import *
port = sys.argv[1]
who = {n: client(port, 'sample-' + n) for n in ('regular', 'avery', 'blake')}
# Everybody needs less help over time; the last day is the best one.
plan = {'regular': ('Machine', [(45, 8)], [(30, 8), (35, 10)]), 'avery': (None, [(35, 8)], [(20, 8)]), 'blake': ('Bodyweight', [(55, 10)], [(40, 8)])}
ids = {}
for n, (eq, first, last) in plan.items():
    ids[n] = exercise(who[n], 'Assisted Pull-up', eq)
    log(who[n], ids[n], '2026-11-20', *first); log(who[n], ids[n], '2026-12-15', *last)
c = who['regular']
print('ranking  ', ranking(c, ids['regular']))
for n in ('avery', 'blake'): print('vs', n, versus(c, who[n].me['id'], ids['regular']))
json.dump({'ids': ids, 'users': {n: w.me['id'] for n, w in who.items()}}, open(f'seed-{port}.json', 'w'))
