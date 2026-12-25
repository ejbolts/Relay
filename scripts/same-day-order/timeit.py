"""timeit.py <checkout> <db> : median ms of the reads, on a user's whole history"""
import sys, os, time, statistics, shutil, tempfile
root, db_path = sys.argv[1:3]
tmp = tempfile.mkdtemp(); shutil.copy(db_path, tmp + '/relay.db')
os.environ.update(GYM_DATA_DIR=tmp, GYM_DATABASE_PATH=tmp + '/relay.db', GYM_SEED_SAMPLE_DATA='false')
sys.path.insert(0, root + '/backend')
from datetime import date, timedelta
from sqlalchemy import select, func
from app.database import SessionLocal
from app import tracker, sharing, training_metrics
from app.models import User, TrainingWorkout, WorkoutMovement
with SessionLocal() as db:
    uid = db.execute(select(TrainingWorkout.user_id).group_by(TrainingWorkout.user_id).order_by(func.count().desc())).scalars().first()
    ex = db.execute(select(WorkoutMovement.exercise_id).join(TrainingWorkout).where(TrainingWorkout.user_id == uid).group_by(WorkoutMovement.exercise_id).order_by(func.count().desc())).scalars().first()
    n = db.scalar(select(func.count()).select_from(TrainingWorkout).where(TrainingWorkout.user_id == uid))
from app.models import MachinePhoto
with SessionLocal() as db: photo = db.scalar(select(MachinePhoto.id).where(MachinePhoto.user_id == uid))
reads = {
 'baselines': lambda d, u: tracker.exercise_history_baselines(d, u, date.today() - timedelta(days=90)),
 'exercise progress': lambda d, u: tracker.exercise_progress(ex, d, u, None),
 'exercise list': lambda d, u: tracker.exercise_library_progress(d, u, None),
 'all workouts': lambda d, u: tracker.workouts_between(d, u.id),
 '3 months of workouts': lambda d, u: tracker.workouts_between(d, u.id, date.today() - timedelta(days=90)),
 'dashboard summary': lambda d, u: training_metrics.summary_workouts(d, u.id),
 'last machine': lambda d, u: tracker.last_used_machine_photos(ex, d, u),
 'feed page': lambda d, u: sharing.workout_timeline_data(u, d, 0, 10),
 'profile page': lambda d, u: sharing.shared_workouts_data(u.id, u, d, 0, 10, None, None, None, None, None, None, None),
 'friends latest': lambda d, u: sharing.latest_workouts(d, [i for (i,) in d.execute(select(User.id))]),
 'photo workouts': lambda d, u: tracker.machine_photo_workouts(photo, d, u),
 'profile calendar': lambda d, u: sharing.shared_consistency(d, u.id),
}
only = sys.argv[3:]
print(n, 'workouts')
for name, read in reads.items():
    if only and name not in only: continue
    t = []
    for i in range(12 if name != 'all workouts' else 4):
        with SessionLocal() as db:
            user = db.get(User, uid)
            try:
                a = time.process_time(); read(db, user); t.append((time.process_time() - a) * 1000)
            except Exception as e:
                t = [str(e)[:80]]; break
    t = sorted(t[1:]) if len(t) > 1 else t
    print(f'{name:22}', t if isinstance(t[0], str) else f'min {t[0]:7.1f}  median {statistics.median(t):7.1f}')
shutil.rmtree(tmp)
