"""App modules of ROOT on a private copy, in process. ROOT=/home/user/relay-base (base) or /home/user/wt/b-ch1 (prototype)."""
import os, sys, shutil, tempfile, atexit, time as _time
D=tempfile.mkdtemp(prefix="b-ch1-"); shutil.copytree("/tmp/relay-sample", D, dirs_exist_ok=True); atexit.register(shutil.rmtree, D, True)
for k in [k for k in os.environ if k.startswith("GYM_")]: del os.environ[k]
os.environ.update(GYM_DATA_DIR=D, GYM_DATABASE_PATH=D+"/relay.db", GYM_SEED_SAMPLE_DATA="false", GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=D+"/vapid.pem", GYM_YOUTUBE_MOCK_MODE="true", GYM_ALLOW_REGISTRATION="true", GYM_REGISTRATION_INVITE_CODE="RELAY-SAMPLE")
ROOT=os.environ.get("ROOT","/home/user/relay-base")
os.chdir(ROOT); sys.path.insert(0,ROOT+"/backend"); sys.dont_write_bytecode=True
import logging, warnings; warnings.simplefilter("ignore"); logging.disable(logging.CRITICAL)
import app.main as main
from app.database import SessionLocal, engine
from app.models import *
from sqlalchemy import select, text
def user(db,name="sample-heavy"): return db.scalar(select(User).where(User.username==name))
