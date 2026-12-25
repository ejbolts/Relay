"""answers.py <checkout> <data dir> dump <out> | time <account>: every ranking and head to head, straight from the functions."""
import json, os, sys, time, statistics
root, data, what, arg = sys.argv[1:5]
os.environ.update(GYM_DATA_DIR=data, GYM_DATABASE_PATH=f'{data}/relay.db', GYM_SEED_SAMPLE_DATA='false', GYM_YOUTUBE_MOCK_MODE='true')
sys.path.insert(0, f'{root}/backend')
import app.main  # noqa: registers everything
from sqlalchemy import select
from app.database import SessionLocal
from app.errors import *  # noqa
from app.models import Exercise, User
from app import lift_comparison as lc
assert lc.__file__.startswith(root), lc.__file__
with SessionLocal() as db:
    users = db.scalars(select(User).order_by(User.username)).all()
    if what == 'dump':
        out = {}
        for u in users:
            for e in db.scalars(select(Exercise).where(Exercise.user_id == u.id).order_by(Exercise.id)).all():
                try: out[f'rank {u.username} {e.id}'] = lc.lift_leaderboard_data(e.id, u, db).model_dump(mode='json')
                except Exception as x: out[f'rank {u.username} {e.id}'] = repr(type(x))
            for m in users:
                try: out[f'vs {u.username} {m.username}'] = lc.compare_lifts_data(m.id, u, db).model_dump(mode='json')
                except Exception as x: out[f'vs {u.username} {m.username}'] = repr(type(x))
        json.dump(out, open(arg, 'w'))
        print(len(out), 'answers', sum(len(v['entries']) for k, v in out.items() if k.startswith('rank') and isinstance(v, dict)), 'places')
    else:
        u = next(x for x in users if x.username == arg)
        from sqlalchemy import func
        from app.models import WorkoutMovement, WorkoutSet
        ex = db.execute(select(Exercise.id, Exercise.name, func.count(WorkoutSet.id)).join(WorkoutMovement, WorkoutMovement.exercise_id == Exercise.id).join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id).where(Exercise.user_id == u.id, Exercise.kind == 'STRENGTH').group_by(Exercise.id).order_by(func.count(WorkoutSet.id).desc())).first()
        other = next(x for x in users if x.username == ('sample-heavy' if arg != 'sample-heavy' else 'sample-regular'))
        def t(f, n=15):
            r = []
            for _ in range(n):
                db.expire_all(); a = time.process_time(); f(); r.append((time.process_time() - a) * 1000)
            return round(statistics.median(r), 1)
        lc.lift_leaderboard_data(ex.id, u, db); lc.compare_lifts_data(other.id, u, db)
        print(json.dumps({'ranking': t(lambda: lc.lift_leaderboard_data(ex.id, u, db)), 'versus': t(lambda: lc.compare_lifts_data(other.id, u, db)), 'lift': ex.name, 'sets': ex[2]}))
