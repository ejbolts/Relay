from inproc import *
import cProfile,pstats,io
from datetime import date
import app.tracker as t, app.profile_borders as pb, app.profile_badges as pbg, app.border_impact as bi
from app.profile_history_cache import _size
from app.training_metrics import *
T=date.today(); S=date(2026,10,1)
db=SessionLocal(); u=user(db)
def fresh(f):
    def g():
        global db,u
        db.close(); db=SessionLocal(); u=user(db); return f()
    return g
fs={
 "records": fresh(lambda:t.personal_records(db,u,None,None,True,True)),
 "records_compact": fresh(lambda:t.personal_records(db,u,None,None,False,False)),
 "replay_only": fresh(lambda:replay_workouts(db,u.id,date.min)),
 "replay_events": fresh(lambda:list(personal_record_events(replay_workouts(db,u.id,date.min),t.BodyweightHistory(db,u.id),t.normalising_factors(db,u.id)))),
 "baselines": fresh(lambda:t.exercise_history_baselines(db,u,S)),
 "library": fresh(lambda:t.exercise_library_progress(db,u,None)),
 "border_history": fresh(lambda:pb.load_border_history(db,u,T)),
}
names=sys.argv[1:] or list(fs)
for n in names:
    fs[n](); print(n, best(fs[n],7))
    if os.environ.get("P"):
        p=cProfile.Profile(); p.enable(); fs[n](); p.disable(); s=io.StringIO(); pstats.Stats(p,stream=s).sort_stats("tottime").print_stats(16); print("\n".join(l[:160] for l in s.getvalue().splitlines()[6:]))
h=pb.load_border_history(db,u,T)
print("stats", best(lambda:pb.compute_border_stats(h,T)), "size", _size(vars(h)), "lift_sets",len(h.lift_sets))
for k,v in vars(h).items(): print("  ",k,_size(v))
