"""Reuse the training history behind consecutive read-only award requests.

Keep the calculation and writes for each award intact. In particular, write paths, previews
of deleting a workout and checks inside a transaction must call load_border_history directly.
The inputs here are lists of immutable values and a week function closing over a string.
The per-day calculation scratch space belongs to one request and is never shared.
"""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import replace
from datetime import date
from sys import getsizeof
from threading import Lock
from time import monotonic
from typing import NamedTuple

from sqlalchemy.orm import Session

from .models import User
from .profile_borders import BorderHistory, load_border_history
from .read_cache import generations
from .training_metrics import get_setting

# In addition to the 4 MiB response body cache. The short window covers the unlocking
# check and delayed collection prefetch on opening, including a switch to a friend's page.
HISTORY_BYTES = 3 * 1024 * 1024
MAX_ACCOUNTS = 8
WINDOW_SECONDS = 30


class Entry(NamedTuple):
    key: tuple
    expires: float
    history: BorderHistory
    size: int


_lock = Lock()
_recent: OrderedDict[str, Entry] = OrderedDict()


def _size(history: object) -> int:
    """Retained size, counting each object once however many rows hold it."""
    size = 0
    seen: set[int] = set()
    waiting = [history]
    while waiting:
        value = waiting.pop()
        if id(value) in seen:
            continue
        seen.add(id(value))
        size += getsizeof(value)
        if isinstance(value, dict):
            waiting.extend(value.keys())
            waiting.extend(value.values())
        elif isinstance(value, (list, tuple, frozenset)):
            waiting.extend(value)
    return size


def read_border_history(db: Session, user: User, today: date) -> BorderHistory:
    key = (today, generations.of(user.id), get_setting(db, user.id, "workout_cache_revision", "0"))
    now = monotonic()
    with _lock:
        entry = _recent.get(user.id)
        if entry and entry.key == key and entry.expires > now:
            _recent.move_to_end(user.id)
            return replace(entry.history, _stats={})

    history = load_border_history(db, user, today)
    size = _size(vars(history))
    if size <= HISTORY_BYTES:
        with _lock:
            _recent[user.id] = Entry(key, now + WINDOW_SECONDS, replace(history, _stats={}), size)
            _recent.move_to_end(user.id)
            while (
                len(_recent) > MAX_ACCOUNTS or sum(e.size for e in _recent.values()) > HISTORY_BYTES
            ):
                _recent.popitem(last=False)
    return history
