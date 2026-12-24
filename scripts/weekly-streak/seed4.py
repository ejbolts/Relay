# Runs seed.py, then an account whose 32-week streak fell to 4 after a third single week off in eight.
import sys, time
src=open('/tmp/relay-review/weekly-streak/seed.py').read().split('ended = account')[0]
src=src.replace("if ok and a.status >= 400:","if a.status == 429 and 'auth' not in path: time.sleep(20); return self(method, path, body, ok)\n        if ok and a.status >= 400:")
exec(src)
one=account('sample-oneweek','One Week Off Sample'); train(one,[0,2,3,5,6,*range(8,36)],(0,2,4))
print('oneweek', one('GET','/api/dashboard')[1].get('week_streak'))
