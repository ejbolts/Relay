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
from pathlib import Path

from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

from .former_records import StrengthRecords, keep_former_records, stored_strength_records
from .member_day import member_today
from .models import ServerSetting, User, utc_now
from .profile_badges import sync_badges
from .profile_borders import borders_for, load_border_history
from .tracker import (
    seed_default_exercises,
    sync_all_workout_cardio_sessions,
    workout_cache_revision,
)
from .training_metrics import rebuild_personal_records

logger = logging.getLogger(__name__)

FINGERPRINT_KEY = "derived_data_fingerprint"
# When this server first ran the present record rule. A changed rule takes a new key, so the first
# start with it keeps the awards of the one before, whichever that was.
RECORD_RULE_KEY = "record_rule_2_since"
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


def records_before_present_rule(db: Session) -> dict[str, StrengthRecords]:
    """Each account's stored records at the first start with the present record rule, when they
    are still the former rule's. See former_records.

    The borders and badges each account has by then are recorded with their days, as opening its
    collection would, since the present rule can also add records from before those days.
    """
    before = {}
    today = member_today()
    for user in db.scalars(select(User)).all():
        history = load_border_history(db, user, today)
        borders_for(db, user, today, history)
        sync_badges(db, user, today, history)
        before[user.id] = stored_strength_records(db, user.id)
    return before


def refresh_derived_data(db: Session) -> bool:
    """Seeds every account's default exercises, then rebuilds records and mirrored cardio
    sessions where they may be out of date. Returns whether every account was rebuilt. Commits.
    """
    new_rule = db.get(ServerSetting, RECORD_RULE_KEY) is None
    former = records_before_present_rule(db) if new_rule else {}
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
    # One account at a time, so memory holds one account's history rather than everyone's.
    for user_id in user_ids if full else changed:
        rebuild_derived_data(db, user_id)
        if user_id in former:
            keep_former_records(db, user_id, former[user_id])
    if new_rule:
        # With the kept and the rebuilt records, so a start that is cut short does it all again.
        db.add(ServerSetting(key=RECORD_RULE_KEY, value=utc_now().isoformat()))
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
