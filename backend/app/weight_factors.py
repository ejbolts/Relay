"""Read-only multipliers from each saved machine's weights to its exercise's reference machine.

The mapping itself is edited through ``weight_mapping``; this module only reads it, so summaries
in ``tracker`` can convert weights without importing the mapping routes.
"""

from __future__ import annotations

import json
from collections import defaultdict
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import MachinePhoto, UserSetting

KEY_PREFIX = "weight_mapping:"


def _parse_factors(
    rows: Sequence[tuple[str, str]], canonical: dict[str, str]
) -> dict[str, dict[str, float]]:
    factors: dict[str, dict[str, float]] = {}
    for key, value in rows:
        try:
            stored = json.loads(value)
        except ValueError:
            continue
        if not isinstance(stored, dict) or not stored.get("enabled"):
            continue
        reference_id = canonical.get(stored.get("reference_machine_id") or "")
        if reference_id is None:
            continue
        by_machine: dict[str, float] = {}
        pairs = stored.get("machines")
        for photo_id, pair in (pairs if isinstance(pairs, dict) else {}).items():
            machine_id = canonical.get(photo_id)
            # A merged machine keeps its own pair; an alias only fills a gap.
            if machine_id is None or machine_id == reference_id:
                continue
            if machine_id in by_machine and photo_id != machine_id:
                continue
            try:
                machine_kg, reference_kg = float(pair[0]), float(pair[1])
            except (TypeError, IndexError, ValueError):
                continue
            if machine_kg > 0 and reference_kg > 0:
                by_machine[machine_id] = reference_kg / machine_kg
        factors[key.removeprefix(KEY_PREFIX)] = {
            photo_id: by_machine[machine_id]
            for photo_id, machine_id in canonical.items()
            if machine_id in by_machine
        }
    return factors


def normalising_factors_for_users(
    db: Session, user_ids: Sequence[str]
) -> dict[str, dict[str, dict[str, float]]]:
    """Batch version of ``normalising_factors`` across multiple accounts in two queries."""
    unique_ids = list(dict.fromkeys(user_ids))
    result: dict[str, dict[str, dict[str, float]]] = {uid: {} for uid in unique_ids}
    if not unique_ids:
        return result
    rows_by_user: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for uid, key, value in db.execute(
        select(UserSetting.user_id, UserSetting.key, UserSetting.value).where(
            UserSetting.user_id.in_(unique_ids), UserSetting.key.startswith(KEY_PREFIX)
        )
    ):
        rows_by_user[uid].append((key, value))
    if not rows_by_user:
        return result
    canonical_by_user: dict[str, dict[str, str]] = defaultdict(dict)
    for uid, photo_id, merged_into_id in db.execute(
        select(MachinePhoto.user_id, MachinePhoto.id, MachinePhoto.merged_into_id).where(
            MachinePhoto.user_id.in_(list(rows_by_user))
        )
    ):
        if uid is not None:
            canonical_by_user[uid][photo_id] = merged_into_id or photo_id
    for uid, rows in rows_by_user.items():
        result[uid] = _parse_factors(rows, canonical_by_user.get(uid, {}))
    return result


def normalising_factors(db: Session, user_id: str) -> dict[str, dict[str, float]]:
    """For each exercise with normalising switched on, every machine photo's multiplier.

    Photos missing from an exercise's result, and sets without a machine, count as the reference
    machine (a multiplier of 1), matching how the progress chart's "All machines" view converts
    weights. Merged photo ids resolve to the machine they were merged into.
    """
    return normalising_factors_for_users(db, [user_id]).get(user_id, {})
