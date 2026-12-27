from __future__ import annotations

import asyncio
import logging
import sqlite3
from collections import deque
from collections.abc import AsyncGenerator, Generator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine, event
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from starlette.requests import HTTPConnection

from .config import get_settings
from .errors import database_busy

logger = logging.getLogger(__name__)

# How long a save waits for another save to finish before it fails. Long enough to queue behind
# a save that rebuilds an account's records, and short enough that the wait plus the save still
# fits inside the app's own request limits: the server must not keep working on a save whose
# sender has already given up, because the app then sends it again.
BUSY_TIMEOUT_SECONDS = 8

# Connections kept open between requests. A burst opens more and closes them as they come back.
POOL_SIZE = 5

# Request sessions open at once; later requests wait their turn (see `request_session_turn`).
# Keep HTTP requests within the reusable pool during an opening burst. Background work can
# still open extra connections without waiting for a request to give one back.
REQUEST_SESSION_LIMIT = POOL_SIZE

# The reads that draw the apps' first screen. When several apps open at once on a busy server,
# these take turns before everything else an opening sends (other tabs, the bell, profile
# awards, admin lists, settings, photos), so Home appears first. The session check and the
# revision the web app compares with its saved copy go first of all: the web app asks for its
# Home reads only once they have answered.
CHAIN_PATHS = frozenset({"/api/auth/me", "/api/workouts/revision"})
FIRST_SCREEN_PATHS = CHAIN_PATHS | {
    "/api/dashboard",
    "/api/exercises",
    "/api/personal-records",
    "/api/home-layout",
    "/api/sharing/feed",
    "/api/workouts/snapshot",
    "/api/active-workout",
    # Small, but the web app's Home waits for them too.
    "/api/training-blocks",
    "/api/training-preferences",
    "/api/workout-types",
    "/api/workout-type-exercises",
}
# Turn priorities, highest first.
CHAIN, FIRST_SCREEN, OTHER = 0, 1, 2
# First-screen reads running at once. They are nearly all CPU work, so more only slow each other
# and every app waits for the slowest. Two, so one that waits (for a save's database lock, or to
# work out a very long history) does not hold up the rest. Chain reads may use every turn.
FIRST_SCREEN_TURNS = 2
# Other requests do not start while a first-screen read is waiting or running: on a small CPU
# every running request slows the rest. In the gaps of an opening (until OPENING_GRACE_SECONDS
# after the last first-screen read) they hold at most OTHER_TURNS_WHILE_OPENING turns, and
# between openings they may use every turn.
OTHER_TURNS_WHILE_OPENING = 1
OPENING_GRACE_SECONDS = 1.0
# Another request that has waited this long takes the next free turn regardless.
OTHER_MAX_WAIT_SECONDS = 5.0

# Requests that hold a whole uploaded file in memory, or the database for long. One at a time.
IMPORT_PATHS = frozenset({"/api/workouts/import", "/api/body-measurements/import"})
# Undoing an import (DELETE) is quick, but one sent during an import waits for its turn too, rather
# than being refused.
IMPORT_BATCH_PREFIX = "/api/workouts/import/batches/"
# These take the same turn, while other saves carry on. Reviewing a file saves nothing. Restoring
# an archive replaces all of the account's training, so it never runs at the same time as an import.
SHARED_IMPORT_PATHS = frozenset({"/api/workouts/import/preview", "/api/account-archive/restore"})
READ_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
# Sent as a POST or PUT, but these save nothing: rest timers live in memory.
READ_ONLY_POSTS = frozenset(
    {
        "/api/account-archive/preview",
        "/api/cardio/scan",
        "/api/notifications/push/rest-timer",
        "/api/notifications/push/rest-timer/cancel",
    }
)
# How long a save waits for an import before it is refused, as for any other save.
SAVE_WAIT_SECONDS = BUSY_TIMEOUT_SECONDS
# After an import that kept saves waiting, the next import lets them go first for this long. An
# import that starts at once can take the database before they do, and five of them then hold
# every request turn until they are refused: nobody can read anything meanwhile.
IMPORT_GAP_SECONDS = 1.0


class Base(DeclarativeBase):
    pass


def make_engine():
    settings = get_settings()
    new_engine = create_engine(
        f"sqlite:///{settings.database_path.resolve().as_posix()}",
        connect_args={"check_same_thread": False, "timeout": BUSY_TIMEOUT_SECONDS},
        # No limit on connections, so nothing ever waits for one. With a limit (SQLAlchemy's
        # default allows 15), a few apps opening in the same second stalled the whole server:
        # every worker thread waited for a connection, while the requests holding connections
        # waited for a worker thread to finish their responses, until the 30 s pool timeout
        # failed them. Requests are bounded instead by `request_session_turn`, which waits
        # without holding a thread.
        pool_size=POOL_SIZE,
        max_overflow=-1,
    )

    @event.listens_for(new_engine, "connect")
    def configure_connection(dbapi_connection, _):
        cursor = dbapi_connection.cursor()
        # SQLite ignores ON DELETE CASCADE unless this is enabled on every connection.
        cursor.execute("PRAGMA foreign_keys=ON")
        # Write-ahead logging lets every read carry on while a save is in progress. In the
        # default rollback mode a save that is committing locks readers out, so one slow save
        # failed unrelated screens. The mode is stored in the database file: the first
        # connection converts it and later ones find it already set. Durability is unchanged
        # (synchronous stays FULL), so an acknowledged save still survives a crash.
        try:
            cursor.execute("PRAGMA journal_mode=WAL").fetchone()
        except sqlite3.OperationalError:
            # Converting needs a moment with no other lock on the file. The next new connection
            # tries again, and the app works in either mode meanwhile.
            logger.warning("Could not switch the database to write-ahead logging yet")
        cursor.close()

    return new_engine


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


def database_is_busy(error: Exception) -> bool:
    """Whether SQLite gave up waiting for another connection's save, so this one saved nothing."""
    cause = getattr(error, "orig", error)
    message = str(cause).lower()
    return isinstance(cause, sqlite3.OperationalError) and (
        "locked" in message or "busy" in message
    )


def begin_write(db: Session) -> None:
    """Start this session's write before reading what it depends on, after any save under way.

    A save that first checks something, such as that a split's exercises exist, could otherwise
    write it after another device's save took that away. Every other save waits until this one
    commits or is refused, so read whatever is slow and need not be exact before calling this.
    """
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")


def begin_write_now(db: Session) -> bool:
    """Start this session's write, or answer False at once while another save is under way.

    For notes about a request rather than anything its sender saved, such as when an account was
    last active: opening the app must not wait for somebody's import, and the next request can
    write the note instead.
    """
    connection = db.connection()
    connection.exec_driver_sql("PRAGMA busy_timeout = 0")
    try:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
    except OperationalError as error:
        if not database_is_busy(error):
            raise
        return False
    finally:
        # The pool hands this connection to other requests, whose saves do wait.
        connection.exec_driver_sql(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_SECONDS * 1000}")
    return True


def request_priority(connection: HTTPConnection) -> int:
    scope = connection.scope
    if scope.get("method") != "GET":
        return OTHER
    path = scope["path"]
    if path in CHAIN_PATHS:
        return CHAIN
    return FIRST_SCREEN if path in FIRST_SCREEN_PATHS else OTHER


@dataclass
class _LoopTurns:
    first_busy: int = 0  # Chain and first-screen reads holding a turn.
    other_busy: int = 0
    # Requests waiting for a turn, by priority, in arrival order: (loop time queued, future).
    waiting: tuple[deque[tuple[float, asyncio.Future[None]]], ...] = field(
        default_factory=lambda: (deque(), deque(), deque())
    )
    # Loop time the last chain or first-screen read gave its turn back.
    first_done_at: float = float("-inf")
    wake: asyncio.TimerHandle | None = None


class RequestSessionGate:
    """Turns for request sessions, taken on the event loop.

    Free turns go to waiting requests by priority (CHAIN, then FIRST_SCREEN, then OTHER).
    First-screen reads start while fewer than FIRST_SCREEN_TURNS turns are held by them. Other
    requests wait while a first-screen read holds a turn, and share OTHER_TURNS_WHILE_OPENING
    turns until the opening's grace period ends. One that has waited OTHER_MAX_WAIT_SECONDS goes
    next. Waiting needs no worker thread.

    The server runs one event loop. Tests start one per client, so each loop gets its own
    turns; a holder always gives its turn back on the loop it took it on.
    """

    def __init__(self, limit: int) -> None:
        self.limit = limit
        self._turns: dict[asyncio.AbstractEventLoop, _LoopTurns] = {}

    def turns(self) -> _LoopTurns:
        loop = asyncio.get_running_loop()
        turns = self._turns.get(loop)
        if turns is None:
            for old in [old for old in self._turns if old.is_closed()]:
                del self._turns[old]
            turns = self._turns[loop] = _LoopTurns()
        return turns

    async def acquire(self, priority: int) -> None:
        loop = asyncio.get_running_loop()
        turns = self.turns()
        now = loop.time()
        if (
            self._free(turns)
            and not any(turns.waiting[: priority + 1])
            and (priority != FIRST_SCREEN or turns.first_busy < FIRST_SCREEN_TURNS)
            and (priority != OTHER or self._other_may_start(turns, now))
        ):
            self._start(turns, priority)
            return
        queue = turns.waiting[priority]
        waiter = (now, loop.create_future())
        queue.append(waiter)
        self._hand_out(turns, now)
        try:
            await waiter[1]
        except BaseException:
            if waiter[1].done() and not waiter[1].cancelled():
                # The turn arrived as the request was cancelled: give it to the next one.
                self.release(priority)
            else:
                waiter[1].cancel()
                if waiter in queue:
                    queue.remove(waiter)
                self._hand_out(turns, loop.time())
            raise

    def release(self, priority: int) -> None:
        turns = self.turns()
        now = asyncio.get_running_loop().time()
        if priority == OTHER:
            turns.other_busy -= 1
        else:
            turns.first_busy -= 1
            turns.first_done_at = now
        self._hand_out(turns, now)

    def _free(self, turns: _LoopTurns) -> bool:
        return turns.first_busy + turns.other_busy < self.limit

    def _start(self, turns: _LoopTurns, priority: int) -> None:
        if priority == OTHER:
            turns.other_busy += 1
        else:
            turns.first_busy += 1

    def _other_may_start(self, turns: _LoopTurns, now: float) -> bool:
        """Whether another request may take a free turn now (before waiting too long)."""
        if turns.first_busy or turns.waiting[CHAIN] or turns.waiting[FIRST_SCREEN]:
            return False
        opening = now < turns.first_done_at + OPENING_GRACE_SECONDS
        return not opening or turns.other_busy < OTHER_TURNS_WHILE_OPENING

    def _hand_out(self, turns: _LoopTurns, now: float) -> None:
        waiting = turns.waiting
        while self._free(turns):
            others = waiting[OTHER]
            if others and now >= others[0][0] + OTHER_MAX_WAIT_SECONDS:
                priority = OTHER  # It has waited long enough to go before first-screen reads.
            elif waiting[CHAIN]:
                priority = CHAIN
            elif waiting[FIRST_SCREEN]:
                if turns.first_busy >= FIRST_SCREEN_TURNS:
                    break
                priority = FIRST_SCREEN
            elif others and self._other_may_start(turns, now):
                priority = OTHER
            else:
                break
            _, future = waiting[priority].popleft()
            if not future.done():
                self._start(turns, priority)
                future.set_result(None)
        self._schedule_wake(turns, now)

    def _schedule_wake(self, turns: _LoopTurns, now: float) -> None:
        """Lets the next waiting request in when the opening ends or its wait runs out.

        Only needed while a turn is free: giving a turn back hands out turns anyway.
        """
        if turns.wake is not None:
            turns.wake.cancel()
            turns.wake = None
        others = turns.waiting[OTHER]
        if not others or not self._free(turns):
            return
        due = others[0][0] + OTHER_MAX_WAIT_SECONDS
        if not turns.first_busy and not turns.waiting[CHAIN] and not turns.waiting[FIRST_SCREEN]:
            due = min(due, turns.first_done_at + OPENING_GRACE_SECONDS)
        if due > now:
            turns.wake = asyncio.get_running_loop().call_at(due, self._wake, turns, due)

    def _wake(self, turns: _LoopTurns, due: float) -> None:
        turns.wake = None
        # Timers can fire a little early; decide as of the time they were set for.
        self._hand_out(turns, max(asyncio.get_running_loop().time(), due))


request_session_gate = RequestSessionGate(REQUEST_SESSION_LIMIT)


@dataclass
class _LoopImports:
    # Held by the import being worked on; the others wait for it in the order they came.
    one_at_a_time: asyncio.Lock = field(default_factory=asyncio.Lock)
    # Set while saves may go ahead.
    saves_allowed: asyncio.Event = field(default_factory=asyncio.Event)
    saves_waiting: int = 0
    # Loop time before which the next import leaves the database to the saves that waited.
    next_at: float = float("-inf")

    def __post_init__(self) -> None:
        self.saves_allowed.set()


class ImportLane:
    """Keeps an import in a worker thread from getting in everybody else's way.

    - One at a time, so the server never holds more than one uploaded file and its rows.
    - Outside the request turns (see RequestSessionGate): an import runs for seconds to a minute,
      and a turn held that long would slow every other member's requests.
    - An import holds the database's one write lock from start to end. Saves that arrive meanwhile
      wait here, without a worker thread or a turn, so reads always find one free. One that has
      waited SAVE_WAIT_SECONDS is refused with nothing saved, and the app sends it again.
    """

    def __init__(self) -> None:
        self._loops: dict[asyncio.AbstractEventLoop, _LoopImports] = {}

    def on_this_loop(self) -> _LoopImports:
        loop = asyncio.get_running_loop()
        imports = self._loops.get(loop)
        if imports is None:
            for old in [old for old in self._loops if old.is_closed()]:
                del self._loops[old]
            imports = self._loops[loop] = _LoopImports()
        return imports

    @asynccontextmanager
    async def turn(self, *, saves: bool) -> AsyncGenerator[None, None]:
        """The one import turn; while `saves` is False other members' saves need not wait for it."""
        imports = self.on_this_loop()
        loop = asyncio.get_running_loop()
        async with imports.one_at_a_time:
            if not saves:
                yield
                return
            await asyncio.sleep(max(0.0, imports.next_at - loop.time()))
            imports.saves_allowed.clear()
            try:
                yield
            finally:
                if imports.saves_waiting:
                    imports.next_at = loop.time() + IMPORT_GAP_SECONDS
                imports.saves_allowed.set()

    async def wait_to_save(self) -> None:
        imports = self.on_this_loop()
        if imports.saves_allowed.is_set():
            return
        imports.saves_waiting += 1
        try:
            async with asyncio.timeout(SAVE_WAIT_SECONDS):
                await imports.saves_allowed.wait()
        except TimeoutError:
            raise database_busy() from None
        finally:
            imports.saves_waiting -= 1


import_lane = ImportLane()


async def request_session_turn(connection: HTTPConnection) -> AsyncGenerator[None, None]:
    """Waits, without a worker thread, for a turn (see RequestSessionGate) and holds it until
    the request's session has closed. Imports have a turn of their own (see ImportLane).

    A worker thread that waited here instead could be one the turn holders need to finish.
    FastAPI resolves this before `get_db`, so it is released after the session closes. A
    WebSocket would hold its turn while it stays open: sockets open their own short sessions.
    """
    path = connection.scope["path"]
    if connection.scope.get("method") not in READ_METHODS and path not in READ_ONLY_POSTS:
        shared = path in SHARED_IMPORT_PATHS
        if shared or path in IMPORT_PATHS or path.startswith(IMPORT_BATCH_PREFIX):
            async with import_lane.turn(saves=not shared):
                yield
            return
        await import_lane.wait_to_save()
    priority = request_priority(connection)
    await request_session_gate.acquire(priority)
    try:
        yield
    finally:
        request_session_gate.release(priority)


def get_db(
    _turn: Annotated[None, Depends(request_session_turn)],
) -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
