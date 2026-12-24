"""Records as they stood before 1.5.0, for the awards an account already had.

1.5.0 changed which sets can be a record: more help on an assisted lift no longer is one, an empty
weight on a bodyweight lift reads as 0, and pounds an import rounded are the pounds typed in the app
(see relative_strength.body_load). Each can take a record away, and with it a border or badge earned
by setting records. Those are kept: the first start with the present rule compares each account's
stored records with the ones it works out, and for awards alone an exercise that comes out
differently keeps the records it had beside its present ones.

A kept record names the account's own workout, so deleting the training that earned an award still
takes the award away.
"""

from __future__ import annotations

import json
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from .exercise_merge import exercise_aliases
from .models import PersonalRecord, PersonalRecordType, UserSetting
from .training_metrics import set_setting

# {exercise id: [ids of the workouts with a strength record in it]}, on the account.
FORMER_RECORDS_KEY = "former_records:strength"

StrengthRecords = dict[str, set[str]]


def stored_strength_records(db: Session, user_id: str) -> StrengthRecords:
    """The workouts holding a strength record in each of the account's exercises."""
    records: StrengthRecords = defaultdict(set)
    for exercise_id, workout_id in db.execute(
        select(PersonalRecord.exercise_id, PersonalRecord.workout_id).where(
            PersonalRecord.user_id == user_id,
            PersonalRecord.record_type.in_(
                [PersonalRecordType.RELATIVE_STRENGTH, PersonalRecordType.ESTIMATED_1RM]
            ),
        )
    ):
        records[exercise_id].add(workout_id)
    return records


def keep_former_records(db: Session, user_id: str, before: StrengthRecords) -> None:
    """Store the exercises whose records the present rule worked out differently. No commit."""
    now = stored_strength_records(db, user_id)
    differ = {
        exercise_id: sorted(workouts)
        for exercise_id, workouts in before.items()
        if workouts != now.get(exercise_id)
    }
    if differ:
        set_setting(db, user_id, FORMER_RECORDS_KEY, json.dumps(differ))


def former_records(db: Session, user_id: str) -> list[tuple[str, str]]:
    """(exercise id, workout id) of each record kept for the account's awards."""
    stored = db.get(UserSetting, (user_id, FORMER_RECORDS_KEY))
    if stored is None:
        return []
    merged = exercise_aliases(db, user_id)
    return sorted(
        {
            (merged.get(exercise_id, exercise_id), workout_id)
            for exercise_id, workouts in json.loads(stored.value).items()
            for workout_id in workouts
        }
    )
