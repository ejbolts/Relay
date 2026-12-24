"""Workouts that an earlier release left with an exercise twice after a merge.

Such a workout could not be saved again. Merges and saves join its entries now
(`repeated_exercises.py`); this does it for the workouts nobody opens, on the first start of a
new release, before `derived_data.py` rebuilds the records and cardio sessions of every account.
"""

import logging
from itertools import batched

from sqlalchemy import select
from sqlalchemy.orm import Session

from .derived_data import FINGERPRINT_KEY, derived_data_fingerprint
from .models import ServerSetting, User
from .repeated_exercises import join_repeated_exercises, repeated_exercises
from .tracker import bump_workout_cache_revision, sync_workout_cardio_sessions

logger = logging.getLogger(__name__)

JOINED_AT_ONCE = 20


def join_earlier_merges(db: Session) -> int:
    """Joins them a few at a time and commits, so it never holds the database for long.

    It can stop anywhere: each workout is whole before and after. The next start goes on with
    the rest, as the fingerprint of the new release is only stored after the rebuild that follows.
    """
    stored = db.get(ServerSetting, FINGERPRINT_KEY)
    if stored is not None and stored.value == derived_data_fingerprint(db):
        return 0
    joined = 0
    for user_id in db.scalars(select(User.id)).all():
        repeated = repeated_exercises(db, user_id)
        for workout_ids in batched(repeated, JOINED_AT_ONCE):
            db.commit()
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            join_repeated_exercises(
                db, {item: repeated[item] for item in workout_ids}, sync_workout_cardio_sessions
            )
            bump_workout_cache_revision(db, user_id)
            db.commit()
            joined += len(workout_ids)
    if joined:
        logger.info("Joined exercises that were in a workout twice", extra={"count": joined})
    return joined
