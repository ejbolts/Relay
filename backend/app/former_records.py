"""Records as they stood under earlier rules, for the awards an account already had.

1.5.0 changed which sets can be a record: more help on an assisted lift no longer is one, an empty
weight on a bodyweight lift reads as 0, and pounds an import rounded are the pounds typed in the app
(see relative_strength.body_load). Each can take a record away, and with it a border or badge earned
by setting records. Those are kept: the first start with the present rule compares each account's
stored records with the ones it works out, and for awards alone an exercise that comes out
differently keeps the records it had beside its present ones.

The records of each rule are a list of their own. Old Rival goes by the time between two records, so
one that another rule put in between would take it away.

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

# [{exercise id: [ids of the workouts with a strength record in it]}, one for each rule], on the
# account. A single one without the list is from before there was more than one.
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


def read_records(value: object) -> list[StrengthRecords]:
    """Kept records as stored, without anything of another shape (an archive's)."""
    try:
        found = json.loads(value) if isinstance(value, str) else None
    except (ValueError, RecursionError):
        return []
    return [
        {
            exercise_id: {item for item in workouts if isinstance(item, str)}
            for exercise_id, workouts in records.items()
            if isinstance(workouts, list)
        }
        for records in (found if isinstance(found, list) else [found])
        if isinstance(records, dict)
    ]


def keep_former_records(db: Session, user_id: str, *before: StrengthRecords) -> None:
    """Store the exercises whose records the present rule worked out differently, beside those
    kept already. No commit."""
    now = stored_strength_records(db, user_id)
    stored = db.get(UserSetting, (user_id, FORMER_RECORDS_KEY))
    kept = read_records(stored.value) if stored else []
    for records in before:
        changed = {
            exercise_id: workouts
            for exercise_id, workouts in records.items()
            if workouts != now.get(exercise_id)
        }
        if changed and changed not in kept:
            kept.append(changed)
    if kept:
        value = [
            {exercise_id: sorted(workouts) for exercise_id, workouts in records.items()}
            for records in kept
        ]
        set_setting(db, user_id, FORMER_RECORDS_KEY, json.dumps(value))


def former_records(db: Session, user_id: str) -> list[list[tuple[str, str]]]:
    """(exercise id, workout id) of each record kept for the account's awards, by rule."""
    stored = db.get(UserSetting, (user_id, FORMER_RECORDS_KEY))
    if stored is None:
        return []
    merged = exercise_aliases(db, user_id)
    return [
        sorted(
            {
                (merged.get(exercise_id, exercise_id), workout_id)
                for exercise_id, workouts in records.items()
                for workout_id in workouts
            }
        )
        for records in read_records(stored.value)
    ]
