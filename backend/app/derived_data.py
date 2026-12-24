"""Start-up upkeep of what the server derives from each account's history.

Saves, imports, merges, restores and exercise edits keep an account's personal records and the
cardio sessions mirrored from its workouts up to date as they happen. Start-up used to redo both
for every account on every start, which took seconds and grew with every account's history. It
now redoes them only when they may have been derived differently: when the backend's code or
the database's migrations differ from those of the last full rebuild, recorded in
`server_settings`. A restart of the same release (a reboot, a crash, a frontend-only deploy)
skips it. Deleting the `derived_data_fingerprint` server setting forces a full rebuild on the
next start.

Default exercises are still seeded for every account on each start (it is quick). An account
whose exercises that changes (a renamed default, filled-in equipment, a promoted custom
exercise) has its records and cardio sessions rebuilt, as those depend on the exercise.
"""

from __future__ import annotations

import hashlib
import logging
from itertools import batched
from pathlib import Path

from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

from .models import ServerSetting, User
from .repeated_exercises import join_repeated_exercises, repeated_exercises
from .tracker import (
    bump_workout_cache_revision,
    seed_default_exercises,
    sync_all_workout_cardio_sessions,
    sync_workout_cardio_sessions,
    workout_cache_revision,
)
from .training_metrics import rebuild_personal_records

logger = logging.getLogger(__name__)

FINGERPRINT_KEY = "derived_data_fingerprint"
JOINED_AT_ONCE = 20
APP_DIR = Path(__file__).resolve().parent


def code_fingerprint() -> str:
    """A digest of every backend module, so any code change counts as a possible rule change."""
    digest = hashlib.sha256()
    for path in sorted(APP_DIR.glob("*.py")):
        digest.update(path.name.encode())
        digest.update(b"\0")
        digest.update(path.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


# Read once, when the code is loaded, so it describes the code that is running.
CODE_FINGERPRINT = code_fingerprint()


def migration_version(db: Session) -> str:
    if not inspect(db.connection()).has_table("alembic_version"):
        return ""
    return ",".join(sorted(db.scalars(text("SELECT version_num FROM alembic_version"))))


def derived_data_fingerprint(db: Session) -> str:
    return f"{CODE_FINGERPRINT}:{migration_version(db)}"


def rebuild_derived_data(db: Session, user_id: str) -> None:
    """Re-derives one account's mirrored cardio sessions, then its personal records."""
    sync_all_workout_cardio_sessions(db, user_id)
    rebuild_personal_records(db, user_id)


def join_earlier_merges(db: Session, user_ids: list[str]) -> int:
    """Joins the entries of workouts an earlier release left with an exercise twice after a merge.

    Commits a few workouts at a time, so it never holds the database for long and can stop
    anywhere: each workout is whole before and after, and the next start goes on with the rest,
    as the fingerprint is only stored once everything is done.
    """
    joined = 0
    for user_id in user_ids:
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
    return joined


def refresh_derived_data(db: Session) -> bool:
    """Seeds every account's default exercises, then rebuilds records and mirrored cardio
    sessions where they may be out of date. Returns whether every account was rebuilt. Commits.
    """
    user_ids = list(db.scalars(select(User.id)))
    changed = []
    for user_id in user_ids:
        before = workout_cache_revision(db, user_id)
        seed_default_exercises(db, user_id)
        if workout_cache_revision(db, user_id) != before:
            changed.append(user_id)
    fingerprint = derived_data_fingerprint(db)
    stored = db.get(ServerSetting, FINGERPRINT_KEY)
    full = stored is None or stored.value != fingerprint
    if full and (joined := join_earlier_merges(db, user_ids)):
        logger.info("Joined exercises that were in a workout twice", extra={"count": joined})
    # One account at a time, so memory holds one account's history rather than everyone's.
    for user_id in user_ids if full else changed:
        rebuild_derived_data(db, user_id)
    if stored is None:
        db.add(ServerSetting(key=FINGERPRINT_KEY, value=fingerprint))
    else:
        stored.value = fingerprint
    db.commit()
    if full:
        logger.info("Rebuilt derived data for every account", extra={"count": len(user_ids)})
    elif changed:
        logger.info("Rebuilt derived data for changed accounts", extra={"count": len(changed)})
    return full
