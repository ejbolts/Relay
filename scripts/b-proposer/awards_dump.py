from inproc import *
import json, hashlib, app.profile_borders as pb, app.profile_badges as bd, app.border_impact as bi
from datetime import date, timedelta
db=SessionLocal(); out={}; T=date.today()
users=[(u.id,u.username) for u in db.scalars(select(User))]
for uid,name in users:
    for d in (0,37,400,900):
        u=db.get(User,uid); h=pb.load_border_history(db,u,T-timedelta(days=d)); st=h.stats_on(T-timedelta(days=d))
        out[f"{name}/{d}"]={"v":{k:round(v,6) if isinstance(v,float) else v for k,v in st.values.items()},"s":{k:v.model_dump(mode="json") for k,v in st.streaks.items()},"dates":[str(x) for x in h.dates()][-5:],"sbw":sorted((str(a),b) for a,b in h.set_body_weights.items()),"bench":str(sorted(bd.bodyweight_bench_days(h,u.sex)))[-600:], "reg":sorted((str(a),sorted(b)) for a,b in h.region_days)[-50:], "lift":len(h.lift_sets), "found":{k:str(v) for k,v in sorted(bd.found_badges(db,u,h).days.items())}}
json.dump(out,open(sys.argv[1],"w"),sort_keys=True,indent=0,default=str)
print(len(out))
