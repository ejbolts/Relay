"""What earlier imports from the same app left behind, so that a newer export adds only what is new.

An app's export always holds the whole history. After an import, the member may rename an
exercise, merge it into another, correct a workout or delete it, and comparing names and sets
alone would then add those workouts a second time. Each import batch therefore remembers which
exercise every name in its file became, and which workout every session became.

Batches from before this was kept only know the exercises they created and the workouts they
added; `tracker_csv.recognise_sessions` compares the sets of those.
"""

import hashlib
import json
from collections import defaultdict
from collections.abc import Collection, Iterable
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from .exercise_aliases import canonical_exercise_name
from .exercise_merge import exercise_aliases
from .models import ImportBatch, TrainingWorkout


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
    # A session's fingerprint: the workouts it became, deleted ones too.
    sessions: dict[str, list[str]] = field(default_factory=lambda: defaultdict(list))
    # The workouts these imports added.
    imported: set[str] = field(default_factory=set)
    # Which of all these workouts the account still has.
    present: set[str] = field(default_factory=set)

    def exercise_id(self, file_name: str, read_as: str) -> str | None:
        return (
            self.names.get(name_key(file_name))
            or self.created.get(created_key(read_as))
            or self.created.get(created_key(file_name))
        )

    def take(self, fingerprint: str, *, present: bool) -> str | None:
        """A workout this session became, once: the same session can be in a file twice."""
        ids = self.sessions.get(fingerprint, [])
        found = next((item for item in ids if (item in self.present) == present), None)
        if found is not None:
            ids.remove(found)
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

    for workout_ids, exercises, names, sessions in db.execute(
        select(
            ImportBatch.workout_ids,
            ImportBatch.exercises,
            ImportBatch.exercise_names,
            ImportBatch.sessions,
        )
        .where(ImportBatch.user_id == user_id, ImportBatch.source == source)
        .order_by(ImportBatch.created_at, ImportBatch.id)
    ):
        memory.imported.update(workout_ids or ())
        for snapshot in exercises or ():
            remember(memory.created, created_key(snapshot["name"]), snapshot["id"])
        for name, exercise_id in (names or {}).items():
            remember(memory.names, name, exercise_id)
        for fingerprint, workout_id in sessions or ():
            if workout_id not in memory.sessions[fingerprint]:
                memory.sessions[fingerprint].append(workout_id)
    if memory.imported or memory.sessions:
        memory.present = set(
            db.scalars(select(TrainingWorkout.id).where(TrainingWorkout.user_id == user_id))
        )
    return memory


def forget_workouts(db: Session, user_id: str, workout_ids: Collection[str]) -> None:
    """An undone import can be imported again: its workouts do not count as deleted."""
    gone = set(workout_ids)
    for batch in db.scalars(
        select(ImportBatch).where(ImportBatch.user_id == user_id, ImportBatch.sessions.is_not(None))
    ):
        kept = [item for item in batch.sessions if item[1] not in gone]
        if len(kept) != len(batch.sessions):
            batch.sessions = kept
