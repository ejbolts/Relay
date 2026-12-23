# E4b. A holder exactly on a tonnes target: old order (every set in turn) against the prototype (movement sums, then days), and rounded to a gram.
import random, sqlite3
from fractions import Fraction as F
print("sqlite", sqlite3.sqlite_version)
c=sqlite3.connect(":memory:"); c.execute("create table s(m int,w real,r int)")
W=[2.5,7.25,12.3,17.6,22.68,37.1,61.23,83.91,102.06,0.1,33.3]
res={}
for target in (10,100,250,500,1000,2500):
    old_ok=new_ok=round_ok=0; worst_old=worst_new=0.0; lost=0; N=150 if target<=250 else 40
    for seed in range(N):
        rng=random.Random(seed*7+target); goal=target*1000*100; rows=[]; tot=0; w0=rng.choice(W)
        while True:
            w=w0 if seed%3==0 else rng.choice(W); r=rng.randint(1,12) if seed%3 else 10; k=round(w*100)*r
            if tot+k>goal: break
            rows.append((w,r)); tot+=k
        left=goal-tot
        if left: rows.append((left/100,1))
        if seed%2: rng.shuffle(rows)
        old=0.0
        for w,r in rows: old+=w*r
        # 4 sets a movement, 5 movements a day
        c.execute("delete from s"); c.executemany("insert into s values(?,?,?)",[(i//4,w,r) for i,(w,r) in enumerate(rows)])
        days={}
        for m,kg in c.execute("select m,sum(max(coalesce(w,0),0)*r) from s group by m"): days[m//5]=days.get(m//5,0.0)+kg
        new=0.0
        for d in sorted(days): new+=days[d]
        t=lambda kg:kg/1000+1e-9>=target
        old_ok+=t(old); new_ok+=t(new); round_ok+=t(round(new,3)); lost+=t(old) and not t(new)
        worst_old=min(worst_old,old-target*1000); worst_new=min(worst_new,new-target*1000)
    print(f"{target:5d} t, {len(rows)} sets, {N} histories exactly on it: unlocked old {old_ok}, prototype {new_ok}, rounded to a gram {round_ok}; held before and lost now {lost}; furthest below (kg) old {worst_old:.2e}, new {worst_new:.2e}")
