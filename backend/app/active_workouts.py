"""Account-private live drafts. Merge independent edits, refuse ambiguous overwrites.

The shared revision also guards finishing and discarding. A tombstone prevents an offline
device from bringing back a workout another device has already ended.

With auto-save on, the logging app also sends the finished workout it would save at the
draft's inactivity cutoff (``autoSave``). It is kept only for the exact revision it describes,
so the server saves what the app would have saved without re-deriving it.

A save can arrive although its answer is lost. The app numbers its saves (``save``) and lists the
ones it never heard back about (``unanswered``); the last one that arrived is then the version its
later edits started from. Older apps send neither and are merged from ``base`` as before.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import as_utc
from .errors import api_error, format_validation_errors
from .models import ActiveWorkoutSync, TrainingWorkout, UserSetting, utc_now
from .presence import hub
from .tracker_schemas import (
    RepRange,
    TrainingWorkoutCreate,
    WorkoutCardioMetrics,
    WorkoutSetCreate,
)

logger = logging.getLogger(__name__)

AUTO_SAVE_SETTING = "workout_auto_save_minutes"


class WorkoutAutoSave(BaseModel):
    """How long after starting an unfinished workout saves itself; None asks instead."""

    after_minutes: int | None = Field(default=None, ge=30, le=720, multiple_of=15)


def auto_save_minutes(db: Session, user_id: str) -> int | None:
    row = db.get(UserSetting, (user_id, AUTO_SAVE_SETTING))
    try:
        return WorkoutAutoSave(after_minutes=int(row.value)).after_minutes if row else None
    except ValueError:
        return None


def set_auto_save_minutes(db: Session, user_id: str, minutes: int | None) -> None:
    row = db.get(UserSetting, (user_id, AUTO_SAVE_SETTING))
    if minutes is None:
        if row is not None:
            db.delete(row)
    elif row is None:
        db.add(UserSetting(user_id=user_id, key=AUTO_SAVE_SETTING, value=str(minutes)))
    else:
        row.value = str(minutes)


class DraftSet(WorkoutSetCreate):
    key: str = Field(min_length=1, max_length=100)
    fromPrevious: bool | None = None
    restRevealed: bool | None = None
    restConfirmed: bool | None = None


class DraftMovement(BaseModel):
    key: str = Field(min_length=1, max_length=100)
    exerciseId: str = Field(min_length=1, max_length=100)
    notes: str = Field(max_length=2_000)
    machinePhotoIds: list[Annotated[str, Field(max_length=100)]] = Field(max_length=20)
    machineSettings: list[dict[str, str]] | None = Field(default=None, max_length=20)
    supersetKey: str | None = Field(max_length=100)
    isComplete: bool | None = None
    swappedFrom: str | None = Field(default=None, max_length=200)
    repRange: RepRange | None = None
    # A cardio session the server refused, reopened in the logger for review.
    cardioMetrics: WorkoutCardioMetrics | None = None
    sets: list[DraftSet] = Field(max_length=100)

    @model_validator(mode="after")
    def unique_sets(self) -> DraftMovement:
        if len({item.key for item in self.sets}) != len(self.sets):
            raise ValueError("Set keys must be unique.")
        return self


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    version: Literal[1]
    clientSessionId: UUID
    startedAt: float = Field(gt=0, le=253402214400000)
    updatedAt: float = Field(gt=0, le=253402214400000)
    lastActiveAt: float | None = Field(default=None, gt=0, le=253402214400000)
    inactiveFinishAt: float | None = Field(default=None, gt=0, le=253402214400000)
    resumingWorkoutId: str | None = Field(default=None, max_length=36)
    resumingWorkoutRevision: int | None = Field(default=None, ge=1)
    previousDurationMinutes: int | None = Field(default=None, ge=0, le=1440)
    durationOverrideMinutes: int | None = Field(default=None, ge=1, le=1440)
    pausedMs: float | None = Field(default=None, ge=0, le=253402214400000)
    pausedAt: float | None = Field(default=None, gt=0, le=253402214400000)
    adjustedMs: float | None = Field(default=None, ge=-253402214400000, le=253402214400000)
    name: str = Field(max_length=200)
    workoutDate: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    category: Literal["upper", "lower", "push", "pull", "full_body", "cardio", "other"]
    workoutTypeId: str | None = Field(default=None, max_length=100)
    workoutTypeExplicit: bool | None = None
    skipHighRepWarning: bool | None = None
    notes: str = Field(max_length=10_000)
    movements: list[DraftMovement] = Field(max_length=100)

    @model_validator(mode="after")
    def unique_movements(self) -> Draft:
        if len({item.key for item in self.movements}) != len(self.movements):
            raise ValueError("Movement keys must be unique.")
        if self.lastActiveAt is not None and self.lastActiveAt < self.startedAt:
            raise ValueError("Activity cannot precede the workout.")
        return self


class DraftSave(BaseModel):
    """One save: ``device`` is new each time the app starts, and numbers its saves from 1."""

    device: str = Field(min_length=1, max_length=100)
    number: int = Field(ge=1, le=2**31)


class UnansweredSave(DraftSave):
    # Left out for the oldest of a long run, and while the app sees no need for them.
    draft: dict[str, Any] | None = None


class UnansweredSaves(BaseModel):
    """What a device sent, oldest first, since it last agreed ``base`` with the server. Left out,
    that is the change's own ``base``."""

    base: dict[str, Any] | None = None
    saves: list[UnansweredSave] = Field(max_length=100)


class DraftChange(BaseModel):
    revision: int = Field(ge=0)
    base: dict[str, Any] | None
    draft: dict[str, Any] | None
    replace: bool = False
    # Optional: older apps omit it, and a workout the app could not prepare is never saved.
    autoSave: dict[str, Any] | None = None
    save: DraftSave | None = None
    # Decides the merge base in place of ``base``, which is None when the app cannot tell itself
    # (servers from before this field then report a conflict).
    unanswered: UnansweredSaves | None = None

    @model_validator(mode="after")
    def validate_drafts(self) -> DraftChange:
        # Validate without normalising: partially entered fields and whitespace are draft data.
        for value in (self.base, self.draft):
            if value is not None:
                if len(json.dumps(value)) > 512_000:
                    raise ValueError("Workout draft is too large.")
                try:
                    Draft.model_validate(value)
                except ValidationError as error:
                    raise ValueError(
                        format_validation_errors(error.errors())
                        or "Workout draft contains an invalid value."
                    ) from error
        if self.autoSave is not None:
            # A malformed copy must never stop the draft itself from syncing.
            try:
                if self.draft is None or len(json.dumps(self.autoSave)) > 512_000:
                    raise ValueError("No draft for this workout.")
                TrainingWorkoutCreate.model_validate(self.autoSave)
            except ValueError:
                logger.warning("Ignoring an auto-save workout that is not valid")
                self.autoSave = None
        return self

    def auto_save_for(self, merged: dict | None) -> dict | None:
        """The prepared workout, only when it describes exactly the draft being stored."""
        if self.autoSave is None or merged is None or merged != self.draft:
            return None
        session = self.autoSave.get("client_session_id")
        return self.autoSave if session in (None, merged["clientSessionId"]) else None


MISSING = object()


class MergeConflict(Exception):
    pass


def merge(base: Any, local: Any, remote: Any, path: str = "") -> Any:
    """Three-way merge, keyed by stable movement/set ids rather than list positions."""
    if local == remote or remote == base:
        return local
    if local == base:
        return remote
    if all(isinstance(value, dict) for value in (base, local, remote)):
        result = {}
        for key in base.keys() | local.keys() | remote.keys():
            values = [value.get(key, MISSING) for value in (base, local, remote)]
            if path == "" and key in {"updatedAt", "lastActiveAt", "inactiveFinishAt"}:
                merged = max(
                    (value for value in values if isinstance(value, (int, float))), default=MISSING
                )
            else:
                merged = merge(*values, path=f"{path}/{key}")
            if merged is not MISSING:
                result[key] = merged
        return result
    if path in {"/movements"} or path.endswith("/sets"):
        if not all(isinstance(value, list) for value in (base, local, remote)):
            raise MergeConflict(path)
        maps = [{item["key"]: item for item in value} for value in (base, local, remote)]
        keys = maps[0].keys() | maps[1].keys() | maps[2].keys()
        items = {
            key: merge(*(value.get(key, MISSING) for value in maps), path=f"{path}/{key}")
            for key in keys
        }
        common = set.intersection(*(set(value) for value in maps))
        orders = [
            [item["key"] for item in value if item["key"] in common]
            for value in (base, local, remote)
        ]
        if orders[1] != orders[0] and orders[2] != orders[0] and orders[1] != orders[2]:
            raise MergeConflict(path)
        primary, secondary = (local, remote) if orders[1] != orders[0] else (remote, local)
        order = [item["key"] for item in primary]
        # Insert additions next to their preceding set/movement, preserving both devices' work.
        for index, item in enumerate(secondary):
            key = item["key"]
            if key not in order:
                previous = next(
                    (
                        earlier["key"]
                        for earlier in reversed(secondary[:index])
                        if earlier["key"] in order
                    ),
                    None,
                )
                order.insert(order.index(previous) + 1 if previous else 0, key)
        return [items[key] for key in order if items[key] is not MISSING]
    raise MergeConflict(path)


# Devices remembered per account: every app start that saved a live workout counts as one.
KEPT_SAVES = 40


def unanswered_base(change: DraftChange, recent: list) -> dict | None:
    """The version ``change.draft`` started from: the device's last save that arrived since the
    revision it knows, or the one last agreed. MergeConflict when that can't be told."""
    seen = {device: (number, revision) for device, number, revision in recent}
    base = change.unanswered.base or change.base
    for sent in reversed(change.unanswered.saves):
        number, revision = seen.get(sent.device, (0, 0))
        if number < sent.number or revision <= change.revision:
            continue
        if number > sent.number or sent.draft is None:
            raise MergeConflict("unanswered")
        base = sent.draft
        break
    else:
        # The one that arrived may have been dropped to make room.
        if len(recent) >= KEPT_SAVES and recent[0][2] > change.revision:
            raise MergeConflict("unanswered")
    if base is not None:
        try:
            Draft.model_validate(base)
        except ValidationError as error:
            raise MergeConflict("unanswered") from error
    return base


def forgot_a_save(change: DraftChange, recent: list) -> bool:
    """Whether a save of this device that arrived after the revision it knows is not on its list:
    the device lost its note, so what it changed since can't be told."""
    sent = [*(change.unanswered.saves if change.unanswered else []), change.save]
    listed = {(item.device, item.number) for item in sent if item}
    devices = {device for device, _ in listed}
    return any(
        device in devices and revision > change.revision and (device, number) not in listed
        for device, number, revision in recent
    )


def with_save(recent: list, change: DraftChange, revision: int) -> list:
    """``recent`` once ``change`` is in ``revision``. The saves it lists are settled by it, so
    one of them still on its way is not applied afterwards."""
    if change.save is None:
        return recent
    numbers: dict[str, int] = {}
    for sent in [*(change.unanswered.saves if change.unanswered else []), change.save]:
        numbers[sent.device] = max(sent.number, numbers.get(sent.device, 0))
    kept = [item for item in recent if item[0] not in numbers]
    return [*kept, *([device, number, revision] for device, number in numbers.items())][
        -KEPT_SAVES:
    ]


def same_work(left: dict | None, right: dict | None) -> bool:
    """Equal apart from the time of writing, which the app does not count as an edit either."""
    return (left and {**left, "updatedAt": 0}) == (right and {**right, "updatedAt": 0})


def snapshot(row: ActiveWorkoutSync | None) -> dict:
    return {"revision": row.revision if row else 0, "draft": row.draft if row else None}


def session_saved(db: Session, user_id: str, session_id: str | None) -> bool:
    """Whether a workout was already saved from this live session (it can never be live again)."""
    return bool(
        session_id
        and db.query(TrainingWorkout.id)
        .filter_by(user_id=user_id, client_session_id=session_id)
        .first()
    )


def end_session_draft(db: Session, user_id: str, session_id: str | None) -> bool:
    """End the live draft of ``session_id``, whatever its revision, in the caller's transaction.

    Only for a session whose workout is saved: its draft could otherwise only come back as a
    finished workout shown as still in progress. The draft of any other session (a workout
    another device started since) is never touched.
    """
    if session_id is None:
        return False
    changed = db.execute(
        update(ActiveWorkoutSync)
        .where(
            ActiveWorkoutSync.user_id == user_id,
            ActiveWorkoutSync.session_id == session_id,
            ActiveWorkoutSync.draft.is_not(None),
        )
        .values(
            draft=None,
            revision=ActiveWorkoutSync.revision + 1,
            last_activity_at=None,
            auto_save=None,
            auto_save_client_version=None,
        )
    )
    return changed.rowcount == 1


def read_draft(db: Session, user_id: str) -> dict:
    """The shared draft, ending first one whose workout is already saved (a finished workout
    left live by an older app or an interrupted finish), so no device opens it as in progress."""
    row = db.get(ActiveWorkoutSync, user_id)
    if row is None or row.draft is None or not session_saved(db, user_id, row.session_id):
        return snapshot(row)
    if end_session_draft(db, user_id, row.session_id):
        db.commit()
        hub.active_workout_changed(user_id)
    db.expire_all()
    return snapshot(db.get(ActiveWorkoutSync, user_id))


def change_draft(
    db: Session,
    user_id: str,
    change: DraftChange,
    attempts: int = 3,
    client_version: str | None = None,
    accept: Callable[[dict | None, dict | None], bool] | None = None,
) -> dict:
    """``accept(stored, merged)``, when given, can refuse a merge as a conflict (train together)."""
    # Train together keeps a member's session in step with their draft, in this transaction.
    from .train_together import draft_changed, notify

    row = db.get(ActiveWorkoutSync, user_id)
    current = snapshot(row)
    remote = current["draft"]
    recent = (row.recent_saves if row else None) or []
    if change.save and any(
        device == change.save.device and number >= change.save.number
        for device, number, _ in recent
    ):
        # Sent again by the connection, or late: the same device has saved since.
        return {**current, "conflict": False}
    base = change.base
    if change.unanswered is not None:
        try:
            base = unanswered_base(change, recent)
        except MergeConflict:
            return {**current, "conflict": True}
    if change.draft == remote or (change.unanswered and same_work(change.draft, base)):
        # Nothing to store: the server already has this, or nothing changed here since.
        updates = {}
        auto_save = change.auto_save_for(remote)
        if auto_save is not None and row and row.auto_save != auto_save:
            # The same draft, newly prepared for auto-save (for example, just switched on).
            updates = {"auto_save": auto_save, "auto_save_client_version": client_version}
        if change.save and row:
            updates["recent_saves"] = with_save(recent, change, current["revision"])
        if updates:
            changed = db.execute(
                update(ActiveWorkoutSync)
                .where(
                    ActiveWorkoutSync.user_id == user_id,
                    ActiveWorkoutSync.revision == current["revision"],
                )
                .values(**updates)
            )
            if changed.rowcount != 1 and change.save and attempts > 1:
                db.rollback()
                db.expire_all()
                return change_draft(db, user_id, change, attempts - 1, client_version, accept)
            db.commit()
        return {**current, "conflict": False}
    if change.replace and change.revision == current["revision"] and change.base == remote:
        if (
            change.draft
            and row
            and row.draft is None
            and change.draft["clientSessionId"] == row.session_id
        ):
            return {**current, "conflict": True}
        merged = change.draft
    elif base is None:
        # A fresh device must read first; a stale empty slot may not replace another session.
        if remote is not None or change.revision != current["revision"]:
            return {**current, "conflict": True}
        if change.draft and row and change.draft["clientSessionId"] == row.session_id:
            return {**current, "conflict": True}
        merged = change.draft
    else:
        if remote is None or remote["clientSessionId"] != base["clientSessionId"]:
            return {**current, "conflict": True}
        if change.draft is None:
            if change.revision != current["revision"]:
                return {**current, "conflict": True}
            merged = None
        elif forgot_a_save(change, recent):
            return {**current, "conflict": True}
        else:
            if change.draft["clientSessionId"] != remote["clientSessionId"]:
                return {**current, "conflict": True}
            try:
                merged = merge(base, change.draft, remote)
            except MergeConflict:
                return {**current, "conflict": True}
    if merged is not None:
        # Also validate the combined result (limits apply across concurrent additions).
        try:
            Draft.model_validate(merged)
        except ValidationError as error:
            raise api_error(
                422,
                "draft_limit",
                format_validation_errors(error.errors())
                or "The combined workout exceeds the live draft limits.",
            ) from error
        if accept is not None and not accept(remote, merged):
            return {**current, "conflict": True}
        session_id = merged["clientSessionId"]
        if session_saved(db, user_id, session_id):
            return {**current, "conflict": True}
        activity = min(
            datetime.fromtimestamp(merged.get("lastActiveAt", merged["startedAt"]) / 1000, UTC),
            utc_now(),
        )
    else:
        session_id = row.session_id if row else None
        activity = None
    auto_save = change.auto_save_for(merged)
    values = {
        "revision": current["revision"] + 1,
        "draft": merged,
        "auto_save": auto_save,
        "auto_save_client_version": client_version if auto_save is not None else None,
        "recent_saves": with_save(recent, change, current["revision"] + 1) or None,
        "session_id": session_id,
        "started_at": str(int(merged["startedAt"]))
        if merged
        else (row.started_at if row else None),
        "last_activity_at": activity,
        "reminder_delivered": bool(
            row
            and row.reminder_delivered
            and activity
            and row.last_activity_at
            and activity <= as_utc(row.last_activity_at)
        ),
    }
    if row is None:
        db.add(ActiveWorkoutSync(user_id=user_id, **values))
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            return {**snapshot(db.get(ActiveWorkoutSync, user_id)), "conflict": True}
    else:
        changed = db.execute(
            update(ActiveWorkoutSync)
            .where(
                ActiveWorkoutSync.user_id == user_id,
                ActiveWorkoutSync.revision == current["revision"],
            )
            .values(**values)
        )
        if changed.rowcount != 1:
            db.rollback()
            db.expire_all()
            if attempts > 1:
                return change_draft(db, user_id, change, attempts - 1, client_version, accept)
            return {**snapshot(db.get(ActiveWorkoutSync, user_id)), "conflict": True}
    # Checked again now that this transaction holds the write lock: a save of the same session
    # that committed after the check above would otherwise leave its finished workout live.
    if merged is not None and session_saved(db, user_id, session_id):
        db.rollback()
        db.expire_all()
        return {**snapshot(db.get(ActiveWorkoutSync, user_id)), "conflict": True}
    affected = draft_changed(db, user_id, remote, merged)
    db.commit()
    hub.active_workout_changed(user_id)
    notify(affected)
    return {"revision": values["revision"], "draft": merged, "conflict": False}


def finish_shared_draft(
    db: Session, user_id: str, session_id: str | None, payload: TrainingWorkoutCreate
) -> None:
    """Consume the shared revision in the same transaction as the final workout save.

    Call it after the save's first write, so the transaction holds the write lock and sees any
    draft save that committed before it (``change_draft`` refuses any that commit after).
    """
    revision = payload.active_workout_revision
    if revision is None:
        # Older apps, and a finish made before this device agreed any revision for the workout
        # (it started offline, or its draft saves failed), send none. The session's draft still
        # ends with its save: left behind, it would reopen the finished workout as in progress.
        # When there is one although the device heard of none, a save of it did arrive, and
        # another device may have logged more since: the device looks, and sends the finish again
        # with the revision if the draft is still its own.
        ended = end_session_draft(db, user_id, session_id)
        changed_elsewhere = ended and payload.active_workout_unanswered
    else:
        changed = db.execute(
            update(ActiveWorkoutSync)
            .where(
                ActiveWorkoutSync.user_id == user_id,
                ActiveWorkoutSync.session_id == session_id,
                ActiveWorkoutSync.revision == revision,
                ActiveWorkoutSync.draft.is_not(None),
            )
            .values(
                draft=None,
                revision=revision + 1,
                last_activity_at=None,
                auto_save=None,
                auto_save_client_version=None,
            )
        )
        changed_elsewhere = changed.rowcount != 1
    if changed_elsewhere:
        raise api_error(
            409,
            "active_workout_changed",
            "This workout changed on another device. "
            "Resume it and review the latest sets before saving.",
        )


def check_repeated_finish(workout: TrainingWorkout, payload: TrainingWorkoutCreate) -> None:
    """A lost response can retry; a divergent offline completion must stay on its device."""
    if payload.active_workout_revision is None and not payload.active_workout_unanswered:
        return
    if not already_saved(workout, payload):
        raise api_error(
            409,
            "active_workout_changed",
            "This workout was already saved on another device. "
            "Your different version is kept on this device for review.",
        )


def already_saved(workout: TrainingWorkout, payload: TrainingWorkoutCreate) -> bool:
    """Whether the saved workout holds exactly what ``payload`` would save."""

    def comparable(value: dict) -> dict:
        value = {
            key: item
            for key, item in value.items()
            if key
            not in {
                "client_session_id",
                "active_workout_revision",
                "active_workout_session_id",
                "active_workout_unanswered",
                "base_revision",
            }
        }
        groups = {}
        for movement in value["movements"]:
            group = movement.get("superset_key")
            if group is not None:
                groups.setdefault(group, len(groups))
            movement["superset_key"] = groups.get(group)
            movement["machine_photo_ids"] = sorted(movement.get("machine_photo_ids", []))
            movement.setdefault("machine_settings", [])
            # Kept on the cardio session, not on the workout this is compared with.
            movement.pop("cardio_metrics", None)
        return value

    # Reconstruct the accepted request from stored performance, leaving out response-only ids.
    stored = TrainingWorkoutCreate(
        name=workout.name,
        workout_date=workout.workout_date,
        category=workout.category,
        workout_type_id=workout.workout_type_id,
        notes=workout.notes,
        duration_minutes=workout.duration_minutes,
        start_time=workout.start_time,
        end_time=workout.end_time,
        movements=[
            {
                "exercise_id": movement.exercise_id,
                "notes": movement.notes,
                "machine_photo_ids": [photo.id for photo in movement.machine_photos],
                "machine_settings": movement.machine_settings or [],
                "superset_key": movement.superset_group_id,
                "sets": [
                    WorkoutSetCreate.model_validate(item, from_attributes=True)
                    for item in movement.sets
                ],
            }
            for movement in workout.movements
        ],
    )
    expected = payload.model_copy(
        update={
            "workout_type_id": None
            if payload.workout_type_id == payload.category.value
            else payload.workout_type_id,
        }
    )
    return comparable(stored.model_dump(mode="json")) == comparable(
        expected.model_dump(mode="json")
    )
