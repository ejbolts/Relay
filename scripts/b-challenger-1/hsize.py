# E4c. What the compacted history still weighs, and what the part the prototype did not build would do.
from inproc import *
import sys as _s, time as tm, datetime as dt, tracemalloc, gc
import app.profile_borders as pb, app.profile_history_cache as hc
db=SessionLocal(); T=dt.date.today()
def once(v,seen):
    if id(v) in seen: return 0
    seen.add(id(v)); n=_s.getsizeof(v)
    if isinstance(v,(list,tuple,frozenset,set)): n+=sum(once(x,seen) for x in v)
    elif isinstance(v,dict): n+=sum(once(x,seen) for x in v.keys())+sum(once(x,seen) for x in v.values())
    return n
def share(v,pool):
    """equal days, ids and small rows become one object"""
    if isinstance(v,tuple) and type(v) is tuple: v=tuple(share(x,pool) for x in v)
    elif isinstance(v,list): return [share(x,pool) for x in v]
    elif isinstance(v,tuple): v=type(v)(*(share(x,pool) for x in v))
    try: return pool.setdefault((type(v),v),v)
    except TypeError: return v
print(ROOT)
for name in ("sample-heavy","sample-regular"):
    u=user(db,name); 
    for _ in range(2): h=pb.load_border_history(db,u,T)
    a=tm.process_time(); s0=hc._size(vars(h)); b=tm.process_time(); s1=once(vars(h),set()); c=tm.process_time()
    print(name,f"counted today {s0/1048576:.2f} MB in {(b-a)*1000:.0f} ms; each object once {s1/1048576:.2f} MB in {(c-b)*1000:.0f} ms")
    for k,v in sorted(vars(h).items(),key=lambda kv:-hc._size(kv[1]))[:7]: print(f"    {k:18s} {hc._size(v)/1048576:5.2f} MB, once {once(v,set())/1048576:5.2f} MB, {len(v) if hasattr(v,'__len__') else ''} rows")
    a=tm.process_time(); pool={}; g={k:(share(v,pool) if not callable(v) and k!='_stats' else v) for k,v in vars(h).items()}; b=tm.process_time(); print(f"    shared equal values: {once(g,set())/1048576:.2f} MB, sharing cost {(b-a)*1000:.0f} ms")
    if hasattr(h,"lift_sets"):
        from collections import Counter
        print("    lift sets",len(h.lift_sets),"different",len(set(h.lift_sets)))
gc.collect(); tracemalloc.start(); u=user(db,"sample-heavy"); m0=tracemalloc.get_traced_memory()[0]; h=pb.load_border_history(db,u,T); db.expunge_all(); gc.collect(); print(f"really held by the interpreter for heavy: {(tracemalloc.get_traced_memory()[0]-m0)/1048576:.2f} MB")
