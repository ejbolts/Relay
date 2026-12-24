import sys, random; sys.path[:0]=['/tmp/relay-review/rest-rewards/cmp','/home/user/wt/rest-rewards/backend/app']
import theirs, runs
r=random.Random(1); n=0
for _ in range(60000):
    p=r.random(); w=[i for i in range(r.randint(1,60)) if r.random()<p]
    if not w: continue
    n+=1; a=theirs.run_lengths(w); b=[x.count if hasattr(x,'count') and not isinstance(x,(int,tuple)) else x for x in runs.run_lengths(w, runs.WEEKS_OFF)]
    assert list(a)==list(b),(w,a,b)
print('same on',n)
