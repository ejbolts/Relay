"""App modules on a private copy, in process."""
import os, sys, shutil, time as _time
D=os.environ.get("INPROC_DATA","/tmp/relay-review/b-proposer/data")
if not os.path.exists(D): shutil.copytree("/tmp/relay-sample", D)
for k in [k for k in os.environ if k.startswith("GYM_")]: del os.environ[k]
os.environ.update(GYM_DATA_DIR=D, GYM_DATABASE_PATH=D+"/relay.db", GYM_SEED_SAMPLE_DATA="false", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=D+"/vapid.pem", GYM_YOUTUBE_MOCK_MODE="true")
ROOT=os.environ.get("INPROC_ROOT","/home/user/wt/b-proposer")
os.chdir(ROOT); sys.path.insert(0,ROOT+"/backend"); sys.dont_write_bytecode=True
import app.main as main
from app.database import SessionLocal, engine
from app.models import *
from sqlalchemy import select, text
def user(db,name="sample-heavy"): return db.scalar(select(User).where(User.username==name))
def best(f,n=5):
    ts=[]
    for _ in range(n):
        t=_time.process_time(); f(); ts.append((_time.process_time()-t)*1000)
    ts.sort(); return round(ts[0],1), round(ts[len(ts)//2],1)
