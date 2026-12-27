"""What earlier imports from the same app left behind, so that a newer export adds only what is new.

An app's export always holds the whole history. After an import, the member may rename an
exercise, merge it into another, correct a workout or delete it, and comparing names and sets
alone would then add those workouts a second time. Each import therefore remembers which exercise
every name in its file became, and which workout every session became, in the account setting
`import_memory:<batch id>`. Only imports read it: `user_settings.py` leaves keys with a colon out
of what every request loads.

A workout that was deleted and brought in again is one session, not two: the import that brings it
back also keeps which deleted workout the new one stands for (`replaced`). Undoing that import
drops this too, and the session counts as deleted again.

Imports from before this was kept only know the exercises they created and the workouts they
added. A session that has only its day and sets in common with one of those is never taken for it:
the review says so and the member decides (`tracker_csv.similar_sessions`).
"""

import hashlib
import json
from collections import defaultdict
from collections.abc import Collection, Iterable
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .exercise_aliases import canonical_exercise_name
from .exercise_merge import exercise_aliases
from .models import ImportBatch, TrainingWorkout, UserSetting
from .training_metrics import set_setting

PREFIX = "import_memory:"


def name_key(name: str) -> str:
    return " ".join(name.split()).casefold()


def created_key(name: str) -> str:
    """The key of an exercise an import created: it is named by the standard name."""
    return canonical_exercise_name(name).casefold()


def session_fingerprint(sets: Iterable[tuple]) -> str:
    """Identify a session by its day and what the file says was done, in any order.

    The workout's own name and details an app may add or work out again later (notes, tags, body
    weight, percentiles) are left out.
    """
    lines = sorted(json.dumps(item, default=str) for item in sets)
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()[:16]


@dataclass
class ImportMemory:
    # The name in the file, and for older batches the name an exercise was created under.
    names: dict[str, str] = field(default_factory=dict)
    created: dict[str, str] = field(default_factory=dict)
    # A session's fingerprint: the workouts it became, deleted ones too. One that was brought back
    # is listed as the workout it is now.
    sessions: dict[str, list[str]] = field(default_factory=lambda: defaultdict(list))
    # The workouts that imports added, whichever app they were from.
    imported: set[str] = field(default_factory=set)
    # Those of them kept without the session they were, by imports from before this was kept.
    unrecorded: set[str] = field(default_factory=set)
    # The workouts the account still has, with their names.
    present: dict[str, str] = field(default_factory=dict)
    # The deleted workouts that each later one stands for.
    before: dict[str, list[str]] = field(default_factory=lambda: defaultdict(list))
    # The day of the last import from this app.
    last_import: date | None = None

    def exercise_id(self, file_name: str, read_as: str) -> str | None:
        return (
            self.names.get(name_key(file_name))
            or self.created.get(created_key(read_as))
            or self.created.get(created_key(file_name))
        )

    def take(self, fingerprint: str, *, present: bool, name: str | None = None) -> str | None:
        """A workout this session became, once: the same session can be in a file twice."""
        ids = self.sessions.get(fingerprint, [])
        found = next(
            (
                item
                for item in ids
                if (item in self.present) == present
                and (name is None or name == self.present[item])
            ),
            None,
        )
        if found is not None:
            ids.remove(found)
        return found


def memory_rows(db: Session, user_id: str) -> list[UserSetting]:
    return list(
        db.scalars(
            select(UserSetting).where(
                UserSetting.user_id == user_id, UserSetting.key.startswith(PREFIX)
            )
        )
    )


def remember_import(
    db: Session,
    batch: ImportBatch,
    exercises: dict[str, str],
    sessions: list[tuple[str, str]],
    replaced: dict[str, str],
) -> None:
    """Keep what the file became: the exercise of each name, (fingerprint, workout id) by session,
    and the workout that now stands for each deleted one."""
    value = {"exercises": exercises, "sessions": sessions, "replaced": replaced}
    set_setting(db, batch.user_id, PREFIX + batch.id, json.dumps(value, separators=(",", ":")))


def assumed_replaced(
    memory: ImportMemory, replaced: dict[str, str], sessions: list[list[str]]
) -> dict[str, str]:
    """What an import brought back before it kept this: a session deleted since an earlier import.

    It may have been another one with the same sets instead. Then the deleted one is offered once
    more, and the review says that it is from before the last import.
    """
    found: dict[str, str] = {}
    for fingerprint, workout_id in sessions:
        for known in memory.sessions.get(fingerprint, ()):
            earlier = replaced.get(known, known)
            if earlier not in memory.present and earlier not in found and earlier != workout_id:
                found[earlier] = workout_id
                break
    return found


def load_import_memory(
    db: Session, user_id: str, source: str, owned: Collection[str]
) -> ImportMemory:
    """Later imports win. A merged exercise is the one it became; a deleted one is left out."""
    memory = ImportMemory()
    merged = exercise_aliases(db, user_id)

    def remember(names: dict[str, str], key: str, exercise_id: str) -> None:
        exercise_id = merged.get(exercise_id, exercise_id)
        if exercise_id in owned:
            names[key] = exercise_id

    saved = {row.key: json.loads(row.value) for row in memory_rows(db, user_id)}
    if saved:
        memory.present = {
            workout_id: name
            for workout_id, name in db.execute(
                select(TrainingWorkout.id, TrainingWorkout.name).where(
                    TrainingWorkout.user_id == user_id
                )
            )
        }
    replaced: dict[str, str] = {}
    for batch_id, batch_source, created_at, workout_ids, exercises in db.execute(
        select(
            ImportBatch.id,
            ImportBatch.source,
            ImportBatch.created_at,
            ImportBatch.workout_ids,
            ImportBatch.exercises,
        )
        .where(ImportBatch.user_id == user_id)
        .order_by(ImportBatch.created_at, ImportBatch.id)
    ):
        kept = saved.get(PREFIX + batch_id, {})
        memory.imported.update(workout_ids or ())
        # Names mean something only within one app; the same day, names and sets are the same
        # session whichever app the member said the file is from.
        if batch_source == source:
            memory.last_import = created_at.date()
            for snapshot in exercises or ():
                remember(memory.created, created_key(snapshot["name"]), snapshot["id"])
            for name, exercise_id in kept.get("exercises", {}).items():
                remember(memory.names, name, exercise_id)
        sessions = kept.get("sessions", ())
        newer = kept.get("replaced")
        if newer is None:
            newer = assumed_replaced(memory, replaced, sessions)
        if newer:
            replaced = {old: newer.get(new, new) for old, new in replaced.items()} | newer
        for fingerprint, workout_id in sessions:
            memory.sessions[fingerprint].append(workout_id)
    memory.unrecorded = memory.imported.difference(*memory.sessions.values())
    for fingerprint, ids in memory.sessions.items():
        memory.sessions[fingerprint] = list(dict.fromkeys(replaced.get(item, item) for item in ids))
    for old, new in replaced.items():
        memory.before[new].append(old)
    return memory


def forget_import(db: Session, batch: ImportBatch) -> None:
    """An undone import can be imported again: its workouts do not count as deleted.

    What it had brought back is a deleted workout once more, for every import that knows it.
    """
    gone = set(batch.workout_ids)
    rows = {row.key: row for row in memory_rows(db, batch.user_id)}
    own = rows.pop(PREFIX + batch.id, None)
    before: dict[str, str] = {}
    if own is not None:
        brought_back = json.loads(own.value).get("replaced", {})
        before = {new: old for old, new in brought_back.items() if new in gone}
        db.delete(own)
    for row in rows.values():
        saved = json.loads(row.value)
        kept = {
            **saved,
            "sessions": [
                [fingerprint, before.get(workout_id, workout_id)]
                for fingerprint, workout_id in saved["sessions"]
                if workout_id not in gone or workout_id in before
            ],
        }
        if "replaced" in saved:
            kept["replaced"] = {
                old: before.get(new, new)
                for old, new in saved["replaced"].items()
                if old not in gone
            }
        if kept != saved:
            row.value = json.dumps(kept, separators=(",", ":"))
