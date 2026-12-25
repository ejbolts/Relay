"""rewards.py <checkout> <out.json> [swapped]: records, borders, badges and bests of every sample account.
`swapped` first gives every account many days with two sessions, saved the other way round."""
import sys, os, json, shutil, tempfile, sqlite3
root, out = map(os.path.abspath, sys.argv[1:3]); swapped = len(sys.argv) > 3
tmp = tempfile.mkdtemp(); shutil.copytree('/tmp/relay-sample', tmp + '/d'); d = tmp + '/d'
if swapped:
    c = sqlite3.connect(d + '/relay.db')
    n = 0
    for (uid,) in c.execute('select id from users').fetchall():
        rows = c.execute('select id, workout_date, category, name from training_workouts where user_id=? order by workout_date, created_at', (uid,)).fetchall()
        used = set()
        for i, (a, day, category, name) in enumerate(rows):
            if a in used or i % 2: continue
            b = next((r[0] for r in rows[i + 1:i + 12] if r[3] == name and r[2] == category and r[0] not in used), None)
            if not b: continue
            used |= {a, b}
            # b joins a's day; a was the evening's and saved first, b the morning's and saved last
            c.execute("update training_workouts set start_time='18:00:00.000000', end_time='19:00:00.000000', created_at=? where id=?", (day + ' 19:00:00.000000', a))
            c.execute("update training_workouts set workout_date=?, start_time='07:00:00.000000', end_time='08:00:00.000000', created_at=? where id=?", (day, day + ' 21:00:00.000000', b))
            n += 1
    c.commit(); c.close(); print('days changed', n)
os.environ.update(GYM_DATA_DIR=d, GYM_DATABASE_PATH=d + '/relay.db', GYM_SEED_SAMPLE_DATA='false', GYM_YOUTUBE_MOCK_MODE='true', GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=d + '/v.pem')
os.chdir(tmp); sys.path.insert(0, root + '/backend')
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from app.database import SessionLocal
from app.config import get_settings
from app.auth import create_user_session
from app.models import User
from app.main import create_app
from app.training_metrics import rebuild_personal_records
from app import tracker
from datetime import date, timedelta
assert tracker.__file__.startswith(root)
result = {}
settings = get_settings()
with SessionLocal() as db:
    users = [(u.id, u.username) for u in db.scalars(select(User).order_by(User.username))]
app = create_app(settings)
with TestClient(app) as client:
    for uid, name in users:
        with SessionLocal() as db:
            user = db.get(User, uid)
            rebuild_personal_records(db, uid); db.commit()
            token = create_user_session(db, user, settings, 'x'); db.commit()
            records = [list(map(str, r)) for r in db.execute(text("select exercise_id, workout_id, set_id, record_type, value, achieved_date from personal_records where user_id=:u order by 1,2,3,4,5"), {'u': uid})]
        client.cookies.clear(); client.cookies.set(settings.session_cookie, token)
        got = {'records table': records}
        for path in ('/api/personal-records', '/api/profile/borders', '/api/profile/badges', '/api/profile/collection', '/api/profile/collection/progress?start=2026-12-01&end=2026-12-25'):
            r = client.get(path); got[path] = r.json() if r.status_code == 200 else r.status_code
        for before in (date.today() - timedelta(days=90), date.today() + timedelta(days=1)):
            r = client.get('/api/exercise-history-baselines', params={'before': str(before)}); assert r.status_code == 200, r.text
            for row in r.json(): got.setdefault(f'bests {before}', {})[row['exercise_id']] = {k: v for k, v in row.items() if k != 'latest'}
            got[f'latest {before}'] = {row['exercise_id']: (row['latest'] or {}).get('workout_id') for row in r.json()}
        with SessionLocal() as db:
            for table in ('profile_border_unlocks', 'profile_badge_unlocks'):
                try: got[table] = [list(map(str, r)) for r in db.execute(text(f'select * from {table} where user_id=:u order by 1,2,3'), {'u': uid})]
                except Exception as e: got[table] = str(e)[:60]; db.rollback()
        result[name] = got
json.dump(result, open(out, 'w'), sort_keys=True, default=str)
print(len(result), 'accounts', sum(len(v['records table']) for v in result.values()), 'records')
shutil.rmtree(tmp)
