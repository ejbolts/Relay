"""Conditional reads and a small in-process cache for the heavy training reads.

The reads the apps make on opening (personal records, history baselines, the dashboard, the
profile collection, ...) are worked out from an account's whole history on every request,
although most openings find nothing changed. A read wired through :func:`conditional_read`:

* carries a weak ``ETag`` with two halves: a *key* naming everything it was worked out from, and a
  *fingerprint* of the answer itself. A client that sends it back in ``If-None-Match`` gets
  ``304 Not Modified`` and no body when either half is current. A current key says so without the
  work. When only the key moved (a new day, a restart, a save that changed another screen), the
  fingerprint says whether the answer changed, so the same answer is not downloaded again;
* otherwise answers with exactly the body it always did (FastAPI's own serializer), usually from a
  small cache of recent bodies, compressed and bounded in size (``CACHE_BUDGET_BYTES``);
* is worked out once when several windows or devices of an account ask for it at the same time.

The apps keep the label they sent when the answer is "not modified", so theirs can name an older
key for as long as the answer stays the same. The newest label of each read is therefore kept
apart from its body and for longer (``MAX_LABELS``): without it, every opening would work the
answer out again once other members' reads had pushed the body out.

What a read depends on is followed through writes, not listed per endpoint, so a new input can't
be forgotten:

* Every row written through SQLAlchemy (flushed objects, and executed INSERT, UPDATE and DELETE
  statements, inside a session or not) is traced to the accounts it belongs to: its own user
  columns, and its parents' through their foreign keys (a set to its movement to its workout to
  the workout's owner). When the write is committed, each of those accounts' *data generation*
  advances. A write that can't be traced, such as a statement without an account filter or a
  shared row, advances every account's generation.
* A write to accounts and their relationships (names, photos, friendships, sharing, Train
  together) also advances a shared *social generation*, because reads show friends' names and
  photos and Train together partners.
* Sessions, drafts, push registrations and tip progress are ignored. Live workouts and
  last-active times are in the presence snapshot taken separately for the friends and feed
  reads. A new read showing these must vary on the same data.

Generations advance just before the commit and again once it has landed, so no request can pair
a new key with old data for longer than a commit takes, nor confirm an old key once new data is
visible. Reads take their key before they read anything; SQLite reads here each see the latest
commit (the driver starts a transaction only for writes), so a cached body is never older than
its key.

A read's key combines the endpoint and its query, the account, its generations and the shared
ones, the account's stored workout revision (bumped by every training save, so a save made by
another process still changes the key), the account row as signed in, the member's date (reads
count days, weeks and event windows from it) and the app release asking. The generations live in
this process, which is right for Relay's single worker (the presence hub makes the same
assumption); a key also names the process, so nothing a previous process cached is confirmed
after a restart or deploy.
"""

from __future__ import annotations

import hashlib
import re
import threading
import uuid
import zlib
from collections import OrderedDict
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date
from typing import Any, NamedTuple

from fastapi import Request, Response
from fastapi.datastructures import DefaultPlaceholder
from fastapi.exceptions import ResponseValidationError
from sqlalchemy import Table, event, inspect, select
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.orm import MANYTOONE, Mapper, Session
from sqlalchemy.pool import Pool
from sqlalchemy.sql import operators
from sqlalchemy.sql.dml import Delete, Insert, Update
from sqlalchemy.sql.elements import BinaryExpression, BindParameter, BooleanClauseList, TextClause

from .client_versions import CLIENT_VERSION_HEADER
from .database import Base
from .member_day import member_today
from .models import User
from .training_metrics import get_setting

# Rows outside the generation counters. Auth refreshes
# sessions and the account's last-active time on use, apps save live workouts and drafts every
# few seconds, and the tips sync on every opening; none of that may empty the cache.
IGNORED_TABLES = frozenset(
    {
        "user_sessions",
        "live_workouts",
        "active_workout_sync",
        "active_workout_reminders",
        "push_subscriptions",
        "expo_push_tokens",
        "youtube_oauth_states",
    }
)
IGNORED_COLUMNS: Mapping[str, frozenset[str]] = {
    "users": frozenset({"last_active_at", "updated_at"}),
}
IGNORED_SETTINGS = frozenset({"tip_state"})
# Rows other accounts' reads show: names and photos, friendships, sharing and Train together.
SOCIAL_TABLES = frozenset(
    {
        "users",
        "friendships",
        "profile_sharing",
        "profile_blocks",
        "train_together_sessions",
        "train_together_members",
        "train_together_invites",
    }
)
# A row with its own account column points only at that account's rows, apart from these: a
# friend's reaction or comment on someone's workout, and a reply to someone's comment. Rows without
# an account column (a set, a movement) are traced through every foreign key. A new foreign key on
# a row with an account column must be classified in tests/test_read_cache.py.
SHARED_REFERENCES = frozenset(
    {
        ("comment_notifications", "comment_id"),
        ("comment_reactions", "comment_id"),
        ("workout_comments", "parent_id"),
        ("workout_comments", "reply_to_id"),
        ("workout_comments", "workout_id"),
        ("workout_reactions", "workout_id"),
    }
)
# A row's owners are found within this many foreign-key steps (a set's movement's workout is two).
MAX_DEPTH = 3
# Compressed bodies kept in memory, most recently used first out last. Personal records for a
# long history are about 80 KB compressed, the other opening reads 1-25 KB each.
CACHE_BUDGET_BYTES = 4 * 1024 * 1024
MAX_ENTRY_BYTES = 1024 * 1024
# A body larger than this (a whole long history's workouts, 6 MB) is not worth compressing on
# every change; it still gets its ETag and 304s.
MAX_BODY_BYTES = 2 * 1024 * 1024
COMPRESS_LEVEL = 1
# Labels kept after their bodies are gone: about 0.8 MB, an opening (14 to 17 reads) of about 90
# accounts. With more in use at once, those of the ones seen longest ago are worked out again.
MAX_LABELS = 1536

_WRITING = "read_cache_writing"
_COMMITTED = "read_cache_committed"
_OWNERS = "read_cache_owners"
_WRITE_SQL = re.compile(r"^\s*(insert|update|delete|replace)\b", re.IGNORECASE)
_TOKEN = re.compile(r'(?:W/)?"[^"]*"|\*')
_LABEL = re.compile(r'"([0-9a-f]{32})-([0-9a-f]{32})"')


@dataclass
class Change:
    """What a transaction wrote: these accounts, every account, and/or accounts' relationships."""

    users: set[str] = field(default_factory=set)
    everyone: bool = False
    social: bool = False

    def __bool__(self) -> bool:
        return bool(self.users or self.everyone or self.social)

    def add(self, other: Change) -> None:
        self.users |= other.users
        self.everyone = self.everyone or other.everyone
        self.social = self.social or other.social


class Generations:
    """Counters that move whenever an account's data, or every account's, has changed."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._accounts: dict[str, int] = {}
        self.everyone = 0
        self.social = 0
        self._activity = 0

    def advance(self, change: Change) -> None:
        with self._lock:
            # A shared page can include several owners and third parties (e.g. comments,
            # workout partners and their privacy choices). Keep this broader invalidation
            # separate so another member's training never evicts personal reads.
            self._activity += 1
            if change.everyone:
                self.everyone += 1
            if change.social:
                self.social += 1
            for user_id in change.users:
                self._accounts[user_id] = self._accounts.get(user_id, 0) + 1

    def activity(self) -> int:
        with self._lock:
            return self._activity

    def of(self, user_id: str) -> tuple[int, int, int]:
        with self._lock:
            return self.everyone, self.social, self._accounts.get(user_id, 0)


generations = Generations()
# Names this process in every key: counters start again after a restart.
PROCESS = uuid.uuid4().hex


# Tracing written rows to accounts ---------------------------------------------------------------


@dataclass(frozen=True)
class _Shape:
    """What tracing needs to know about one table, worked out once."""

    table: Table
    user_columns: tuple[str, ...]
    # (column, referenced table, referenced column) for each foreign key followed to its row's
    # owners: every one on a row without an account column, only SHARED_REFERENCES on one with.
    references: tuple[tuple[str, Table, str], ...]
    # The columns that tell a row's owners: its account columns and followed references.
    link_columns: frozenset[str]
    primary_key: tuple[str, ...]
    # (attribute, column) for every column tracing reads: links, primary key, a setting's name.
    attributes: tuple[tuple[str, str], ...]
    # The many-to-one relationship attribute behind each reference, where there is one.
    parents: Mapping[str, str]
    mapper: Mapper | None


_shapes: dict[str, _Shape] = {}


def _shape(table: Table) -> _Shape:
    shape = _shapes.get(table.name)
    if shape is not None:
        return shape
    user_columns, references = [], []
    for foreign_key in table.foreign_keys:
        target = foreign_key.column
        if target.table.name == "users":
            user_columns.append(foreign_key.parent.name)
        else:
            references.append((foreign_key.parent.name, target.table, target.name))
    if user_columns:
        references = [item for item in references if (table.name, item[0]) in SHARED_REFERENCES]
    links = {*user_columns, *(name for name, _, _ in references)}
    if table.name == "users":
        links.add("id")
    primary_key = tuple(column.name for column in table.primary_key.columns)
    mapper = next(
        (item for item in Base.registry.mappers if item.local_table.name == table.name), None
    )
    watched = {*links, *primary_key}
    if table.name == "user_settings":
        watched.add("key")
    attributes, parents = [], {}
    if mapper is not None:
        for prop in mapper.column_attrs:
            attributes += [
                (prop.key, column.name) for column in prop.columns if column.name in watched
            ]
        for prop in mapper.relationships:
            if prop.direction is MANYTOONE and len(prop.local_columns) == 1:
                parents[next(iter(prop.local_columns)).name] = prop.key
    shape = _shapes[table.name] = _Shape(
        table,
        tuple(sorted(user_columns)),
        tuple(references),
        frozenset(links),
        primary_key,
        tuple(attributes),
        parents,
        mapper,
    )
    return shape


def _pending(connection: Connection) -> Change:
    change = connection.info.get(_WRITING)
    if change is None:
        change = connection.info[_WRITING] = Change()
    return change


def _held_values(shape: _Shape, loaded: Mapping[str, Any]) -> dict[str, Any]:
    """The traced columns an object holds in memory (``loaded`` is its state's dict)."""
    return {column: loaded[key] for key, column in shape.attributes if key in loaded}


def _owners(
    connection: Connection,
    session: Session | None,
    shape: _Shape,
    values: Mapping[str, Any],
    depth: int = 0,
    loaded: Mapping[str, Any] | None = None,
) -> set[str] | None:
    """The accounts a row belongs to, or None when it can't be told (then: every account).

    ``loaded`` is the row's object's state, when there is one, to reach parents in memory.
    """
    if shape.table.name == "users":
        return {values["id"]} if values.get("id") else None
    users: set[str] = set()
    for column in shape.user_columns:
        if column not in values:
            return None
        if values[column] is not None:
            users.add(values[column])
    for column, target, target_column in shape.references:
        if column not in values:
            return None
        value = values[column]
        if value is None or target.name in IGNORED_TABLES or depth >= MAX_DEPTH:
            continue
        parent = None
        if loaded is not None and column in shape.parents:
            parent = loaded.get(shape.parents[column])
        found = _referenced_owners(connection, session, target, target_column, value, depth, parent)
        if found is None:
            return None
        users |= found
    # A row of nobody's, such as a server setting or an unclaimed exercise, is everyone's.
    return users or None


def _referenced_owners(
    connection: Connection,
    session: Session | None,
    table: Table,
    column: str,
    value: Any,
    depth: int,
    parent: Any = None,
) -> set[str] | None:
    known = connection.info.setdefault(_OWNERS, {})
    key = (table.name, column, value)
    if key in known:
        return known[key]
    shape = _shape(table)
    needed = shape.link_columns | {column}
    values: Mapping[str, Any] | None = None
    loaded = None
    held = parent
    if held is None and session is not None and shape.mapper is not None:
        if shape.primary_key == (column,):
            held = session.identity_map.get(shape.mapper.identity_key_from_primary_key((value,)))
    if held is not None:
        # Usually the parent is in memory already (the movement a set was saved with).
        state = inspect(held)
        if state.mapper is shape.mapper:
            candidate = _held_values(shape, state.dict)
            if needed <= candidate.keys() and candidate[column] == value:
                values, loaded = candidate, state.dict
    if values is None:
        row = (
            connection.execute(
                select(*(table.c[name] for name in sorted(needed))).where(table.c[column] == value)
            )
            .mappings()
            .first()
        )
        values = dict(row) if row is not None else None
    found = (
        None if values is None else _owners(connection, session, shape, values, depth + 1, loaded)
    )
    known[key] = found
    return found


def _completed(
    connection: Connection, shape: _Shape, values: dict[str, Any], kind: str
) -> dict[str, Any]:
    """``values`` with the row's foreign keys filled in where the object doesn't hold them."""
    missing = [name for name in shape.link_columns if name not in values]
    if not missing or kind == "delete":
        return values  # a deleted row can't be read back: missing stays unknown
    table = shape.table
    if kind == "insert" and all(table.c[name].server_default is None for name in missing):
        # A column the insert left out is NULL unless the database supplies a default.
        return {**values, **dict.fromkeys(missing)}
    if shape.primary_key and all(name in values for name in shape.primary_key):
        row = (
            connection.execute(
                select(*(table.c[name] for name in missing)).where(
                    *(table.c[name] == values[name] for name in shape.primary_key)
                )
            )
            .mappings()
            .first()
        )
        if row is not None:
            return {**values, **row}
    return values


def _note_row(
    mapper: Mapper, connection: Connection, target: Any, kind: str, changed: set[str] | None = None
) -> None:
    table = mapper.local_table
    if table.name in IGNORED_TABLES:
        return
    if changed is not None and changed <= IGNORED_COLUMNS.get(table.name, frozenset()):
        return
    shape = _shape(table)
    state = inspect(target)
    values = _held_values(shape, state.dict)
    if table.name == "user_settings" and values.get("key") in IGNORED_SETTINGS:
        return
    change = _pending(connection)
    if table.name in SOCIAL_TABLES:
        change.social = True
    values = _completed(connection, shape, values, kind)
    session = state.session
    owners = _owners(connection, session, shape, values, loaded=state.dict)
    moved = (changed or set()) & shape.link_columns
    if moved and owners is not None:
        # A row moved to another account (or parent) changes the reads it left, too.
        old = dict(values)
        for prop in mapper.column_attrs:
            names = {column.name for column in prop.columns}
            history = state.attrs[prop.key].history
            if names & moved and history.deleted:
                old.update(dict.fromkeys(names, history.deleted[0]))
        previous = _owners(connection, session, shape, old)
        owners = None if previous is None else owners | previous
    if kind != "delete" and len(shape.primary_key) == 1:
        # Rows saved after this one in the same transaction (a new workout's movements, then
        # their sets) find their parent's owners here without another query.
        identity = values.get(shape.primary_key[0])
        if identity is not None:
            connection.info.setdefault(_OWNERS, {})[
                (table.name, shape.primary_key[0], identity)
            ] = owners
    if owners is None:
        change.everyone = True
    else:
        change.users |= owners


def _changed_columns(mapper: Mapper, target: Any) -> set[str]:
    state = inspect(target)
    changed: set[str] = set()
    for prop in mapper.column_attrs:
        if state.attrs[prop.key].history.has_changes():
            changed.update(column.name for column in prop.columns)
    return changed


@event.listens_for(Base, "after_insert", propagate=True)
def _inserted(mapper: Mapper, connection: Connection, target: Any) -> None:
    _note_row(mapper, connection, target, "insert")


@event.listens_for(Base, "after_update", propagate=True)
def _updated(mapper: Mapper, connection: Connection, target: Any) -> None:
    # Called for every object marked dirty, even with nothing to write.
    changed = _changed_columns(mapper, target)
    if changed:
        _note_row(mapper, connection, target, "update", changed)


@event.listens_for(Base, "after_delete", propagate=True)
def _deleted(mapper: Mapper, connection: Connection, target: Any) -> None:
    _note_row(mapper, connection, target, "delete")


def _bound_values(clause: Any) -> list[Any] | None:
    if isinstance(clause, BindParameter):
        value = clause.effective_value
        return list(value) if isinstance(value, (list, tuple, set, frozenset)) else [value]
    return None


def _filtered_users(statement: Update | Delete, user_columns: Iterable[str]) -> set[str] | None:
    """The accounts an UPDATE or DELETE is limited to by ``user column = / IN`` in its WHERE."""
    where = statement.whereclause
    if where is None:
        return None
    terms = (
        list(where.clauses)
        if isinstance(where, BooleanClauseList) and where.operator is operators.and_
        else [where]
    )
    wanted = set(user_columns)
    for term in terms:
        if not isinstance(term, BinaryExpression) or term.operator not in (
            operators.eq,
            operators.in_op,
        ):
            continue
        for column, other in ((term.left, term.right), (term.right, term.left)):
            if (
                getattr(column, "name", None) in wanted
                and getattr(getattr(column, "table", None), "name", None) == statement.table.name
            ):
                values = _bound_values(other)
                if values is not None and None not in values:
                    return set(values)
    return None


def _inserted_users(
    table: Table, user_columns: tuple[str, ...], parameters: list[Mapping[str, Any]]
) -> set[str] | None:
    """The accounts an INSERT writes rows for, from its bound values (multi-row too)."""
    if table.name == "users":
        user_columns = ("id",)
    names = [re.compile(rf"^{re.escape(column)}(?:_m\d+)?$") for column in user_columns]
    users: set[str] = set()
    for row in parameters:
        for name, value in row.items():
            if value is not None and any(pattern.match(name) for pattern in names):
                users.add(value)
    return users or None


@event.listens_for(Engine, "after_execute")
def _executed(
    connection: Connection,
    statement: Any,
    multiparams: Any,
    params: Any,
    execution_options: Mapping[str, Any],
    result: Any,
) -> None:
    """Statements written outside the ORM's flush (which reports each row by itself above)."""
    if isinstance(statement, (Insert, Update, Delete)):
        if "compiled_cache" in execution_options:
            return  # the ORM's own flush
        if getattr(result, "rowcount", -1) == 0:
            return
        table = statement.table
        name = getattr(table, "name", None)
        if name in IGNORED_TABLES:
            return
        change = _pending(connection)
        if name in SOCIAL_TABLES:
            change.social = True
        user_columns = _shape(table).user_columns if isinstance(table, Table) else ()
        if isinstance(statement, Insert):
            compiled = getattr(getattr(result, "context", None), "compiled_parameters", None) or []
            users = _inserted_users(table, user_columns, compiled) if name else None
        else:
            columns = ("id",) if name == "users" else user_columns
            users = _filtered_users(statement, columns) if columns else None
        if users is None:
            change.everyone = True
        else:
            change.users |= users
    elif isinstance(statement, (TextClause, str)):
        if _WRITE_SQL.match(str(statement)) and getattr(result, "rowcount", -1) != 0:
            _pending(connection).everyone = True


@event.listens_for(Engine, "commit")
def _committing(connection: Connection) -> None:
    # Runs just before the database commits: a read keyed from now on can't confirm old data.
    connection.info.pop(_OWNERS, None)
    change = connection.info.pop(_WRITING, None)
    if change:
        generations.advance(change)
        connection.info.setdefault(_COMMITTED, Change()).add(change)


@event.listens_for(Engine, "rollback")
def _rolled_back(connection: Connection) -> None:
    connection.info.pop(_OWNERS, None)
    connection.info.pop(_WRITING, None)


@event.listens_for(Pool, "checkin")
def _returned(dbapi_connection: Any, record: Any) -> None:
    # The commit has landed: anything cached under the key it moved past (from a read that ran
    # while the commit was landing) is now out of reach.
    if record is None:
        return
    record.info.pop(_OWNERS, None)
    record.info.pop(_WRITING, None)
    change = record.info.pop(_COMMITTED, None)
    if change:
        generations.advance(change)


def note_external_write(db: Session, *, everyone: bool = False, user_id: str | None = None) -> None:
    """Record a write made outside SQLAlchemy (an archive restore's own connection), so that the
    next commit of ``db`` moves the keys it affects."""
    change = _pending(db.connection())
    change.everyone = change.everyone or everyone
    if user_id is not None:
        change.users.add(user_id)


# Keys and ETags ----------------------------------------------------------------------------------


def _account_row(user: User) -> str:
    """The signed-in account row, apart from bookkeeping, as loaded for this request."""
    ignored = {*IGNORED_COLUMNS["users"], "password_hash"}
    return repr(
        [
            (prop.key, getattr(user, prop.key))
            for prop in inspect(User).column_attrs
            if prop.key not in ignored
        ]
    )


def _address(request: Request, user: User) -> tuple:
    """Whose read this is, and of what."""
    # Stable sort by name only. For repeated parameters FastAPI takes the last value.
    query = tuple(sorted(request.query_params.multi_items(), key=lambda item: item[0]))
    return request.url.path, query, user.id


def read_key(
    request: Request, db: Session, user: User, variation: object = None
) -> tuple[bytes, str]:
    """The cache slot for this read, and the key of its answer now: the first half of its ETag.
    Taken before the read reads anything."""
    slot = (*_address(request, user), request.headers.get(CLIENT_VERSION_HEADER, ""))
    everyone, social, account = generations.of(user.id)
    day: date = member_today()
    parts = (
        PROCESS,
        repr(slot),
        repr(variation),
        str(everyone),
        str(social),
        str(account),
        get_setting(db, user.id, "workout_cache_revision", "0"),
        _account_row(user),
        day.isoformat(),
    )
    digest = hashlib.sha256("\x1f".join(parts).encode()).hexdigest()[:32]
    # Do not retain arbitrary URL/query/header strings in memory for each cache entry.
    return hashlib.sha256(repr(slot).encode()).digest(), digest


def fingerprint(request: Request, user: User, body: bytes) -> str:
    """The second half of an ETag: this answer, for this account, at this address.

    Two accounts, or two addresses, can have the same answer (an empty list), and a label from
    one must say nothing about the other. The app release is left out, so that updating the app
    doesn't download everything again.
    """
    digest = hashlib.sha256(f"{_address(request, user)!r}\n".encode())
    digest.update(body)
    return digest.hexdigest()[:32]


# The cache ---------------------------------------------------------------------------------------


class Answer(NamedTuple):
    body: bytes
    fingerprint: str


class _Work:
    """An answer being worked out, which others asking for the same one wait for."""

    def __init__(self) -> None:
        self.finished = threading.Event()
        self.answer: Answer | None = None  # Still None once finished: working it out failed.


class ResponseCache:
    """Recent answers by slot: bodies compressed, least recently used out first, and their labels.

    A slot keeps only its newest answer: a key that has moved on never comes back.
    """

    def __init__(
        self,
        budget: int = CACHE_BUDGET_BYTES,
        max_entry: int = MAX_ENTRY_BYTES,
        max_body: int = MAX_BODY_BYTES,
        max_labels: int = MAX_LABELS,
    ) -> None:
        self.budget = budget
        self.max_entry = max_entry
        self.max_body = max_body
        self.max_labels = max_labels
        self._lock = threading.Lock()
        self._bodies: OrderedDict[bytes, tuple[str, bytes]] = OrderedDict()
        # (key, fingerprint) of each slot's newest answer, also for a body dropped or never kept.
        self._labels: OrderedDict[bytes, tuple[str, str]] = OrderedDict()
        self._working: dict[tuple[bytes, str], _Work] = {}
        self.size = 0

    def fingerprint(self, slot: bytes, key: str) -> str | None:
        """The fingerprint of the slot's answer, when it was already worked out for this key."""
        with self._lock:
            label = self._labels.get(slot)
            if label is None or label[0] != key:
                return None
            self._labels.move_to_end(slot)
            return label[1]

    def get(self, slot: bytes, key: str) -> Answer | None:
        with self._lock:
            body, label = self._bodies.get(slot), self._labels.get(slot)
            if body is None or label is None or body[0] != key or label[0] != key:
                return None
            self._bodies.move_to_end(slot)
            self._labels.move_to_end(slot)
        return Answer(zlib.decompress(body[1]), label[1])

    def put(self, slot: bytes, key: str, answer: Answer) -> None:
        packed = (
            zlib.compress(answer.body, COMPRESS_LEVEL)
            if len(answer.body) <= self.max_body
            else None
        )
        with self._lock:
            self._labels[slot] = (key, answer.fingerprint)
            self._labels.move_to_end(slot)
            while len(self._labels) > self.max_labels:
                self._labels.popitem(last=False)
            old = self._bodies.pop(slot, None)
            if old is not None:
                self.size -= len(old[1])
            if packed is None or len(packed) > self.max_entry:
                return
            self._bodies[slot] = (key, packed)
            self.size += len(packed)
            while self.size > self.budget or len(self._bodies) > 2048:
                _, (_, evicted) = self._bodies.popitem(last=False)
                self.size -= len(evicted)

    def answer(self, slot: bytes, key: str, work: Callable[[], Answer]) -> Answer:
        """The slot's answer for this key: kept, being worked out by another request, or ``work``.

        Only requests with the same key share one, so nobody is given an answer from before a
        change their own key already names.
        """
        found = self.get(slot, key)
        if found is not None:
            return found
        with self._lock:
            working = self._working.get((slot, key))
            if working is None:
                mine = self._working[slot, key] = _Work()
        if working is not None:
            working.finished.wait()
            if working.answer is not None:
                return working.answer
            # The first one failed. Everyone who waited tries for themselves, all at once, so one
            # failure never makes the last of them wait for each of the others in turn.
            return self._worked_out(slot, key, work)
        try:
            # It may have been finished between looking for it and getting here.
            mine.answer = self.get(slot, key) or self._worked_out(slot, key, work)
            return mine.answer
        finally:
            with self._lock:
                del self._working[slot, key]
            mine.finished.set()

    def _worked_out(self, slot: bytes, key: str, work: Callable[[], Answer]) -> Answer:
        answer = work()
        self.put(slot, key, answer)
        return answer

    def clear(self) -> None:
        with self._lock:
            self._bodies.clear()
            self._labels.clear()
            self.size = 0

    def __len__(self) -> int:
        return len(self._bodies)


cache = ResponseCache()


def _render(request: Request, content: Any) -> bytes:
    """The body FastAPI itself would send for ``content``: its validation, then Pydantic's JSON."""
    route = request.scope["route"]
    field_ = route.response_field
    assert field_ is not None and isinstance(route.response_class, DefaultPlaceholder)
    value, errors = field_.validate(content, {}, loc=("response",))
    if errors:
        raise ResponseValidationError(errors=errors, body=content)
    return field_.serialize_json(
        value,
        include=route.response_model_include,
        exclude=route.response_model_exclude,
        by_alias=route.response_model_by_alias,
        exclude_unset=route.response_model_exclude_unset,
        exclude_defaults=route.response_model_exclude_defaults,
        exclude_none=route.response_model_exclude_none,
    )


def conditional_read(
    request: Request,
    response: Response,
    db: Session,
    user: User,
    compute: Callable[[], Any],
    *,
    variation: object = None,
) -> Response:
    """Answer a cacheable GET: 304 when the client's ETag is current, else the body (cached or
    worked out by ``compute``), with the ETag. ``response`` is the request's own: headers its
    dependencies set (a refreshed session cookie, ``Cache-Control``) are sent either way."""
    slot, key = read_key(request, db, user, variation)
    headers = {}
    if "cache-control" not in response.headers:
        # Kept privately and checked with the server before each reuse.
        headers["Cache-Control"] = "private, no-cache"
    condition = request.headers.get("if-none-match") or ""
    held = _LABEL.findall(condition)
    known = cache.fingerprint(slot, key)
    # The answer the client holds is current when its key is, or when its fingerprint is that of
    # the answer worked out for the key now. Neither needs the answer itself.
    # A key with another fingerprint than the answer's is no label of ours.
    current = next(
        (
            mark
            for made_from, mark in held
            if (made_from == key and known in (None, mark)) or mark == known
        ),
        None,
    )

    def work() -> Answer:
        body = _render(request, compute())
        return Answer(body, fingerprint(request, user, body))

    # A wildcard alone does not prove a resource exists or the viewer can see it.
    # Validate through the normal read path first, including on a cache miss.
    wildcard = "*" in _TOKEN.findall(condition)
    if current is not None and not wildcard:
        headers["ETag"] = f'W/"{key}-{known or current}"'
        answer = Response(status_code=304, headers=headers)
    else:
        found = cache.answer(slot, key, work)
        headers["ETag"] = f'W/"{key}-{found.fingerprint}"'
        answer = (
            Response(status_code=304, headers=headers)
            if wildcard or any(mark == found.fingerprint for _, mark in held)
            else Response(content=found.body, media_type="application/json", headers=headers)
        )
    answer.headers.raw.extend(response.headers.raw)
    return answer
