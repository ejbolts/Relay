from inproc import *
import time as _time
import sys, app.profile_borders as pb
from datetime import date
from app.profile_history_cache import _size
def once(v,seen):
    if id(v) in seen: return 0
    seen.add(id(v)); n=sys.getsizeof(v)
    if isinstance(v,dict): n+=sum(once(k,seen)+once(x,seen) for k,x in v.items())
    elif isinstance(v,(list,tuple,set,frozenset)): n+=sum(once(x,seen) for x in v)
    elif hasattr(v,"__dict__"): n+=once(vars(v),seen)
    return n
for name in ("sample-heavy","sample-regular"):
    db=SessionLocal(); u=user(db,name); h=pb.load_border_history(db,u,date.today()); pb.compute_border_stats
    print(name,"counted",_size(vars(h)),"each object once",once(vars(h),set()))
    s=set()
    if name=="sample-heavy":
        for k,v in vars(h).items(): print("  ",k,_size(v),once(v,s))
        # share equal values: dates, strings, frozensets
        pool={}
        def share(v):
            if isinstance(v,tuple): return pool.setdefault(("t",v),tuple(share(x) for x in v))
            if isinstance(v,(str,frozenset)) or type(v) is date: return pool.setdefault((type(v),v),v)
            if isinstance(v,list): return [share(x) for x in v]
            if isinstance(v,dict): return {share(k):share(x) for k,x in v.items()}
            return v
        h2={k:share(v) for k,v in vars(h).items() if not callable(v)}
        a=_time.process_time(); n=once(h2,set()); print("   shared equal values",n,"counting ms",round((_time.process_time()-a)*1000,1))
        a=_time.process_time(); _size(vars(h)); print("   old counting ms",round((_time.process_time()-a)*1000,1))
    db.close()
