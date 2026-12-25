"""The page against its ranking: 20 x 8, then 10 x 12 and 0 x 5 (no help). Second argument 'equal' logs 20 x 12 and 20 x 8 instead."""
import sys; from api import *
c = client(int(sys.argv[1]), 'sample-regular'); ex = exercise(c, 'Assisted Pull-up', 'Machine')
if sys.argv[2:] == ['equal']:
    log(c, ex, '2026-11-02', (20, 12)); log(c, ex, '2026-11-03', (20, 8))
else:
    log(c, ex, '2026-11-01', (20, 8)); log(c, ex, '2026-12-10', (10, 12), (0, 5))
print(ranking(c, ex))
p = c.get(f'/progress/{ex}').json()
print([(x['workout_date'], x['best_weight_kg'], x['best_reps'], x['relative_strength']) for x in p['points']])
a = client(int(sys.argv[1]), 'sample-avery'); log(a, exercise(a, 'Assisted Pull-up', 'Machine'), '2026-12-03', (15, 8)); print(ranking(c, ex))
