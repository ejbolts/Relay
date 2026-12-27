"""Reads of an account's settings rows, one query per account and database transaction.

Requests read many of an account's preferences, each with its own query: the dashboard made 22
reads, mostly of preferences the account never set (so nothing was kept to answer the next
one). The first read of a preference now loads all of that account's preferences in one query,
and later reads in the same transaction answer from that copy. Keys with a ":" name families of
rows (`routine:<id>`, `body_sizes:<date>`) that can be many and large, so they are still read
one at a time.

Reads answer exactly as reading the row each time would, apart from another request's change
landing within this transaction:

- a row this session already holds (read, changed or added and flushed) answers first;
- while the connection is inside a write transaction (after `BEGIN IMMEDIATE` or any write),
  every read goes to the database, so code that takes the write lock before reading still
  merges with the latest saved value;
- a read of one moment (`one_moment.py`) saves nothing, so it uses a copy too: its own, loaded
  within that moment and dropped with it;
- the copy is dropped whenever the session's transaction ends (commit, rollback or close).
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import event, select
from sqlalchemy.orm import Session, SessionTransaction
from sqlalchemy.orm.util import identity_key

from .models import UserSetting

_LOADED = "user_settings_loaded"
_ONE_MOMENT = "user_settings_one_moment"


@contextmanager
def settings_of_one_moment(db: Session) -> Iterator[None]:
    """For a transaction that only reads: settings read within it are as old as the rest of it."""
    db.info.pop(_LOADED, None)
    db.info[_ONE_MOMENT] = True
    try:
        yield
    finally:
        del db.info[_ONE_MOMENT]
        db.info.pop(_LOADED, None)


def _in_write_transaction(db: Session) -> bool:
    return (
        _ONE_MOMENT not in db.info and db.connection().connection.driver_connection.in_transaction
    )


def stored_setting(db: Session, user_id: str, key: str) -> str | None:
    """The account's stored value for `key`, or None when it has none."""
    if ":" not in key:
        held = db.identity_map.get(identity_key(UserSetting, (user_id, key)))
        if held is not None:
            return held.value
        if not _in_write_transaction(db):
            loaded = db.info.setdefault(_LOADED, {})
            values = loaded.get(user_id)
            if values is None:
                values = loaded[user_id] = {
                    row.key: row.value
                    for row in db.execute(
                        select(UserSetting.key, UserSetting.value).where(
                            UserSetting.user_id == user_id, UserSetting.key.not_like("%:%")
                        )
                    )
                }
            return values.get(key)
        db.info.pop(_LOADED, None)
    row = db.get(UserSetting, (user_id, key))
    return None if row is None else row.value


@event.listens_for(Session, "after_transaction_end")
def _forget_loaded_settings(session: Session, _transaction: SessionTransaction) -> None:
    session.info.pop(_LOADED, None)
