from inproc import *
import cProfile, pstats, time as tm, datetime as dt
import app.profile_borders as pb, app.profile_history_cache as hc
db=SessionLocal(); T=dt.date.today(); u=user(db,sys.argv[1] if len(sys.argv)>1 else "sample-heavy")
for _ in range(2): h=pb.load_border_history(db,u,T)
ts=[];ss=[];cs=[]
for _ in range(9):
    db.expunge_all(); u=user(db,"sample-heavy" if len(sys.argv)<2 else sys.argv[1])
    a=tm.process_time(); h=pb.load_border_history(db,u,T); b=tm.process_time(); s=hc._size(vars(h)); c=tm.process_time(); pb.compute_border_stats(h,T); d=tm.process_time()
    ts.append((b-a)*1000); ss.append((c-b)*1000); cs.append((d-c)*1000)
print(ROOT, "load",sorted(round(x) for x in ts),"size",sorted(round(x) for x in ss),"stats",sorted(round(x) for x in cs), f"{s/1048576:.2f} MB")
def once(v,seen):
    if id(v) in seen: return 0
    seen.add(id(v)); n=sys.getsizeof(v)
    if isinstance(v,(list,tuple,frozenset,set)): n+=sum(once(x,seen) for x in v)
    elif isinstance(v,dict): n+=sum(once(x,seen) for x in v.keys())+sum(once(x,seen) for x in v.values())
    return n
print("once all", round(once({k:v for k,v in vars(h).items() if k!='_stats'},set())/1048576,2))
seen=set()
for k,v in vars(h).items(): print("   ",k, len(v) if hasattr(v,'__len__') else '', round(once(v,seen)/1024),"KB")
if os.environ.get("PROF"):
    p=cProfile.Profile(); db.expunge_all(); u=user(db); p.enable(); pb.load_border_history(db,u,T); p.disable(); pstats.Stats(p).sort_stats("cumtime").print_stats(28)
